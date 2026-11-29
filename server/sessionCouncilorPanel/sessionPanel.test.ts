import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { SessionPanelActions } from "./actions";
import { SessionPanelConflictError } from "./domain";
import { SessionPanelAccessError, SessionPanelRepository, type PanelSql, type SessionPanelActor } from "./repository";
import { registerSessionCouncilorPanelRoutes } from "./routes";
import { SessionAttendanceRepository, SessionAttendanceAccessError, SessionAttendanceConflictError } from "../sessionAttendance/repository";
import { SessionSpeakers } from "./speakers";
import { SessionVoting } from "./voting";
import { SessionBallots } from "./ballots";
import { SessionExecution } from "./execution";
import { SessionSpeakerRecordings } from "./speakerRecordings";
import { CouncilorDashboardService } from "./dashboard";
import { roundPolicySchema, type RoundPolicy } from "../../shared/sessionElectronicVoting";
import { secretSessionVotingRule } from "../../shared/sessionVotingRules";

const migration = await readFile(new URL("../../migrations/0020_session_councilor_panel.sql", import.meta.url), "utf8");
const attendanceMigration = await readFile(new URL("../../migrations/0022_session_attendance_management.sql", import.meta.url), "utf8");
const attendanceQuorumMigration = await readFile(new URL("../../migrations/0023_session_attendance_quorums.sql", import.meta.url), "utf8");
const speakersMigration = await readFile(new URL("../../migrations/0024_session_speakers.sql", import.meta.url), "utf8");
const votingMigration = await readFile(new URL("../../migrations/0025_session_voting_states.sql", import.meta.url), "utf8");
const electronicMigration = await readFile(new URL("../../migrations/0026_electronic_voting.sql", import.meta.url), "utf8");
const speakerRecordingMigration = await readFile(new URL("../../migrations/0031_session_speaker_recordings.sql", import.meta.url), "utf8");

const electronicPolicy: RoundPolicy = {
  mode: "nominal", turn: "Único", versionDocumentId: null, rule: "Regra aprovada no teste",
  basis: "Fundamento informado pela administração", abstentionAllowed: false, abstentionBasis: "",
  correctionAllowed: false, correctionBasis: "",
};

async function configuredRound(f: Awaited<ReturnType<typeof fixture>>, policy = electronicPolicy, secondPresent = false) {
  const workflow = await prepareVoting(f);
  const admin = actor("admin-1", "admin", 1);
  if (secondPresent) await f.sql("INSERT INTO event_attendance(event_id,user_id,status,registered_by) VALUES (1,'councilor-2','Presente','admin-1')");
  let state = await workflow.snapshot(1, admin);
  state = await workflow.command(1, admin, { action: "configure_round", expectedRevision: state.revision, policy });
  state = await workflow.command(1, admin, { action: "verify_quorum", expectedRevision: state.revision, minimum: 1, rule: policy.rule, basis: policy.basis });
  await workflow.command(1, admin, { action: "open_vote", expectedRevision: state.revision });
  return { workflow, ballots: new SessionBallots(f.sql, f.repository), admin, president: actor("board-1", "councilor", 1), owner: actor("councilor-1", "councilor", 1) };
}

test("electronic round freezes confirmed presence and withholds choices, totals and correction reasons", async () => {
  const f = await fixture();
  try {
    const { ballots, admin, owner } = await configuredRound(f);
    await f.sql("INSERT INTO event_attendance(event_id,user_id,status,registered_by) VALUES (1,'councilor-2','Presente','admin-1')");
    await assert.rejects(ballots.submit(1, actor("councilor-2", "councilor", 1), { requestId: randomUUID(), choice: "A_FAVOR" }), SessionPanelConflictError);
    assert.equal((await f.repository.panel(actor("councilor-2", "councilor", 1))).sessions[0].activeRound?.eligible, false);
    assert.equal((await f.repository.panel(owner)).sessions[0].activeRound?.eligible, true);
    await f.sql("UPDATE event_attendance SET status='Ausente' WHERE user_id='councilor-1'");
    const receipt = await ballots.submit(1, owner, { requestId: randomUUID(), choice: "CONTRA" });
    assert.equal(receipt.source, "electronic");
    assert.equal(receipt.voteRevision, 0);
    const snapshot = await ballots.snapshot(1, admin);
    assert.equal(snapshot.round!.context.eligible.length, 1);
    assert.equal(snapshot.round!.received, 1);
    assert.equal(snapshot.round!.notVoted, 0);
    assert.equal(snapshot.round!.electorate[0].choice, undefined);
    assert.equal(snapshot.round!.records[0].choice, undefined);
    assert.equal(snapshot.round!.records[0].reason, null);
    const display = (await f.repository.publicDisplay()).session.runtime.votingState;
    assert.deepEqual(display.reception.participants, [{ name: "Vereador Um", received: true, source: "electronic" }]);
    assert.equal(display.tally, null);
    assert.equal(display.disclosureAuthorized, false);
    assert.deepEqual(display.nominalVotes, []);
    assert.equal(JSON.stringify(display).includes("councilor-1"), false);
  } finally { await f.pg.close(); }
});

test("secret voting reveals each councilor only their own ballot until an administrator authorizes disclosure", async () => {
  const f = await fixture();
  try {
    const { ballots, workflow, admin, president, owner } = await configuredRound(f, {
      ...electronicPolicy,
      rule: secretSessionVotingRule,
    });
    await ballots.submit(1, owner, { requestId: randomUUID(), choice: "CONTRA" });

    const ownerPanel = await f.repository.panel(owner);
    const otherPanel = await f.repository.panel(actor("councilor-2", "councilor", 1));
    assert.equal(ownerPanel.sessions[0].activeRound?.ownVote?.choice, "CONTRA");
    assert.equal(otherPanel.sessions[0].activeRound?.ownVote, null);

    let snapshot = await ballots.snapshot(1, admin);
    assert.equal(snapshot.round?.records[0].choice, undefined);
    assert.deepEqual((await f.repository.publicDisplay()).session.runtime.votingState.nominalVotes, []);

    let state = await workflow.snapshot(1, admin);
    state = await workflow.command(1, admin, { action: "close_vote", expectedRevision: state.revision });
    state = await workflow.command(1, admin, { action: "tally_vote", expectedRevision: state.revision });
    state = await workflow.command(1, president, {
      action: "proclaim_result",
      declaration: "Resultado confirmado pela Presidência",
      basis: "Fundamento informado",
      expectedRevision: state.revision,
    });
    await assert.rejects(
      workflow.command(1, president, {
        action: "authorize_disclosure",
        reason: "Tentativa de liberar voto secreto",
        expectedRevision: state.revision,
      }),
      SessionPanelConflictError,
    );

    state = await workflow.snapshot(1, admin);
    await workflow.command(1, admin, {
      action: "authorize_disclosure",
      reason: "Divulgação autorizada pelo administrador",
      expectedRevision: state.revision,
    });
    snapshot = await ballots.snapshot(1, admin);
    assert.equal(snapshot.round?.records[0].choice, "CONTRA");
    assert.deepEqual((await f.repository.publicDisplay()).session.runtime.votingState.nominalVotes, [
      { name: "Vereador Um", choice: "CONTRA" },
    ]);
  } finally { await f.pg.close(); }
});

test("abstention depends on express rule and is never counted as not voted", async () => {
  assert.equal(roundPolicySchema.safeParse({ ...electronicPolicy, mode: "secreta" }).success, false);
  assert.equal(roundPolicySchema.safeParse({ ...electronicPolicy, abstentionAllowed: true }).success, false);
  assert.equal(roundPolicySchema.safeParse({ ...electronicPolicy, correctionAllowed: true }).success, false);
  const f = await fixture();
  try {
    const { ballots, workflow, admin, owner } = await configuredRound(f, { ...electronicPolicy, abstentionAllowed: true, abstentionBasis: "Norma expressa de teste" }, true);
    await ballots.submit(1, owner, { requestId: randomUUID(), choice: "ABSTENCAO" });
    let snapshot = await workflow.snapshot(1, admin);
    snapshot = await workflow.command(1, admin, { action: "close_vote", expectedRevision: snapshot.revision });
    snapshot = await workflow.command(1, admin, { action: "tally_vote", expectedRevision: snapshot.revision });
    assert.equal(snapshot.state.tally?.abstention, 1);
    assert.equal(snapshot.state.tally?.notVoted, 1);
    assert.equal(snapshot.state.tally?.total, 1);
    assert.equal((await f.repository.publicDisplay()).session.runtime.votingState.tally, null);
  } finally { await f.pg.close(); }
});

test("only the voter can correct an open permitted ballot with optimistic revision and immutable audit", async () => {
  const f = await fixture();
  try {
    const { ballots, workflow, admin, owner } = await configuredRound(f, { ...electronicPolicy, correctionAllowed: true, correctionBasis: "Norma expressa para correção própria" });
    await assert.rejects(ballots.submit(1, owner, { requestId: randomUUID(), choice: "ABSTENCAO" }), SessionPanelConflictError);
    await ballots.submit(1, owner, { requestId: randomUUID(), choice: "A_FAVOR" });
    const correction = { requestId: randomUUID(), choice: "CONTRA" as const, expectedVoteRevision: 0, reason: "Retificação da própria escolha" };
    await assert.rejects(ballots.submit(1, admin, correction, "correction"), SessionPanelAccessError);
    await assert.rejects(ballots.submit(1, owner, { ...correction, userId: "councilor-2" }, "correction"));
    const receipt = await ballots.submit(1, owner, correction, "correction");
    assert.equal(receipt.voteRevision, 1);
    assert.equal(receipt.choice, "CONTRA");
    assert.equal((await ballots.submit(1, owner, correction, "correction")).id, receipt.id);
    await assert.rejects(ballots.submit(1, owner, { ...correction, requestId: randomUUID(), choice: "A_FAVOR" }, "correction"), SessionPanelConflictError);
    const effective = await f.sql("SELECT choice,vote_revision FROM session_panel_votes");
    assert.deepEqual(effective, [{ choice: "CONTRA", vote_revision: 1 }]);
    const audit = await f.sql("SELECT source,choice,previous_choice,actor_id FROM session_panel_ballot_records ORDER BY vote_revision");
    assert.deepEqual(audit.map(r => [r.source, r.choice, r.previous_choice, r.actor_id]), [
      ["electronic", "A_FAVOR", null, owner.id], ["correction", "CONTRA", "A_FAVOR", owner.id],
    ]);
    const recovered = await ballots.receipt(1, owner, correction.requestId);
    assert.equal(recovered.choice, "CONTRA");
    const state = await workflow.snapshot(1, admin);
    await workflow.command(1, admin, { action: "close_vote", expectedRevision: state.revision });
    await assert.rejects(ballots.submit(1, owner, { ...correction, requestId: randomUUID(), choice: "A_FAVOR", expectedVoteRevision: 1 }, "correction"), SessionPanelConflictError);
  } finally { await f.pg.close(); }
});

test("manual contingency requires presidential authorization, cannot replace ballots, and preserves operator and new rounds", async () => {
  const f = await fixture();
  try {
    const { ballots, workflow, admin, president, owner } = await configuredRound(f, electronicPolicy, true);
    const manual = { requestId: randomUUID(), userId: owner.id, choice: "CONTRA", reason: "Contingência nominal documentada" };
    await assert.rejects(ballots.submit(1, admin, manual, "manual"), SessionPanelConflictError);
    let state = await workflow.snapshot(1, admin);
    const authorize = { action: "authorize_manual" as const, operatorId: admin.id, reason: "Falha do dispositivo do parlamentar", basis: "Autorização formal da Presidência", expectedRevision: state.revision };
    await assert.rejects(workflow.command(1, admin, authorize), SessionPanelConflictError);
    state = await workflow.command(1, president, authorize);
    const receipt = await ballots.submit(1, admin, manual, "manual");
    assert.equal(receipt.source, "manual");
    assert.equal(receipt.choice, undefined);
    assert.equal((await ballots.submit(1, admin, manual, "manual")).id, receipt.id);
    await assert.rejects(ballots.submit(1, admin, { ...manual, requestId: randomUUID(), choice: "A_FAVOR" }, "manual"), SessionPanelConflictError);
    await assert.rejects(ballots.submit(1, owner, { requestId: randomUUID(), choice: "A_FAVOR", expectedVoteRevision: 0, reason: "Tentativa sem norma" }, "correction"), SessionPanelConflictError);
    state = await workflow.command(1, president, { action: "revoke_manual", reason: "Encerrada a contingência", expectedRevision: state.revision });
    await assert.rejects(ballots.submit(1, admin, { ...manual, requestId: randomUUID(), userId: "councilor-2" }, "manual"), SessionPanelConflictError);
    const audit = (await f.sql("SELECT actor_id,authorization_snapshot FROM session_panel_ballot_records"))[0];
    assert.equal(audit.actor_id, admin.id);
    assert.equal(audit.authorization_snapshot.authorizedBy, president.id);
    state = await workflow.command(1, admin, { action: "close_vote", expectedRevision: state.revision });
    state = await workflow.command(1, admin, { action: "tally_vote", expectedRevision: state.revision });
    state = await workflow.command(1, president, { action: "proclaim_result", declaration: "Resultado confirmado pela Presidência", basis: "Fundamento da decisão", expectedRevision: state.revision });
    state = await workflow.command(1, president, { action: "authorize_disclosure", reason: "Autorizada a publicidade nominal", expectedRevision: state.revision });
    const released = await ballots.snapshot(1, admin);
    assert.equal(released.round!.records[0].choice, "CONTRA");
    assert.equal(released.round!.records[0].operator, "Administradora");
    const oldRoundId = released.round!.id;
    state = await workflow.command(1, president, { action: "annul_vote", reason: "Anulação formal preservando a publicidade já autorizada no histórico", expectedRevision: state.revision });
    state = await workflow.command(1, president, { action: "new_round", reason: "Nova deliberação formalmente justificada", expectedRevision: state.revision });
    assert.equal(state.state.roundId, undefined);
    state = await workflow.command(1, admin, { action: "begin_discussion", expectedRevision: state.revision });
    state = await workflow.command(1, admin, { action: "begin_quorum", expectedRevision: state.revision });
    state = await workflow.command(1, admin, { action: "verify_quorum", minimum: 1, rule: electronicPolicy.rule, basis: electronicPolicy.basis, expectedRevision: state.revision });
    state = await workflow.command(1, admin, { action: "open_vote", expectedRevision: state.revision });
    assert.notEqual(state.state.roundId, oldRoundId);
    assert.equal((await ballots.snapshot(1, admin)).round!.sequence, 2);
    const history = await ballots.snapshot(1, admin, oldRoundId);
    assert.equal(history.round!.records[0].choice, "CONTRA");
    assert.equal(history.round!.state?.phase, "annulled");
    assert.equal(history.rounds.length, 2);
    assert.equal((await f.sql("SELECT count(*)::integer AS n FROM session_panel_votes"))[0].n, 1);
  } finally { await f.pg.close(); }
});

test("round binds document family, exact files, agenda revision and frozen content", async () => {
  const f = await fixture();
  try {
    await f.sql(`INSERT INTO documents(id,document_number,document_type,document_date,author_type,description,file_path,status,parent_document_id)
      VALUES (100,1,'Projeto',now(),'Legislativo','Original','r2/original.pdf','Vigente',NULL),
        (101,2,'Projeto',now(),'Legislativo','Versão apreciada','r2/version.pdf','Vigente',100),
        (999,3,'Outro',now(),'Legislativo','Documento alheio','r2/other.pdf','Vigente',NULL)`);
    const agenda = JSON.parse(JSON.stringify(voteAgenda));
    Object.assign(agenda[0].items[0], { kind: "document", documentId: 100 });
    await f.sql("UPDATE session_agendas SET sections=$1::jsonb", [JSON.stringify(agenda)]);
    assert.equal(await f.repository.isDocumentManagedBySession(101), true);
    assert.equal(await f.repository.isDocumentManagedBySession(999), false);
    const workflow = await prepareVoting(f);
    const admin = actor("admin-1", "admin", 1);
    let state = await workflow.snapshot(1, admin);
    state = await workflow.command(1, admin, { action: "configure_round", policy: { ...electronicPolicy, versionDocumentId: 999 }, expectedRevision: state.revision });
    state = await workflow.command(1, admin, { action: "verify_quorum", minimum: 1, rule: electronicPolicy.rule, basis: electronicPolicy.basis, expectedRevision: state.revision });
    await assert.rejects(workflow.command(1, admin, { action: "open_vote", expectedRevision: state.revision }), SessionPanelConflictError);
    state = await workflow.command(1, admin, { action: "configure_round", policy: { ...electronicPolicy, versionDocumentId: 101 }, expectedRevision: state.revision });
    state = await workflow.command(1, admin, { action: "verify_quorum", minimum: 1, rule: electronicPolicy.rule, basis: electronicPolicy.basis, expectedRevision: state.revision });
    await f.sql("UPDATE documents SET document_number=202 WHERE id=101");
    await assert.rejects(workflow.command(1, admin, { action: "open_vote", expectedRevision: state.revision }), SessionPanelConflictError);
    state = await workflow.command(1, admin, { action: "verify_quorum", minimum: 1, rule: electronicPolicy.rule, basis: electronicPolicy.basis, expectedRevision: state.revision });
    state = await workflow.command(1, admin, { action: "open_vote", expectedRevision: state.revision });
    await f.sql("UPDATE documents SET file_path='r2/changed.pdf',description='Alterada depois' WHERE id=101");
    const ballots = new SessionBallots(f.sql, f.repository), owner = actor("councilor-1", "councilor", 1);
    const file = await ballots.fileSource(1, owner, "document", 101, state.state.roundId!);
    assert.equal(file.filePath, "r2/version.pdf");
    await assert.rejects(ballots.fileSource(1, owner, "document", 999, state.state.roundId!), SessionPanelAccessError);
    const panel = await f.repository.panel(owner);
    const matter = panel.sessions[0].agenda.sections[0].items[0];
    assert.equal(matter.document.description, "Versão apreciada");
    assert.match(matter.document.viewUrl, /rounds\/.+\/files\/document\/101/);
    assert.equal(JSON.stringify(panel).includes("r2/version.pdf"), false);
    await f.sql("UPDATE session_agendas SET revision=revision+1");
    await assert.rejects(ballots.submit(1, owner, { requestId: randomUUID(), choice: "A_FAVOR" }), SessionPanelConflictError);
  } finally { await f.pg.close(); }
});

async function prepareVoting(f: Awaited<ReturnType<typeof fixture>>, eventId = 1) {
  const admin = actor("admin-1", "admin", 1);
  const voting = new SessionVoting(f.sql, f.repository);
  await f.actions.executeControl(eventId, admin, { action: "select_item", itemId: "item-vote", expectedRevision: 0 });
  await voting.command(eventId, admin, { action: "begin_discussion", expectedRevision: 1 });
  await voting.command(eventId, admin, { action: "begin_quorum", expectedRevision: 2 });
  await f.sql("INSERT INTO event_attendance(event_id,user_id,status,registered_by) VALUES ($1,'councilor-1','Presente','admin-1')", [eventId]);
  await voting.command(eventId, admin, { action: "verify_quorum", expectedRevision: 3, minimum: 1, rule: "Quórum informado para o teste", basis: "Fundamento informado para o teste" });
  return voting;
}

test("voting state sequence enforces discussion, quorum, tally and explicit proclamation without losing annulled votes", async () => {
  const f = await fixture();
  const admin = actor("admin-1", "admin", 1);
  const councilor = actor("councilor-1", "councilor", 1);
  const workflow = new SessionVoting(f.sql, f.repository);
  try {
    await f.actions.executeControl(1, admin, { action: "select_item", itemId: "item-vote", expectedRevision: 0 });
    await workflow.command(1, admin, { action: "begin_discussion", expectedRevision: 1 });
    await assert.rejects(f.actions.castVote(1, councilor, { requestId: randomUUID(), choice: "A_FAVOR" }), SessionPanelConflictError);
    await assert.rejects(f.actions.executeControl(1, admin, { action: "open_vote", expectedRevision: 2 }), SessionPanelConflictError);
    await assert.rejects(workflow.command(1, councilor, { action: "begin_quorum", expectedRevision: 2 }), SessionPanelAccessError);
    await workflow.command(1, admin, { action: "begin_quorum", expectedRevision: 2 });
    await workflow.command(1, admin, { action: "verify_quorum", expectedRevision: 3, minimum: 1, rule: "Mínimo informado", basis: "Fundamento informado" });
    await assert.rejects(f.actions.executeControl(1, admin, { action: "open_vote", expectedRevision: 4 }), SessionPanelConflictError);
    await f.sql("INSERT INTO event_attendance(event_id,user_id,status,registered_by) VALUES (1,'councilor-1','Presente','admin-1')");
    await workflow.command(1, admin, { action: "verify_quorum", expectedRevision: 4, minimum: 1, rule: "Mínimo informado", basis: "Fundamento informado" });
    await f.sql("UPDATE event_attendance SET status='Ausente' WHERE event_id=1");
    await assert.rejects(f.actions.executeControl(1, admin, { action: "open_vote", expectedRevision: 5 }), SessionPanelConflictError);
    await f.sql("UPDATE event_attendance SET status='Presente' WHERE event_id=1");
    await workflow.command(1, admin, { action: "open_vote", expectedRevision: 5 });
    await f.actions.castVote(1, councilor, { requestId: randomUUID(), choice: "A_FAVOR" });
    await assert.rejects(workflow.command(1, admin, { action: "tally_vote", expectedRevision: 6 }), SessionPanelConflictError);
    await workflow.command(1, admin, { action: "close_vote", expectedRevision: 6 });
    await assert.rejects(f.actions.castVote(1, actor("councilor-2", "councilor", 1), { requestId: randomUUID(), choice: "CONTRA" }), SessionPanelConflictError);
    await assert.rejects(workflow.command(1, admin, { action: "proclaim_result", expectedRevision: 7, declaration: "Resultado confirmado", basis: "Fundamento da decisão" }), SessionPanelConflictError);
    await assert.rejects(f.actions.executeControl(1, admin, { action: "select_item", itemId: null, expectedRevision: 7 }), SessionPanelConflictError);
    const counted = await workflow.command(1, admin, { action: "tally_vote", expectedRevision: 7 });
    assert.equal(counted.state.tally?.favor, 1);
    assert.equal(counted.state.tally?.total, 1);
    assert.equal(counted.state.proclamation, undefined);
    const before = await f.repository.publicDisplay();
    assert.equal(before.session.runtime.votingState.proclamation, null);
    assert.equal(JSON.stringify(before).includes("fingerprint"), false);
    const president = actor("board-1", "councilor", 1);
    await assert.rejects(workflow.command(1, admin, { action: "proclaim_result", expectedRevision: 8, declaration: "Resultado", basis: "Fundamento" }), SessionPanelConflictError);
    const declared = await workflow.command(1, president, { action: "proclaim_result", expectedRevision: 8, declaration: "Resultado confirmado pela presidência", basis: "Fundamento informado pela autoridade" });
    assert.equal(declared.state.phase, "proclaimed");
    assert.equal((await f.repository.publicDisplay()).session.runtime.votingState.proclamation, null);
    await assert.rejects(workflow.command(1, admin, { action: "authorize_disclosure", expectedRevision: 9, reason: "Liberar divulgação" }), SessionPanelConflictError);
    await workflow.command(1, president, { action: "authorize_disclosure", expectedRevision: 9, reason: "Divulgação expressamente autorizada" });
    assert.equal((await f.repository.publicDisplay()).session.runtime.votingState.proclamation.declaration, "Resultado confirmado pela presidência");
    await workflow.command(1, admin, { action: "annul_vote", expectedRevision: 10, reason: "Anulação formal por erro material" });
    assert.equal((await f.sql("SELECT count(*)::integer AS n FROM session_panel_votes"))[0].n, 1);
    assert.equal((await f.sql("SELECT invalidated FROM session_panel_voting_rounds"))[0].invalidated, true);
    assert.equal((await f.repository.publicDisplay()).session.runtime.votingState.proclamation, null);
  } finally { await f.pg.close(); }
});

test("suspension preserves the interrupted round and resumption opens a new round after quorum verification", async () => {
  const f = await fixture();
  const admin = actor("admin-1", "admin", 1);
  try {
    const workflow = await prepareVoting(f);
    await workflow.command(1, admin, { action: "open_vote", expectedRevision: 4 });
    await f.actions.castVote(1, actor("councilor-1", "councilor", 1), { requestId: randomUUID(), choice: "A_FAVOR" });
    await workflow.command(1, admin, { action: "suspend_vote", expectedRevision: 5, reason: "Suspensão autorizada" });
    await assert.rejects(f.actions.castVote(1, actor("councilor-2", "councilor", 1), { requestId: randomUUID(), choice: "CONTRA" }), SessionPanelConflictError);
    const resumed = await workflow.command(1, admin, { action: "resume_vote", expectedRevision: 6, reason: "Retomada autorizada" });
    assert.equal(resumed.state.phase, "quorum");
    await assert.rejects(workflow.command(1, admin, { action: "open_vote", expectedRevision: 7 }), SessionPanelConflictError);
    await workflow.command(1, admin, { action: "verify_quorum", expectedRevision: 7, minimum: 1, rule: "Regra informada", basis: "Base informada" });
    await workflow.command(1, admin, { action: "open_vote", expectedRevision: 8 });
    const rounds = await f.sql("SELECT sequence,status,invalidated FROM session_panel_voting_rounds ORDER BY sequence");
    assert.deepEqual(rounds, [{ sequence: 1, status: "closed", invalidated: true }, { sequence: 2, status: "open", invalidated: false }]);
    assert.equal((await f.sql("SELECT count(*)::integer AS n FROM session_panel_votes"))[0].n, 1);
    assert.ok((await workflow.snapshot(1, admin)).history.some(h => h.action === "suspend_vote" && h.details.reason));
  } finally { await f.pg.close(); }
});

test("the plenary rejects concurrent openings even across different sessions", async () => {
  const f = await fixture();
  const admin = actor("admin-1", "admin", 1);
  try {
    await f.sql("INSERT INTO events SELECT 2,13,event_date,event_time,location,category,legislature_id,description,status FROM events WHERE id=1");
    await f.sql("INSERT INTO session_agendas(event_id,status,revision,sections,created_by,updated_by) SELECT 2,status,revision,sections,created_by,updated_by FROM session_agendas WHERE event_id=1");
    const workflow = await prepareVoting(f, 1);
    await prepareVoting(f, 2);
    const results = await Promise.allSettled([1, 2].map(eventId => workflow.command(eventId, admin, { action: "open_vote", expectedRevision: 4 })));
    assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
    assert.equal(results.filter(r => r.status === "rejected").length, 1);
    assert.equal((await f.sql("SELECT count(*)::integer AS n FROM session_panel_voting_rounds WHERE status='open'"))[0].n, 1);
  } finally { await f.pg.close(); }
});

test("speaker management persists queue, configured time, occurrences, and history after conclusion", async () => {
  const { pg, sql, repository, actions } = await fixture();
  const admin = actor("admin-1", "admin", 1);
  const board = actor("board-1", "councilor", 1);
  const speakers = new SessionSpeakers(sql, repository);
  try {
    await actions.executeControl(1, admin, { action: "open_speech", expectedRevision: 0 });
    const first = randomUUID(), second = randomUUID();
    await actions.requestSpeaker(1, actor("councilor-1", "councilor", 1), { requestId: first, context: "tribuna" });
    await actions.requestSpeaker(1, actor("councilor-2", "councilor", 1), { requestId: second, context: "expediente" });
    let snap = await speakers.snapshot(1, board);
    snap = await speakers.command(1, board, { action: "reorder_speakers", requestIds: [second, first], reason: "Prioridade deliberada pela presidência", expectedRevision: snap.runtime.revision });
    assert.deepEqual(snap.requests.filter((r: any) => r.status === "requested").map((r: any) => r.id), [second, first]);
    snap = await speakers.command(1, board, { action: "configure_speaker", requestId: second, context: "explicacoes", durationSeconds: 240, expectedRevision: snap.runtime.revision });
    snap = await speakers.command(1, board, { action: "grant_speaker", requestId: second, expectedRevision: snap.runtime.revision });
    assert.equal(snap.runtime.timerStartedAt, null);
    snap = await speakers.command(1, board, { action: "start_speaker", requestId: second, expectedRevision: snap.runtime.revision });
    await sql("UPDATE session_panel_runtime SET timer_started_at = now() - interval '30 seconds' WHERE event_id=1");
    snap = await speakers.command(1, board, { action: "pause_speaker", requestId: second, expectedRevision: snap.runtime.revision });
    assert.ok(snap.runtime.timerElapsedSeconds >= 29);
    snap = await speakers.command(1, board, { action: "extend_speaker", requestId: second, seconds: 60, reason: "Conclusão da exposição", expectedRevision: snap.runtime.revision });
    snap = await speakers.command(1, board, { action: "speaker_occurrence", requestId: second, reason: "Registrado pedido de esclarecimento", expectedRevision: snap.runtime.revision });
    const display = await repository.publicDisplay();
    assert.equal(display.session.activeSpeaker.name, "Vereador Dois");
    assert.equal(display.session.activeSpeaker.context, "explicacoes");
    assert.equal(display.session.activeSpeaker.durationSeconds, 300);
    assert.equal(JSON.stringify(display).includes("Registrado pedido"), false);
    snap = await speakers.command(1, board, { action: "finish_speaker", requestId: second, expectedRevision: snap.runtime.revision });
    const finished = snap.requests.find((r: any) => r.id === second);
    assert.ok(finished.state.startedAt);
    assert.ok(finished.state.finishedAt);
    assert.ok(finished.state.elapsedSeconds >= 29);
    assert.equal((await repository.publicDisplay()).session.activeSpeaker, null);
    assert.ok(snap.history.some((h: any) => h.action === "reorder_speakers" && h.details.reason));
    await sql("UPDATE session_agendas SET status='concluida' WHERE event_id=1");
    assert.equal((await speakers.snapshot(1, admin)).requests.length, 2);
    assert.equal((await repository.controlSessions(admin, true)).length, 1);
    await assert.rejects(speakers.command(1, board, { action: "grant_speaker", requestId: first, expectedRevision: snap.runtime.revision }), SessionPanelConflictError);
  } finally { await pg.close(); }
});

test("administrator can assign the floor directly and the timer remains paused", async () => {
  const { pg, repository, actions, sql } = await fixture();
  const admin = actor("admin-1", "admin", 1);
  const board = actor("board-1", "councilor", 1);
  const speakers = new SessionSpeakers(sql, repository);
  try {
    await actions.executeControl(1, admin, { action: "open_speech", expectedRevision: 0 });
    let snapshot = await speakers.snapshot(1, admin);
    assert.deepEqual(snapshot.eligibleCouncilors.map((councilor: any) => councilor.id).sort(), ["board-1", "councilor-1", "councilor-2"]);
    await assert.rejects(
      speakers.command(1, board, {
        action: "assign_speaker", expectedRevision: snapshot.runtime.revision,
        councilorId: "councilor-1", context: "tribuna", durationSeconds: 180,
      }),
      (error: unknown) => error instanceof SessionPanelAccessError && error.status === 403,
    );

    snapshot = await speakers.command(1, admin, {
      action: "assign_speaker", expectedRevision: snapshot.runtime.revision,
      councilorId: "councilor-1", context: "tribuna", durationSeconds: 180,
    });
    const assigned = snapshot.requests.find((request: any) => request.userId === "councilor-1" || request.name === "Vereador Um");
    assert.ok(assigned);
    assert.equal(assigned.status, "speaking");
    assert.equal(assigned.state.context, "tribuna");
    assert.equal(assigned.state.durationSeconds, 180);
    assert.equal(snapshot.runtime.activeSpeakerRequestId, assigned.id);
    assert.equal(snapshot.runtime.timerStartedAt, null);
    assert.ok(snapshot.history.some((entry: any) => entry.action === "assign_speaker" && entry.details.direct === true));
  } finally { await pg.close(); }
});

test("direct assignment promotes an existing request and rejects an ineligible councilor", async () => {
  const { pg, repository, actions, sql } = await fixture();
  const admin = actor("admin-1", "admin", 1);
  const speakers = new SessionSpeakers(sql, repository);
  try {
    await actions.executeControl(1, admin, { action: "open_speech", expectedRevision: 0 });
    const requestId = randomUUID();
    await actions.requestSpeaker(1, actor("councilor-1", "councilor", 1), { requestId, context: "expediente" });
    let snapshot = await speakers.snapshot(1, admin);
    await assert.rejects(speakers.command(1, admin, {
      action: "assign_speaker", expectedRevision: snapshot.runtime.revision,
      councilorId: "outsider-1", context: "tribuna", durationSeconds: 240,
    }), SessionPanelConflictError);

    snapshot = await speakers.command(1, admin, {
      action: "assign_speaker", expectedRevision: snapshot.runtime.revision,
      councilorId: "councilor-1", context: "explicacoes", durationSeconds: 240,
    });
    assert.equal(snapshot.requests.length, 1);
    assert.equal(snapshot.requests[0].id, requestId);
    assert.equal(snapshot.requests[0].status, "speaking");
    assert.equal(snapshot.requests[0].state.context, "explicacoes");
  } finally { await pg.close(); }
});

test("only current authorities control speakers; stale revisions, other withdrawals and closed sessions are rejected", async () => {
  const { pg, sql, repository, actions } = await fixture();
  const admin = actor("admin-1", "admin", 1);
  const owner = actor("councilor-1", "councilor", 1);
  const speakers = new SessionSpeakers(sql, repository);
  try {
    await actions.executeControl(1, admin, { action: "open_speech", expectedRevision: 0 });
    const id = randomUUID();
    await actions.requestSpeaker(1, owner, { requestId: id });
    const before = await speakers.snapshot(1, admin);
    await assert.rejects(speakers.command(1, owner, { action: "grant_speaker", requestId: id, expectedRevision: before.runtime.revision }), SessionPanelAccessError);
    await assert.rejects(speakers.snapshot(1, actor("operator-1", "executive", 1)), SessionPanelAccessError);
    await assert.rejects(speakers.command(1, admin, { action: "grant_speaker", requestId: id, expectedRevision: before.runtime.revision - 1 }), SessionPanelConflictError);
    await assert.rejects(speakers.withdraw(1, actor("councilor-2", "councilor", 1), id), SessionPanelConflictError);
    assert.equal((await speakers.withdraw(1, owner, id)).withdrawn, true);
    const nextId = randomUUID();
    await actions.requestSpeaker(1, owner, { requestId: nextId, context: "discussao" });
    const current = await speakers.snapshot(1, admin);
    await sql("UPDATE events SET status='Concluido' WHERE id=1");
    await assert.rejects(speakers.command(1, admin, { action: "grant_speaker", requestId: nextId, expectedRevision: current.runtime.revision }), SessionPanelConflictError);
    await assert.rejects(speakers.withdraw(1, owner, nextId), SessionPanelConflictError);
    await assert.rejects(actions.requestSpeaker(1, actor("councilor-2", "councilor", 1), { requestId: randomUUID() }), SessionPanelConflictError);
    const after = await speakers.snapshot(1, admin);
    assert.equal(after.runtime.revision, current.runtime.revision);
    assert.equal(after.requests.find((r: any) => r.id === nextId).status, "requested");
  } finally { await pg.close(); }
});

const baseSchema = `
  CREATE TABLE users (
    id varchar PRIMARY KEY, name text NOT NULL, role varchar NOT NULL,
    is_active boolean NOT NULL DEFAULT true, legislature_id integer,
    profile_image_url text, partido text
  );
  CREATE TABLE legislatures (
    id serial PRIMARY KEY, number integer NOT NULL DEFAULT 1,
    start_date date NOT NULL, end_date date NOT NULL
  );
  CREATE TABLE events (
    id serial PRIMARY KEY, event_number integer NOT NULL, event_date timestamp NOT NULL,
    event_time varchar NOT NULL, location varchar NOT NULL, category varchar NOT NULL,
    legislature_id integer NOT NULL, description text NOT NULL, status varchar NOT NULL, updated_at timestamp DEFAULT now()
  );
  CREATE TABLE boards (
    id serial PRIMARY KEY, name varchar NOT NULL, start_date date NOT NULL,
    end_date date NOT NULL, legislature_id integer NOT NULL
  );
  CREATE TABLE board_members (
    id serial PRIMARY KEY, board_id integer NOT NULL, user_id varchar NOT NULL, role varchar NOT NULL
  );
  CREATE TABLE documents (
    id serial PRIMARY KEY, document_number integer NOT NULL, document_type varchar NOT NULL,
    category varchar, document_date timestamp NOT NULL, author_type varchar NOT NULL,
    description text NOT NULL, file_path varchar, file_name varchar, file_type varchar,
    status varchar NOT NULL, activity_id integer, event_id integer, parent_document_id integer,
    exercicio varchar NOT NULL DEFAULT '2026'
  );
  CREATE TABLE legislative_activities (
    id serial PRIMARY KEY, activity_number integer NOT NULL, activity_date timestamp NOT NULL,
    description text NOT NULL, event_id integer, activity_type varchar NOT NULL, situacao varchar NOT NULL,
    regime_tramitacao varchar NOT NULL, exercicio varchar NOT NULL, file_path varchar, file_name varchar, file_type varchar
  );
  CREATE TABLE legislative_activities_authors(activity_id integer NOT NULL, user_id varchar NOT NULL);
  CREATE TABLE session_agendas (
    id serial PRIMARY KEY, event_id integer NOT NULL UNIQUE, status varchar NOT NULL,
    revision integer NOT NULL, sections jsonb NOT NULL, published_document_id integer,
    created_by varchar NOT NULL, updated_by varchar NOT NULL, updated_at timestamp DEFAULT now()
  );
  CREATE TABLE session_agenda_history (
    id serial PRIMARY KEY,agenda_id integer NOT NULL,action varchar NOT NULL,
    from_status varchar,to_status varchar NOT NULL,justification text,
    snapshot jsonb NOT NULL,actor_id varchar NOT NULL,created_at timestamp DEFAULT now()
  );
  CREATE TABLE event_attendance (
    id serial PRIMARY KEY, event_id integer NOT NULL, user_id varchar NOT NULL,
    status varchar NOT NULL, registered_at timestamptz DEFAULT now(), registered_by varchar NOT NULL,
    notes text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
  );
`;

const voteAgenda = [
  {
    id: "section-main",
    title: "Ordem do Dia",
    items: [
      {
        id: "item-vote",
        kind: "avulso",
        title: "Projeto demonstrativo",
        appreciationType: "votacao",
        turn: "Único",
        quorumRule: "",
        author: "",
        ementa: "Matéria de teste.",
        legalBasis: "",
      },
    ],
  },
];

function actor(id: string, role: string, legislatureId: number | null): SessionPanelActor {
  return { id, role, isActive: true, legislatureId };
}

async function requestCouncilorDashboard(sql: PanelSql, user: SessionPanelActor) {
  let dashboardHandler: ((request: any, response: any) => Promise<void>) | undefined;
  const app: any = {
    get(path: string, ...handlers: any[]) {
      if (path === "/api/councilor-panel/dashboard") dashboardHandler = handlers.at(-1);
    },
    post() {},
    patch() {},
    delete() {},
  };
  registerSessionCouncilorPanelRoutes(app, (_request, _response, next) => next(), sql);
  assert.ok(dashboardHandler, "dashboard route should be registered");

  const response: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    setHeader(name: string, value: string) { this.headers[name] = value; },
    status(statusCode: number) { this.statusCode = statusCode; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
  await dashboardHandler!({
    authorizedUser: user,
    query: {},
    params: {},
  }, response);
  return response;
}

test("quorum saves and clears return confirmed values even when the HTTP driver drops bare DML results", async () => {
  const f = await fixture();
  try {
    const httpSql = async (query: string, parameters: unknown[] = []) => {
      const rows = await f.sql(query, parameters);
      return /^\s*(INSERT|UPDATE|DELETE)\b/i.test(query) ? [] : rows;
    };
    const attendance = new SessionAttendanceRepository(httpSql);
    const admin = actor("admin-1", "admin", 1);
    const input = { minimum: 6, rule: "Presença mínima informada", basis: "Fundamento informado pela administração" };
    let saved = await attendance.configureQuorum(1, admin, input);
    assert.equal(saved.minimum, 6);
    assert.equal(saved.eventId, 1);
    assert.equal((await attendance.control(1, admin)).quorumConfiguration?.minimum, 6);
    saved = await attendance.configureQuorum(1, admin, { ...input, minimum: 5 });
    assert.equal(saved.minimum, 5);
    await assert.rejects(attendance.configureQuorum(1, actor("councilor-1", "councilor", 1), input), SessionAttendanceAccessError);
    assert.equal((await attendance.control(1, admin)).quorumConfiguration?.minimum, 5);
    assert.equal(await attendance.configureQuorum(1, admin, { minimum: null, rule: "", basis: "" }), null);
    assert.equal((await attendance.control(1, admin)).quorumConfiguration, null);
    assert.equal(await attendance.configureQuorum(1, admin, { minimum: null, rule: "", basis: "" }), null);
  } finally { await f.pg.close(); }
});

test("command center lists events without agendas and never treats them as prepared", async () => {
  const f = await fixture();
  try {
    await f.sql(`INSERT INTO events(id,event_number,event_date,event_time,location,category,legislature_id,description,status)
      VALUES(2,13,now(),'19:00','Plenário','Sessão Ordinária',1,'Sem pauta','Aberto')`);
    const engine = new SessionExecution(f.sql, f.repository);
    const sessions = await engine.sessions(actor("admin-1", "admin", 1));
    assert.equal(sessions.length, 2);
    assert.equal(sessions.find((s: any) => s.id === 2).ready, false);
    assert.equal(sessions.find((s: any) => s.id === 2).itemCount, 0);
    assert.deepEqual(await engine.sessions(actor("councilor-1", "councilor", 1)), []);
    await assert.rejects(engine.snapshot(1, actor("councilor-1", "councilor", 1)), SessionPanelAccessError);
  } finally { await f.pg.close(); }
});

test("command center persists full execution, enforces quorum and justifies exceptions", async () => {
  const f = await fixture();
  try {
    const admin = actor("admin-1", "admin", 1);
    const engine = new SessionExecution(f.sql, f.repository);
    let snapshot = await engine.snapshot(1, admin);
    assert.match(snapshot.blockers.join(" "), /quórum/);
    await assert.rejects(engine.command(1, admin, { action: "start", expectedRevision: 0, commandId: randomUUID() }), SessionPanelConflictError);
    await f.sql(`INSERT INTO session_attendance_quorums(event_id,minimum,rule,basis,updated_by)
      VALUES(1,1,'Regra informada','Fundamento informado','admin-1')`);
    const send = async (action: string, extras = {}) => {
      snapshot = await engine.command(1, admin, { action, expectedRevision: snapshot.revision, commandId: randomUUID(), ...extras });
      return snapshot;
    };
    await send("start");
    assert.equal(snapshot.execution.status, "running");
    await send("advance");
    assert.equal(snapshot.execution.step, 1);
    await assert.rejects(send("advance"), SessionPanelConflictError);
    await send("waive", { reason: "Dispensa formal autorizada para o teste" });
    assert.equal(snapshot.execution.steps.attendance?.status, "waived");
    await send("advance");
    await send("advance");
    assert.equal(snapshot.execution.step, 4);
    await assert.rejects(send("advance"), SessionPanelConflictError);
    await assert.rejects(send("waive", { reason: "Tentativa de pular matéria pendente" }), SessionPanelConflictError);
    await f.sql(`UPDATE session_panel_runtime SET voting_states=voting_states || '{"item-vote":{"phase":"withdrawn"}}'::jsonb WHERE event_id=1`);
    await send("advance");
    await send("advance");
    await send("advance");
    assert.equal(snapshot.execution.step, 7);
    await send("finish", { reason: "Encerramento formal dos trabalhos" });
    assert.equal(snapshot.execution.status, "finished");
    assert.ok(snapshot.execution.endedAt);
    const stored = await f.sql(`SELECT status FROM events WHERE id=1`);
    assert.equal(stored[0].status, "Concluido");
    assert.equal((await f.repository.control(1, admin, true)).agenda.status, "concluida");
    const reopened = await new SessionExecution(f.sql, f.repository).snapshot(1, admin);
    assert.deepEqual(reopened.execution, snapshot.execution);
    await assert.rejects(send("advance"), SessionPanelConflictError);
  } finally { await f.pg.close(); }
});

test("command center retries commit once and rejects stale or reused commands", async () => {
  const f = await fixture();
  try {
    const admin = actor("admin-1", "admin", 1);
    const engine = new SessionExecution(f.sql, f.repository);
    await f.sql(`INSERT INTO session_attendance_quorums(event_id,minimum,rule,basis,updated_by)
      VALUES(1,1,'Regra informada','Fundamento informado','admin-1')`);
    const command = { action: "start", expectedRevision: 0, commandId: randomUUID() };
    const results = await Promise.allSettled([engine.command(1, admin, command), engine.command(1, admin, command)]);
    assert.ok(results.some(r => r.status === "fulfilled"));
    const retry = await engine.command(1, admin, command);
    assert.equal(retry.revision, 1);
    assert.equal(retry.history.filter(h => h.action === "execution_start").length, 1);
    await assert.rejects(engine.command(1, admin, { ...command, action: "advance" }), SessionPanelConflictError);
    await assert.rejects(engine.command(1, admin, { ...command, commandId: randomUUID(), action: "advance" }), SessionPanelConflictError);
  } finally { await f.pg.close(); }
});

test("suspension blocks independent module commands and allows justified resume", async () => {
  const f = await fixture();
  try {
    const admin = actor("admin-1", "admin", 1);
    const owner = actor("councilor-1", "councilor", 1);
    const engine = new SessionExecution(f.sql, f.repository);
    await f.sql(`INSERT INTO session_attendance_quorums(event_id,minimum,rule,basis,updated_by)
      VALUES(1,1,'Regra informada','Fundamento informado','admin-1')`);
    let snapshot = await engine.command(1, admin, { action: "start", expectedRevision: 0, commandId: randomUUID() });
    snapshot = await engine.command(1, admin, { action: "suspend", reason: "Intervalo autorizado pela Presidência", expectedRevision: snapshot.revision, commandId: randomUUID() });
    assert.equal(snapshot.execution.status, "suspended");
    await assert.rejects(f.actions.executeControl(1, admin, { action: "open_call", expectedRevision: snapshot.revision }), SessionPanelConflictError);
    await assert.rejects(f.actions.executeControl(1, admin, { action: "open_speech", expectedRevision: snapshot.revision }), SessionPanelConflictError);
    await assert.rejects(new SessionAttendanceRepository(f.sql).openCall(1, admin, "initial"), SessionAttendanceConflictError);
    await assert.rejects(f.actions.requestSpeaker(1, owner, { requestId: randomUUID() }), SessionPanelConflictError);
    const panel = await f.repository.panel(owner);
    assert.equal(panel.sessions[0].runtime.execution?.status, "suspended");
    const display = await f.repository.publicDisplay();
    assert.equal(display.session.runtime.execution.status, "suspended");
    assert.equal(JSON.stringify(display).includes("Intervalo autorizado"), false);
    snapshot = await engine.command(1, admin, { action: "resume", reason: "Retomada autorizada pela Presidência", expectedRevision: snapshot.revision, commandId: randomUUID() });
    assert.equal(snapshot.execution.status, "running");
    await f.actions.executeControl(1, admin, { action: "open_call", expectedRevision: snapshot.revision });
    snapshot = await engine.snapshot(1, admin);
    await assert.rejects(engine.command(1, admin, { action: "suspend", reason: "Tentativa com chamada aberta", expectedRevision: snapshot.revision, commandId: randomUUID() }), SessionPanelConflictError);
  } finally { await f.pg.close(); }
});

test("execution occurrences preserve actor and reason without bypassing voting", async () => {
  const f = await fixture();
  try {
    const admin = actor("admin-1", "admin", 1);
    const engine = new SessionExecution(f.sql, f.repository);
    const before = await engine.snapshot(1, admin);
    const snapshot = await engine.command(1, admin, {
      action: "occurrence", kind: "urgency", reason: "Requerimento de urgência registrado",
      expectedRevision: before.revision, commandId: randomUUID(),
    });
    assert.equal(snapshot.execution.step, before.execution.step);
    assert.equal(snapshot.history.at(-1)?.details.kind, "urgency");
    assert.equal(snapshot.history.at(-1)?.actor, "Administradora");
    await f.sql(`UPDATE events SET event_date=now()-interval '1 day' WHERE id=1`);
    await assert.rejects(engine.command(1, admin, {
      action: "occurrence", kind: "occurrence", reason: "Registro em sessão antiga",
      expectedRevision: snapshot.revision, commandId: randomUUID(),
    }), SessionPanelConflictError);
  } finally { await f.pg.close(); }
});

test("command center runs confirmed attendance through nominal voting and authorized proclamation", async () => {
  const f = await fixture();
  try {
    const admin = actor("admin-1", "admin", 1);
    const president = actor("board-1", "councilor", 1);
    const owner = actor("councilor-1", "councilor", 1);
    const engine = new SessionExecution(f.sql, f.repository);
    const voting = new SessionVoting(f.sql, f.repository);
    const ballots = new SessionBallots(f.sql, f.repository);
    await f.sql(`INSERT INTO session_attendance_quorums(event_id,minimum,rule,basis,updated_by)
      VALUES(1,1,'Regra da abertura','Fundamento da abertura','admin-1')`);
    let snapshot = await engine.snapshot(1, admin);
    const execute = async (action: string, extras = {}) => {
      snapshot = await engine.command(1, admin, { action, expectedRevision: snapshot.revision, commandId: randomUUID(), ...extras });
    };
    await execute("start");
    await f.actions.executeControl(1, admin, { action: "select_item", itemId: "item-vote", expectedRevision: snapshot.revision });
    snapshot = await engine.snapshot(1, admin);
    await assert.rejects(voting.command(1, admin, { action: "begin_discussion", expectedRevision: snapshot.revision }), SessionPanelConflictError);
    await execute("advance");
    await f.actions.executeControl(1, admin, { action: "open_call", expectedRevision: snapshot.revision });
    await f.actions.confirmPresence(1, owner);
    snapshot = await engine.snapshot(1, admin);
    await assert.rejects(execute("advance"), SessionPanelConflictError);
    await f.actions.executeControl(1, admin, { action: "close_call", expectedRevision: snapshot.revision });
    snapshot = await engine.snapshot(1, admin);
    assert.equal(snapshot.control.attendanceSummary.confirmedPresent, 1);
    await execute("advance");
    await execute("advance");
    await execute("advance");
    const sendVote = async (action: string, extras = {}, authority = admin) => {
      const state = await voting.snapshot(1, authority);
      return voting.command(1, authority, { action, expectedRevision: state.revision, ...extras });
    };
    await sendVote("configure_round", { policy: electronicPolicy });
    await sendVote("begin_discussion");
    await assert.rejects(ballots.submit(1, owner, { requestId: randomUUID(), choice: "A_FAVOR" }), SessionPanelConflictError);
    await sendVote("begin_quorum");
    await sendVote("verify_quorum", { minimum: 1, rule: electronicPolicy.rule, basis: electronicPolicy.basis });
    await sendVote("open_vote");
    const vote = await ballots.submit(1, owner, { requestId: randomUUID(), choice: "A_FAVOR" });
    assert.equal(vote.choice, "A_FAVOR");
    await sendVote("close_vote");
    await sendVote("tally_vote");
    snapshot = await engine.snapshot(1, admin);
    await assert.rejects(execute("advance"), SessionPanelConflictError);
    await sendVote("proclaim_result", { declaration: "Resultado confirmado pela Presidência", basis: "Fundamento específico da decisão" }, president);
    snapshot = await engine.snapshot(1, admin);
    assert.equal(JSON.stringify(snapshot.history).includes("A_FAVOR"), false);
    await execute("advance");
    assert.equal(snapshot.execution.step, 5);
    await sendVote("authorize_disclosure", { reason: "Publicidade nominal expressamente autorizada" }, president);
    const display = await f.repository.publicDisplay(1);
    assert.equal(display.session.runtime.votingState.nominalVotes[0].choice, "A_FAVOR");
    assert.equal((await f.repository.publicDisplay(999)).session, null);
    await f.sql(`INSERT INTO event_attendance(event_id,user_id,status,registered_by,registered_at)
      VALUES(1,'councilor-1','Ausente','admin-1',clock_timestamp()+interval '1 second')`);
    assert.equal((await engine.snapshot(1, admin)).control.attendanceSummary.confirmedPresent, 0);
    assert.ok(snapshot.history.some(h => h.action === "attendance_present"));
  } finally { await f.pg.close(); }
});

async function fixture() {
  const pg = new PGlite();
  await pg.exec(baseSchema);
  await pg.exec(migration);
  await pg.exec(attendanceMigration);
  await pg.exec(attendanceQuorumMigration);
  await pg.exec(speakersMigration);
  await pg.exec(votingMigration);
  await pg.exec(electronicMigration);
  await pg.exec(speakerRecordingMigration);
  const sql = (query: string, params: unknown[] = []) => pg.query(query, params).then((result) => result.rows as any[]);
  await pg.exec(`
    INSERT INTO legislatures(id,number,start_date,end_date) VALUES
      (1,1,'2020-01-01','2040-01-01'), (2,2,'2020-01-01','2040-01-01');
    INSERT INTO users(id,name,role,is_active,legislature_id) VALUES
      ('admin-1','Administradora','admin',true,1),
      ('board-1','Presidente da Mesa','councilor',true,1),
      ('councilor-1','Vereador Um','councilor',true,1),
      ('councilor-2','Vereador Dois','councilor',true,1),
      ('operator-1','Secretário','executive',true,1),
      ('inactive-1','Vereador Inativo','councilor',false,1),
      ('outsider-1','Vereador Outra Câmara','councilor',true,2);
    INSERT INTO boards(name,start_date,end_date,legislature_id) VALUES ('Mesa 2026','2020-01-01','2040-01-01',1);
    INSERT INTO board_members(board_id,user_id,role) VALUES (1,'board-1','Presidente');
    INSERT INTO events(id,event_number,event_date,event_time,location,category,legislature_id,description,status)
      VALUES (1,12,now(),'19:00','Plenário','Sessão Ordinária',1,'Sessão de teste','Andamento');
  `);
  await pg.query(
    "INSERT INTO session_agendas(event_id,status,revision,sections,created_by,updated_by) VALUES (1,'execucao',1,$1::jsonb,'admin-1','admin-1')",
    [JSON.stringify(voteAgenda)],
  );
  const repository = new SessionPanelRepository(sql);
  const actions = new SessionPanelActions(sql, repository);
  return { pg, sql, repository, actions };
}

test("councilor dashboard returns own exercise metrics, real attendance, and only own vote history", async () => {
  const f = await fixture();
  const { pg, sql } = f;
  try {
    await pg.exec(`
      ALTER TABLE events ADD COLUMN exercise_year integer NOT NULL DEFAULT 2026;
      CREATE TABLE activity_votes (
        id serial PRIMARY KEY, activity_id integer NOT NULL, event_id integer NOT NULL,
        user_id varchar NOT NULL, vote boolean NOT NULL, voted_at timestamptz DEFAULT now(),
        created_at timestamptz DEFAULT now(), comment text
      );
      CREATE TABLE document_votes (
        id serial PRIMARY KEY, document_id integer NOT NULL, user_id varchar NOT NULL,
        vote varchar NOT NULL, voted_at timestamptz DEFAULT now(), created_at timestamptz DEFAULT now()
      );
      UPDATE events SET event_date = CURRENT_DATE, exercise_year = 2026;
      INSERT INTO legislative_activities(
        id, activity_number, activity_date, description, event_id, activity_type,
        situacao, regime_tramitacao, exercicio
      ) VALUES (1, 7, CURRENT_DATE - INTERVAL '2 days', 'Atividade de teste', 1,
        'Requerimento', 'Aguardando Análise', 'Ordinária', '2026');
      INSERT INTO legislative_activities_authors(activity_id, user_id)
        VALUES (1, 'councilor-1');
      INSERT INTO documents(
        id, document_number, document_type, document_date, author_type,
        description, status, activity_id, event_id, exercicio
      ) VALUES (1, 3, 'Parecer', CURRENT_DATE - INTERVAL '1 day', 'Legislativo',
        'Documento vinculado', 'Vigente', 1, 1, '2026');
      INSERT INTO event_attendance(event_id, user_id, status, registered_by)
        VALUES (1, 'councilor-1', 'Presente', 'admin-1');
      INSERT INTO activity_votes(activity_id, event_id, user_id, vote)
        VALUES (1, 1, 'councilor-1', true), (1, 1, 'councilor-2', false);
    `);

    const { ballots, owner } = await configuredRound(f, {
      ...electronicPolicy,
      rule: secretSessionVotingRule,
    }, true);
    await ballots.submit(1, owner, { requestId: randomUUID(), choice: "CONTRA" });
    await ballots.submit(1, actor("councilor-2", "councilor", 1), {
      requestId: randomUUID(),
      choice: "A_FAVOR",
    });

    const service = new CouncilorDashboardService(sql);
    assert.deepEqual(await service.exerciseYears(owner), [2026]);
    const metrics = await service.metrics(owner, 2026);
    assert.equal(metrics.activitiesAuthored, 1);
    assert.equal(metrics.associatedDocuments, 1);
    assert.equal(metrics.sessionsWithAttendance, 1);
    assert.equal(metrics.presentSessions, 1);
    assert.equal(metrics.attendanceRate, 100);
    assert.equal(metrics.votedMatters, 2);

    const attendance = await service.attendanceHistory(owner);
    assert.equal(attendance[0]?.status, "Presente");
    const votes = await service.recentVotes(owner, 2026);
    assert.equal(votes.length, 2);
    assert.ok(votes.some(vote => vote.choice === "CONTRA"));
    assert.ok(votes.some(vote =>
      vote.choice === "A_FAVOR" &&
      /Requerimento nº 7/.test(vote.activityTitle ?? "") &&
      vote.documentTitles.includes("Parecer nº 3"),
    ));
    const otherCouncilorVote = await sql("SELECT id::text AS id FROM activity_votes WHERE user_id = 'councilor-2'");
    assert.equal(votes.some(vote => vote.id === otherCouncilorVote[0]?.id), false);
  } finally {
    await pg.close();
  }
});

test("councilor dashboard route returns only the authenticated councilor's metrics and vote history", async () => {
  const f = await fixture();
  const { pg, sql } = f;
  try {
    await pg.exec(`
      ALTER TABLE events ADD COLUMN exercise_year integer NOT NULL DEFAULT 2026;
      CREATE TABLE activity_votes (
        id serial PRIMARY KEY, activity_id integer NOT NULL, event_id integer NOT NULL,
        user_id varchar NOT NULL, vote boolean NOT NULL, voted_at timestamptz DEFAULT now(),
        created_at timestamptz DEFAULT now(), comment text
      );
      CREATE TABLE document_votes (
        id serial PRIMARY KEY, document_id integer NOT NULL, user_id varchar NOT NULL,
        vote varchar NOT NULL, voted_at timestamptz DEFAULT now(), created_at timestamptz DEFAULT now()
      );
      UPDATE events SET event_date = CURRENT_DATE, exercise_year = 2026;
      INSERT INTO legislative_activities(
        id, activity_number, activity_date, description, event_id, activity_type,
        situacao, regime_tramitacao, exercicio
      ) VALUES (1, 7, CURRENT_DATE - INTERVAL '2 days', 'Atividade de teste', 1,
        'Requerimento', 'Aguardando Análise', 'Ordinária', '2026');
      INSERT INTO legislative_activities_authors(activity_id, user_id)
        VALUES (1, 'councilor-1');
      INSERT INTO documents(
        id, document_number, document_type, document_date, author_type,
        description, status, activity_id, event_id, exercicio
      ) VALUES (1, 3, 'Parecer', CURRENT_DATE - INTERVAL '1 day', 'Legislativo',
        'Documento vinculado', 'Vigente', 1, 1, '2026');
      INSERT INTO event_attendance(event_id, user_id, status, registered_by)
        VALUES (1, 'councilor-1', 'Presente', 'admin-1');
      INSERT INTO activity_votes(activity_id, event_id, user_id, vote)
        VALUES (1, 1, 'councilor-1', true), (1, 1, 'councilor-2', false);
    `);

    const { ballots, owner } = await configuredRound(f, {
      ...electronicPolicy,
      rule: secretSessionVotingRule,
    }, true);
    await ballots.submit(1, owner, { requestId: randomUUID(), choice: "CONTRA" });
    await ballots.submit(1, actor("councilor-2", "councilor", 1), {
      requestId: randomUUID(),
      choice: "A_FAVOR",
    });

    const service = new CouncilorDashboardService(sql);
    assert.deepEqual(await service.exerciseYears(owner), [2026]);
    const metrics = await service.metrics(owner, 2026);
    assert.equal(metrics.activitiesAuthored, 1);
    assert.equal(metrics.associatedDocuments, 1);
    assert.equal(metrics.sessionsWithAttendance, 1);
    assert.equal(metrics.presentSessions, 1);
    assert.equal(metrics.attendanceRate, 100);
    assert.equal(metrics.votedMatters, 2);

    const attendance = await service.attendanceHistory(owner);
    assert.equal(attendance[0]?.status, "Presente");
    const votes = await service.recentVotes(owner, 2026);
    assert.equal(votes.length, 2);
    assert.ok(votes.some(vote => vote.choice === "CONTRA"));
    assert.ok(votes.some(vote =>
      vote.choice === "A_FAVOR" &&
      /Requerimento nº 7/.test(vote.activityTitle ?? "") &&
      vote.documentTitles.includes("Parecer nº 3"),
    ));
    const otherCouncilorVote = await sql("SELECT id::text AS id FROM activity_votes WHERE user_id = 'councilor-2'");
    assert.equal(votes.some(vote => vote.id === otherCouncilorVote[0]?.id), false);

    const otherCouncilor = actor("councilor-2", "councilor", 1);
    const otherMetrics = await service.metrics(otherCouncilor, 2026);
    assert.equal(otherMetrics.activitiesAuthored, 0);
    assert.equal(otherMetrics.associatedDocuments, 0);
    const ownerSecretVote = votes.find(vote => vote.roundSequence !== null);
    assert.equal(ownerSecretVote?.choice, "CONTRA");

    const otherVotes = await service.recentVotes(otherCouncilor, 2026);
    const otherSecretVote = otherVotes.find(vote => vote.roundSequence !== null);
    assert.equal(otherSecretVote?.choice, "A_FAVOR");
    assert.equal(otherVotes.some(vote => vote.id === ownerSecretVote?.id), false);
    assert.equal(votes.some(vote => vote.id === otherSecretVote?.id), false);

    const ownerResponse = await requestCouncilorDashboard(sql, owner);
    assert.equal(ownerResponse.statusCode, 200);
    assert.equal(ownerResponse.headers["Cache-Control"], "private, no-store");
    assert.equal(ownerResponse.body.metrics.activitiesAuthored, 1);
    assert.equal(
      ownerResponse.body.recentVotes.find((vote: any) => vote.roundSequence !== null)?.choice,
      "CONTRA",
    );
    const otherResponse = await requestCouncilorDashboard(sql, otherCouncilor);
    assert.equal(otherResponse.statusCode, 200);
    assert.equal(otherResponse.body.metrics.activitiesAuthored, 0);
    assert.equal(
      otherResponse.body.recentVotes.find((vote: any) => vote.roundSequence !== null)?.choice,
      "A_FAVOR",
    );
    assert.equal(
      otherResponse.body.recentVotes.some((vote: any) => vote.id === ownerSecretVote?.id),
      false,
    );

    const unlinkedCouncilor = actor("unlinked-1", "councilor", null);
    await assert.rejects(
      service.metrics(unlinkedCouncilor, 2026),
      error => error instanceof SessionPanelAccessError && error.status === 403,
    );
    const unlinkedResponse = await requestCouncilorDashboard(sql, unlinkedCouncilor);
    assert.equal(unlinkedResponse.statusCode, 403);
    const staleInactiveCouncilor = actor("inactive-1", "councilor", 1);
    await assert.rejects(
      service.recentVotes(staleInactiveCouncilor, 2026),
      error => error instanceof SessionPanelAccessError && error.status === 403,
    );
  } finally {
    await pg.close();
  }
});

test("optional speaker recordings save once, play back for authorized staff, and stay private", async () => {
  const { pg, sql, repository } = await fixture();
  try {
    const requestId = randomUUID();
    await sql(`INSERT INTO session_panel_speaker_requests(id,event_id,user_id,item_id,status,speech_state)
      VALUES ($1,1,'councilor-1','item-1','finished','{}'::jsonb)`, [requestId]);
    const files = new Map<string, Buffer>();
    let generatedPath = 0;
    const storage = {
      async save(buffer: Buffer) {
        const path = `r2/test/speaker-${++generatedPath}`;
        files.set(path, Buffer.from(buffer));
        return path;
      },
      async open(path: string) {
        const buffer = files.get(path);
        if (!buffer) throw new Error("File missing");
        return Buffer.from(buffer);
      },
      async remove(path: string) { files.delete(path); },
    };
    const recordings = new SessionSpeakerRecordings(sql, repository, storage);
    const operator = actor("board-1", "councilor", 1);
    const audio = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02]);
    const saved = await recordings.save(1, requestId, operator, { buffer: audio, mimetype: "audio/webm;codecs=opus" });
    assert.equal(saved.fileName, `fala-${requestId}.webm`);
    assert.deepEqual((await recordings.open(1, requestId, operator)).buffer, audio);
    assert.equal(files.size, 1);

    const retry = await recordings.save(1, requestId, operator, { buffer: audio, mimetype: "audio/webm;codecs=opus" });
    assert.equal(retry.id, saved.id);
    assert.equal(files.size, 1, "an idempotent retry removes the duplicate object");
    const snapshot = await new SessionSpeakers(sql, repository).snapshot(1, operator);
    assert.equal(snapshot.requests.find((entry) => entry.id === requestId)?.recording?.id, saved.id);
    await assert.rejects(
      recordings.open(1, requestId, actor("outsider-1", "councilor", 2)),
      (error: unknown) => error instanceof SessionPanelAccessError && error.status === 404,
    );
    await assert.rejects(
      recordings.save(1, randomUUID(), operator, { buffer: Buffer.from("not audio"), mimetype: "audio/webm" }),
      (error: unknown) => error instanceof Error && error.message.includes("WebM"),
    );
  } finally { await pg.close(); }
});

test("speaker controls remain available when optional recording schema is not provisioned", async () => {
  const { pg, sql, repository } = await fixture();
  try {
    await sql("DROP TABLE session_speaker_recordings");
    const snapshot = await new SessionSpeakers(sql, repository).snapshot(1, actor("board-1", "councilor", 1));
    assert.equal(snapshot.recordingsAvailable, false);
    assert.deepEqual(snapshot.requests, []);
  } finally { await pg.close(); }
});

test("session panel gives saved agenda access only to the linked active councilor", async () => {
  const { pg, sql, repository } = await fixture();
  try {
    const panel = await repository.panel(actor("councilor-1", "councilor", 1));
    assert.equal(panel.sessions.length, 1);
    assert.equal(panel.sessions[0].agenda.sections[0].items[0].title, "Projeto demonstrativo");
    assert.equal(panel.sessions[0].event.isActionable, true);
    const attendance = await sql("SELECT count(*)::integer AS count FROM event_attendance");
    assert.equal(Number(attendance[0].count), 0, "opening the panel must not mark attendance");
    const outsiderPanel = await repository.panel(actor("outsider-1", "councilor", 2));
    assert.equal(outsiderPanel.sessions.length, 0);
    await assert.rejects(
      repository.panel(actor("admin-1", "admin", 1)),
      (error: unknown) => error instanceof SessionPanelAccessError && error.status === 403,
    );
  } finally {
    await pg.close();
  }
});

test("past sessions reject attendance, speaker, and command actions", async () => {
  const { pg, sql, actions, repository } = await fixture();
  try {
    await actions.executeControl(1, actor("board-1", "councilor", 1), {
      action: "open_call", expectedRevision: 0,
    });
    await actions.executeControl(1, actor("board-1", "councilor", 1), {
      action: "open_speech", expectedRevision: 1,
    });
    await sql("UPDATE events SET event_date = now() - interval '1 day' WHERE id = 1");
    const controlSessions = await repository.controlSessions(actor("board-1", "councilor", 1));
    assert.equal(controlSessions[0].event.isActionable, false);

    await assert.rejects(
      actions.executeControl(1, actor("board-1", "councilor", 1), {
        action: "close_call", expectedRevision: 2,
      }),
      SessionPanelConflictError,
    );
    await assert.rejects(
      actions.confirmPresence(1, actor("councilor-1", "councilor", 1)),
      SessionPanelConflictError,
    );
    await assert.rejects(
      actions.requestSpeaker(1, actor("councilor-1", "councilor", 1), {
        requestId: "3a3848b0-b3ef-4bc1-a289-dd28bd56a508",
      }),
      SessionPanelConflictError,
    );
    const writes = await sql(`
      SELECT
        (SELECT count(*)::integer FROM event_attendance) AS attendance,
        (SELECT count(*)::integer FROM session_panel_speaker_requests) AS speakers
    `);
    assert.equal(Number(writes[0].attendance), 0);
    assert.equal(Number(writes[0].speakers), 0);
  } finally {
    await pg.close();
  }
});

test("public attendance display uses latest records and configured quorum without leaking private data", async () => {
  const f = await fixture();
  try {
    const admin = actor("admin-1", "admin", 1);
    const owner = actor("councilor-1", "councilor", 1);
    let display = await f.repository.publicDisplay();
    assert.deepEqual(display.session.attendance, { callOpen: false, total: 3, present: 0, minimum: null, quorumReached: null });
    await new SessionAttendanceRepository(f.sql).configureQuorum(1, admin, { minimum: 1, rule: "Regra informada", basis: "Fundamento informado" });
    await f.actions.executeControl(1, admin, { action: "open_call", expectedRevision: 0 });
    await f.actions.confirmPresence(1, owner);
    display = await f.repository.publicDisplay();
    assert.deepEqual(display.session.attendance, { callOpen: true, total: 3, present: 1, minimum: 1, quorumReached: true });
    await f.sql(`INSERT INTO event_attendance(event_id,user_id,status,registered_by,registered_at,notes)
      VALUES(1,'councilor-1','Ausente','admin-1',clock_timestamp()+interval '1 second','Detalhe privado')`);
    display = await f.repository.publicDisplay();
    assert.equal(display.session.attendance.present, 0);
    assert.equal(display.session.attendance.quorumReached, false);
    assert.equal(JSON.stringify(display).includes("Detalhe privado"), false);
    assert.deepEqual(Object.keys(display.session.attendance).sort(), ["callOpen", "minimum", "present", "quorumReached", "total"]);
  } finally { await f.pg.close(); }
});

test("public display returns only live session information and never exposes an open ballot", async () => {
  const { pg, sql, repository } = await fixture();
  try {
    const roundId = "d4a0d8ae-aecc-4ddc-93ea-56d6386f6b40";
    await sql(
      "INSERT INTO session_panel_voting_rounds(id,event_id,item_id,sequence,status,opened_by) VALUES ($1,1,'item-vote',1,'open','board-1')",
      [roundId],
    );
    await sql(
      `INSERT INTO session_panel_votes(id,round_id,event_id,item_id,user_id,choice,request_id)
       VALUES ('e9c9430e-31d2-4f73-a755-1d4aed61bb67',$1,1,'item-vote','councilor-1','A_FAVOR','5b09cc6a-bf0a-42f5-a619-44bde0e25cee')`,
      [roundId],
    );
    await sql(
      `INSERT INTO session_panel_runtime(
        event_id,current_item_id,active_voting_round_id,timer_started_at,timer_elapsed_seconds,updated_by
      ) VALUES (1,'item-vote',$1,now() - interval '45 seconds',12,'admin-1')`,
      [roundId],
    );

    const display = await repository.publicDisplay();
    assert.equal(display.session.event.category, "Sessão Ordinária");
    assert.equal(display.session.agendaStatus, "execucao");
    assert.equal(display.session.currentItem.title, "Projeto demonstrativo");
    assert.equal(display.session.currentItem.sectionTitle, "Ordem do Dia");
    assert.equal(display.session.runtime.currentItemId, "item-vote");
    assert.equal(display.session.runtime.timerElapsedSeconds, 12);
    assert.equal(display.session.runtime.activeVotingRound.sequence, 1);

    const serialized = JSON.stringify(display);
    for (const privateField of ["councilor-1", "A_FAVOR", "requestId", "receivedAt", "receipt", "votes", "userId"]) {
      assert.equal(serialized.includes(privateField), false, `public display leaked ${privateField}`);
    }
    assert.deepEqual(Object.keys(display.session.runtime).sort(), [
      "activeVotingRound",
      "currentItemId",
      "execution",
      "timerElapsedSeconds",
      "timerStartedAt",
      "votingState",
    ]);
  } finally {
    await pg.close();
  }
});

test("panel exposes full document versions only when linked to the saved agenda", async () => {
  const { pg, sql, repository } = await fixture();
  try {
    await pg.exec(`
      INSERT INTO documents(id,document_number,document_type,category,document_date,author_type,description,file_path,file_name,file_type,status,parent_document_id)
        VALUES
          (1,7,'Edital','Concurso','2026-01-01','Legislativo','Versão anterior','/public-objects/edital-v1.pdf','edital-v1.pdf','application/pdf','Vigente',NULL),
          (2,7,'Edital','Concurso','2026-02-01','Legislativo','Versão vigente completa','/public-objects/edital-v2.pdf','edital-v2.pdf','application/pdf','Vigente',1);
    `);
    const sections = [{
      id: "section-docs",
      title: "Documentos",
      items: [{
        id: "doc-item",
        kind: "document",
        documentId: 2,
        title: "Edital do concurso",
        appreciationType: "leitura",
        turn: "",
        quorumRule: "",
        author: "Mesa Diretora",
        ementa: "Edital completo",
        legalBasis: "",
      }],
    }];
    await sql("UPDATE session_agendas SET sections = $1::jsonb WHERE event_id = 1", [JSON.stringify(sections)]);

    const panel = await repository.panel(actor("councilor-1", "councilor", 1));
    const documentItem = panel.sessions[0].agenda.sections[0].items[0] as any;
    assert.equal(documentItem.document.description, "Versão vigente completa");
    assert.deepEqual(documentItem.documentVersions.map((version: any) => version.id).sort(), [1, 2]);
    assert.equal(documentItem.documentVersions.find((version: any) => version.id === 1).category, "Concurso");

    const rootFile = await repository.fileSource(1, "document", 1, actor("councilor-1", "councilor", 1));
    assert.equal(rootFile.fileName, "edital-v1.pdf");
    await assert.rejects(
      repository.fileSource(1, "document", 99, actor("councilor-1", "councilor", 1)),
      (error: unknown) => error instanceof SessionPanelAccessError && error.status === 404,
    );
  } finally {
    await pg.close();
  }
});

test("current board controls the call while each councilor confirms only their own attendance", async () => {
  const { pg, sql, actions, repository } = await fixture();
  try {
    await actions.executeControl(1, actor("board-1", "councilor", 1), { action: "open_call", expectedRevision: 0 });
    const first = await actions.confirmPresence(1, actor("councilor-1", "councilor", 1));
    const repeated = await actions.confirmPresence(1, actor("councilor-1", "councilor", 1));
    assert.equal(first.status, "Presente");
    assert.equal(repeated.id, first.id);
    const count = await sql("SELECT count(*)::integer AS count FROM event_attendance WHERE event_id = 1");
    assert.equal(Number(count[0].count), 1);
    const movementCount = await sql("SELECT count(*)::integer AS count FROM session_attendance_movements WHERE event_id = 1 AND source = 'self'");
    assert.equal(Number(movementCount[0].count), 1, "the councilor panel confirmation must feed the session attendance history");
    await assert.rejects(
      actions.confirmPresence(1, actor("outsider-1", "councilor", 2)),
      /chamada está fechada|sessão não está em execução/,
    );
    await assert.rejects(
      actions.executeControl(1, actor("councilor-1", "councilor", 1), { action: "close_call", expectedRevision: 1 }),
      (error: unknown) => error instanceof SessionPanelAccessError && error.status === 404,
    );
    const control = await repository.control(1, actor("board-1", "councilor", 1));
    assert.equal(control.runtime.attendanceCallOpen, true);
    assert.deepEqual(control.attendanceSummary, { totalCouncilors: 3, confirmedPresent: 1 });
  } finally {
    await pg.close();
  }
});

test("operator authority is checked against the session date and the administrator remains an override", async () => {
  const { pg, sql, actions, repository } = await fixture();
  try {
    await sql("UPDATE boards SET start_date = '2000-01-01', end_date = '2000-12-31'");
    await assert.rejects(
      repository.control(1, actor("board-1", "councilor", 1)),
      (error: unknown) => error instanceof SessionPanelAccessError && error.status === 404,
    );
    const adminControl = await repository.control(1, actor("admin-1", "admin", 1));
    assert.equal(adminControl.event.id, 1);
    await actions.executeControl(1, actor("admin-1", "admin", 1), {
      action: "open_call",
      expectedRevision: 0,
    });
  } finally {
    await pg.close();
  }
});

test("voting is restricted to the selected voting item and returns a single recoverable receipt", async () => {
  const { pg, sql, actions, repository } = await fixture();
  try {
    await sql("UPDATE session_agendas SET published_document_id = 1 WHERE event_id = 1");
    await actions.executeControl(1, actor("board-1", "councilor", 1), {
      action: "select_item", itemId: "item-vote", expectedRevision: 0,
    });
    const workflow = new SessionVoting(sql, repository);
    const board = actor("board-1", "councilor", 1);
    await workflow.command(1, board, { action: "begin_discussion", expectedRevision: 1 });
    await workflow.command(1, board, { action: "begin_quorum", expectedRevision: 2 });
    await sql("INSERT INTO event_attendance(event_id,user_id,status,registered_by) VALUES (1,'councilor-1','Presente','admin-1')");
    await workflow.command(1, board, { action: "verify_quorum", expectedRevision: 3, minimum: 1, rule: "Regra aprovada para o teste", basis: "Fundamento informado para o teste" });
    await actions.executeControl(1, actor("board-1", "councilor", 1), {
      action: "open_vote", expectedRevision: 4,
    });
    const requestId = "d4a0d8ae-aecc-4ddc-93ea-56d6386f6b40";
    const receipt = await actions.castVote(1, actor("councilor-1", "councilor", 1), {
      requestId, choice: "A_FAVOR",
    });
    const repeated = await actions.castVote(1, actor("councilor-1", "councilor", 1), {
      requestId, choice: "A_FAVOR",
    });
    assert.equal(receipt.id, repeated.id);
    assert.equal(receipt.choice, "A_FAVOR");
    await assert.rejects(actions.castVote(1, actor("councilor-1", "councilor", 1), {
      requestId: "e9c9430e-31d2-4f73-a755-1d4aed61bb67",
      choice: "CONTRA",
    }), SessionPanelConflictError);
    const otherCouncilorPanel = await repository.panel(actor("councilor-2", "councilor", 1));
    assert.equal(otherCouncilorPanel.sessions[0].activeRound?.ownVote, null);
    assert.equal(JSON.stringify(otherCouncilorPanel.sessions[0].activeRound).includes("A_FAVOR"), false);
    assert.deepEqual(otherCouncilorPanel.history, []);
    await assert.rejects(
      actions.castVote(1, actor("outsider-1", "councilor", 2), {
        requestId: "5b09cc6a-bf0a-42f5-a619-44bde0e25cee",
        choice: "A_FAVOR",
      }),
      /Voto não registrado/,
    );
    const counts = await sql("SELECT count(*)::integer AS count FROM session_panel_votes");
    assert.equal(Number(counts[0].count), 1);
    const control = await repository.control(1, actor("board-1", "councilor", 1));
    assert.equal(JSON.stringify(control).includes("userId"), false);
    assert.deepEqual(await repository.publicVotes(1), []);
    await actions.executeControl(1, actor("board-1", "councilor", 1), {
      action: "close_vote", expectedRevision: control.runtime.revision,
    });
    assert.deepEqual(await repository.publicVotes(1), []);
    let result = await workflow.snapshot(1, board);
    result = await workflow.command(1, board, { action: "tally_vote", expectedRevision: result.revision });
    result = await workflow.command(1, board, { action: "proclaim_result", expectedRevision: result.revision, declaration: "Resultado confirmado", basis: "Fundamento da decisão" });
    await workflow.command(1, board, { action: "authorize_disclosure", expectedRevision: result.revision, reason: "Autorizada divulgação nominal" });
    const publicVotes = await repository.publicVotes(1);
    assert.equal(publicVotes[0].itemTitle, "Projeto demonstrativo");
    assert.deepEqual(publicVotes[0].votes, [{ name: "Vereador Um", position: "A favor" }]);
    assert.equal(JSON.stringify(publicVotes).includes("userId"), false);
    assert.equal(JSON.stringify(publicVotes).includes("comment"), false);
    assert.equal(JSON.stringify(publicVotes).includes("roundId"), false);
    assert.equal(JSON.stringify(publicVotes).includes("itemId"), false);
  } finally {
    await pg.close();
  }
});

test("past sessions cannot open or accept votes", async () => {
  const f = await fixture();
  const { pg, sql, actions } = f;
  try {
    await prepareVoting(f);
    await actions.executeControl(1, actor("board-1", "councilor", 1), {
      action: "open_vote", expectedRevision: 4,
    });
    await sql("UPDATE events SET event_date = now() - interval '1 day' WHERE id = 1");

    await assert.rejects(
      actions.castVote(1, actor("councilor-1", "councilor", 1), {
        requestId: "e77d0314-cafc-48e5-ad37-355a51f2bcb7",
        choice: "A_FAVOR",
      }),
      SessionPanelConflictError,
    );
    await assert.rejects(
      actions.executeControl(1, actor("board-1", "councilor", 1), {
        action: "close_vote", expectedRevision: 5,
      }),
      SessionPanelConflictError,
    );
    const count = await sql("SELECT count(*)::integer AS count FROM session_panel_votes");
    assert.equal(Number(count[0].count), 0);
  } finally {
    await pg.close();
  }
});

test("legacy voting guards detect managed matters even before the session date", async () => {
  const { pg, sql, repository } = await fixture();
  try {
    await pg.exec(`
      INSERT INTO legislative_activities(
        id,activity_number,activity_date,description,event_id,activity_type,situacao,regime_tramitacao,exercicio
      ) VALUES (1,3,now(),'Matéria vinculada',1,'Projeto de Lei','Em análise','Ordinário','2026');
    `);
    const activityAgenda = [{
      id: "section-activity",
      title: "Ordem do Dia",
      items: [{
        id: "activity-item",
        kind: "activity",
        activityId: 1,
        title: "",
        appreciationType: "votacao",
        turn: "",
        quorumRule: "",
        author: "",
        ementa: "",
        legalBasis: "",
      }],
    }];
    await sql("UPDATE session_agendas SET sections = $1::jsonb WHERE event_id = 1", [JSON.stringify(activityAgenda)]);
    assert.equal(await repository.isActivityInPastSession(1, 1), false);
    assert.equal(await repository.isActivityManagedBySession(1, 1), true);
    assert.equal(await repository.isActivityManagedBySession(1, 999), false);
    await sql("INSERT INTO documents(id,document_number,document_type,document_date,author_type,description,status,activity_id) VALUES (700,700,'Documento',now(),'Mesa','Documento vinculado','Vigente',1)");
    assert.equal(await repository.isDocumentManagedBySession(700), true);
    assert.equal(await repository.isDocumentManagedBySession(999), false);
    await sql("UPDATE events SET event_date = now() - interval '1 day' WHERE id = 1");
    assert.equal(await repository.isActivityInPastSession(1, 1), true);
    assert.equal(await repository.isActivityInPastSession(1, 99), false);
  } finally {
    await pg.close();
  }
});

test("speech requests are gated by the operator and use a single active speaker", async () => {
  const { pg, actions, repository } = await fixture();
  try {
    await actions.executeControl(1, actor("board-1", "councilor", 1), { action: "open_speech", expectedRevision: 0 });
    const requestId = "92c437fb-16d6-48cf-9c15-104530f70d36";
    const request = await actions.requestSpeaker(1, actor("councilor-1", "councilor", 1), { requestId });
    assert.equal(request.id, requestId);
    const control = await repository.control(1, actor("board-1", "councilor", 1));
    assert.equal(JSON.stringify(control).includes("userId"), false);
    await actions.executeControl(1, actor("board-1", "councilor", 1), {
      action: "grant_speaker", requestId, expectedRevision: control.runtime.revision,
    });
    const speaking = await repository.control(1, actor("board-1", "councilor", 1));
    assert.equal(speaking.runtime.activeSpeakerRequestId, requestId);
    await actions.executeControl(1, actor("board-1", "councilor", 1), {
      action: "finish_speaker", requestId, expectedRevision: speaking.runtime.revision,
    });
    const finished = await repository.control(1, actor("board-1", "councilor", 1));
    assert.equal(finished.runtime.activeSpeakerRequestId, null);
    await assert.rejects(
      actions.requestSpeaker(1, actor("outsider-1", "councilor", 2), {
        requestId: "73de0871-ff70-44b1-8c0c-a35d4eb8a1c1",
      }),
      (error: unknown) => error instanceof SessionPanelConflictError || error instanceof SessionPanelAccessError,
    );
  } finally {
    await pg.close();
  }
});

test("only the administrator or current Mesa president can close an attendance call", async () => {
  const { pg, sql } = await fixture();
  const attendance = new SessionAttendanceRepository(sql);
  try {
    await sql("INSERT INTO users(id,name,role,is_active,legislature_id) VALUES ('vice-1','Vice-Presidente','councilor',true,1)");
    await sql("INSERT INTO board_members(board_id,user_id,role) VALUES (1,'vice-1','Vice-Presidente')");
    await attendance.openCall(1, actor("admin-1", "admin", 1), "initial");
    assert.equal((await attendance.control(1, actor("admin-1", "admin", 1))).canCloseCall, true);
    assert.equal((await attendance.control(1, actor("board-1", "councilor", 1))).canCloseCall, true);
    assert.equal((await attendance.control(1, actor("vice-1", "councilor", 1))).canCloseCall, false);
    await assert.rejects(
      attendance.closeCall(1, actor("vice-1", "councilor", 1)),
      (error: unknown) => error instanceof SessionAttendanceConflictError,
    );
    await assert.rejects(
      attendance.closeCall(1, actor("councilor-1", "councilor", 1)),
      (error: unknown) => error instanceof SessionAttendanceConflictError,
    );
    assert.ok((await attendance.control(1, actor("admin-1", "admin", 1))).currentCall, "unauthorized close attempts leave the call open");
    await attendance.closeCall(1, actor("board-1", "councilor", 1));
    assert.equal((await attendance.control(1, actor("admin-1", "admin", 1))).currentCall, null);
  } finally {
    await pg.close();
  }
});

test("attendance management opens named calls, confirms only the councilor, and tallies active users", async () => {
  const { pg, sql } = await fixture();
  const attendance = new SessionAttendanceRepository(sql);
  try {
    const initial = await attendance.control(1, actor("admin-1", "admin", 1));
    assert.equal(initial.roster.length, 3);
    assert.equal(initial.totals.inExercise, 3);
    assert.equal(initial.totals.quorum, null, "the system must not invent a quorum rule");
    assert.equal(initial.totals.quorumReached, null);
    await attendance.configureQuorum(1, actor("admin-1", "admin", 1), {
      minimum: 2,
      rule: "Mínimo de dois presentes",
      basis: "Regra informada pela administração para esta sessão.",
    });
    const configuredBeforeAttendance = await attendance.control(1, actor("admin-1", "admin", 1));
    assert.deepEqual(configuredBeforeAttendance.quorumConfiguration, {
      minimum: 2,
      rule: "Mínimo de dois presentes",
      basis: "Regra informada pela administração para esta sessão.",
    });
    assert.equal(configuredBeforeAttendance.totals.quorum, 2);
    assert.equal(configuredBeforeAttendance.totals.quorumReached, false);
    assert.equal(configuredBeforeAttendance.totals.quorumRule, "Mínimo de dois presentes");
    await assert.rejects(
      attendance.control(1, actor("councilor-1", "councilor", 1)),
      (error: unknown) => error instanceof SessionAttendanceAccessError,
    );
    await assert.rejects(
      attendance.configureQuorum(1, actor("councilor-1", "councilor", 1), {
        minimum: 2,
        rule: "Regra",
        basis: "Fundamento",
      }),
      (error: unknown) => error instanceof SessionAttendanceAccessError,
    );
    await assert.rejects(
      attendance.openCall(1, actor("councilor-1", "councilor", 1), "initial"),
      (error: unknown) => error instanceof SessionAttendanceConflictError,
    );

    const call = await attendance.openCall(1, actor("admin-1", "admin", 1), "initial");
    assert.equal(call.callType, "initial");
    await assert.rejects(
      attendance.appendMovement(1, actor("board-1", "councilor", 1), {
        userId: "councilor-2",
        movementType: "present",
        source: "operator",
      }),
      (error: unknown) => error instanceof SessionAttendanceAccessError && error.status === 403,
      "A councilor who is also on the board still cannot register another councilor's attendance.",
    );
    await assert.rejects(
      attendance.appendMovement(1, actor("councilor-1", "councilor", 1), {
        userId: "councilor-2",
        movementType: "present",
        source: "self",
      }),
      (error: unknown) => error instanceof SessionAttendanceAccessError && error.status === 403,
      "A self-confirmation request cannot target a different councilor.",
    );
    await assert.rejects(
      attendance.appendMovement(1, actor("councilor-1", "councilor", 1), {
        userId: "councilor-1",
        movementType: "absent",
        source: "self",
      }),
      (error: unknown) => error instanceof SessionAttendanceAccessError && error.status === 403,
      "Self confirmation is limited to confirming presence.",
    );
    const confirmation = await attendance.appendMovement(1, actor("councilor-1", "councilor", 1), {
      userId: "councilor-1",
      movementType: "present",
      source: "self",
    });
    assert.equal(confirmation.source, "self");
    const repeatedConfirmation = await attendance.appendMovement(1, actor("councilor-1", "councilor", 1), {
      userId: "councilor-1",
      movementType: "present",
      source: "self",
    });
    assert.equal(repeatedConfirmation.id, confirmation.id);
    const active = await attendance.control(1, actor("board-1", "councilor", 1));
    assert.equal(active.totals.present, 1);
    assert.equal(active.roster.length, 3, "the roster includes only active councilor accounts in this legislature");
    assert.equal(active.roster.some((person: any) => person.userId === "inactive-1"), false);
    assert.equal(active.roster.find((person: any) => person.userId === "councilor-1")?.currentStatus, "present");
    assert.equal(active.currentCall.callType, "initial");

    await attendance.appendMovement(1, actor("admin-1", "admin", 1), {
      userId: "councilor-2",
      movementType: "late",
      reason: "Chegada após o início da chamada.",
    });
    await attendance.closeCall(1, actor("board-1", "councilor", 1));
    await attendance.openCall(1, actor("admin-1", "admin", 1), "intermediate");
    const secondCallConfirmation = await attendance.appendMovement(1, actor("councilor-1", "councilor", 1), {
      userId: "councilor-1",
      movementType: "present",
      source: "self",
    });
    assert.notEqual(secondCallConfirmation.id, confirmation.id, "a later call must have its own confirmation");
    const afterManualRecord = await attendance.control(1, actor("admin-1", "admin", 1));
    assert.equal(afterManualRecord.totals.present, 2);
    assert.equal(afterManualRecord.totals.quorumReached, true);
    assert.equal(afterManualRecord.history.length, 3);
    await attendance.closeCall(1, actor("board-1", "councilor", 1));
    const closed = await attendance.control(1, actor("admin-1", "admin", 1));
    assert.equal(closed.currentCall, null);
    assert.equal(closed.calls[0].status, "closed");
    assert.equal(closed.calls.length, 2);
    await attendance.configureQuorum(1, actor("admin-1", "admin", 1), { minimum: null, rule: "", basis: "" });
    const cleared = await attendance.control(1, actor("admin-1", "admin", 1));
    assert.equal(cleared.quorumConfiguration, null);
    assert.equal(cleared.totals.quorumReached, null);
  } finally {
    await pg.close();
  }
});

test("delegated active staff can operate only the session they were assigned", async () => {
  const { pg, sql } = await fixture();
  const attendance = new SessionAttendanceRepository(sql);
  try {
    await attendance.grantOperator(1, "operator-1", actor("admin-1", "admin", 1), true);
    const assignedSessions = await attendance.sessions(actor("operator-1", "executive", 1));
    assert.equal(assignedSessions.length, 1);
    await attendance.openCall(1, actor("operator-1", "executive", 1), "for_voting");
    await attendance.appendMovement(1, actor("operator-1", "executive", 1), {
      userId: "councilor-2",
      movementType: "present",
    });
    const data = await attendance.control(1, actor("operator-1", "executive", 1));
    assert.equal(data.roster.find((person: any) => person.userId === "councilor-2")?.currentStatus, "present");
    await attendance.grantOperator(1, "operator-1", actor("admin-1", "admin", 1), false);
    await assert.rejects(
      attendance.control(1, actor("operator-1", "executive", 1)),
      (error: unknown) => error instanceof SessionAttendanceAccessError,
    );
  } finally {
    await pg.close();
  }
});

test("justification decisions create attendance history and corrections do not erase records", async () => {
  const { pg, sql } = await fixture();
  const attendance = new SessionAttendanceRepository(sql);
  try {
    await attendance.openCall(1, actor("admin-1", "admin", 1), "initial");
    const first = await attendance.appendMovement(1, actor("admin-1", "admin", 1), {
      userId: "councilor-1",
      movementType: "present",
    });
    const justification = await attendance.submitJustification({
      id: randomUUID(),
      eventId: 1,
      userId: "councilor-2",
      reason: "Impedimento de saúde informado ao gabinete.",
      filePath: "r2/test/private",
      fileName: "justificativa.pdf",
      fileType: "application/pdf",
    });
    await assert.rejects(
      attendance.attachment(1, justification.id, actor("councilor-1", "councilor", 1)),
      (error: unknown) => error instanceof SessionAttendanceAccessError && error.status === 403,
    );
    assert.equal((await attendance.attachment(1, justification.id, actor("councilor-2", "councilor", 1))).fileName, "justificativa.pdf");
    await attendance.decideJustification(
      1, justification.id, actor("admin-1", "admin", 1), "approved", "Documento recebido e conferido.",
    );
    const state = await attendance.control(1, actor("admin-1", "admin", 1));
    assert.equal(state.roster.find((person: any) => person.userId === "councilor-2")?.currentStatus, "justified");
    assert.equal(state.justifications[0].status, "approved");

    await sql("UPDATE events SET event_date = now() - interval '1 day' WHERE id = 1");
    const correction = await attendance.appendMovement(1, actor("admin-1", "admin", 1), {
      userId: "councilor-1",
      movementType: "absent",
      occurredAt: new Date(Date.now() - 86400000).toISOString(),
      reason: "Retificação formal após conferência da ata.",
      correctionOf: first.id,
    });
    assert.ok(correction.id);
    const movements = await sql("SELECT id, corrects_movement_id FROM session_attendance_movements WHERE event_id = 1 ORDER BY created_at");
    assert.equal(movements.length, 3);
    assert.equal(movements.filter((movement: any) => movement.id === first.id).length, 1);
    assert.equal(movements.find((movement: any) => movement.id === correction.id)?.corrects_movement_id, first.id);

    const correctedState = await attendance.control(1, actor("admin-1", "admin", 1));
    assert.equal(correctedState.totals.present, 0);
    assert.equal(correctedState.totals.absent, 2);
    assert.equal(correctedState.totals.justified, 1);
    assert.ok(correctedState.history.some((movement: any) => movement.id === first.id),
      "the original movement remains available in the audit history");
    assert.ok(correctedState.history.some((movement: any) =>
      movement.id === correction.id && movement.correctsMovementId === first.id),
    "the correction remains linked to the original movement");

    await sql("UPDATE users SET partido = 'Partido A' WHERE id = 'councilor-1'");
    const [{ eventDate }] = await sql("SELECT event_date::date::text AS \"eventDate\" FROM events WHERE id = 1");
    const correctedReport = await attendance.report(actor("admin-1", "admin", 1), {
      eventId: 1,
      userId: "councilor-1",
      party: "Partido A",
      startDate: eventDate,
      endDate: eventDate,
      legislatureId: 1,
    });
    assert.equal(correctedReport.length, 1);
    assert.equal(correctedReport[0].id, correction.id);
    assert.equal(correctedReport[0].movementType, "absent");
    assert.equal(correctedReport[0].reason, "Retificação formal após conferência da ata.");
  } finally {
    await pg.close();
  }
});

test("attendance reports include unrecorded absences and support party, period, and legislature filters", async () => {
  const { pg, sql } = await fixture();
  const attendance = new SessionAttendanceRepository(sql);
  try {
    const report = await attendance.report(actor("admin-1", "admin", 1), {});
    assert.equal(report.length, 3);
    assert.ok(report.every((record: any) => record.movementType === "absent"));
    const emptyFilterReport = await attendance.report(actor("admin-1", "admin", 1), {
      eventId: "" as unknown as number,
      userId: "",
      party: "",
      startDate: "",
      endDate: "",
      legislatureId: "" as unknown as number,
    });
    assert.equal(emptyFilterReport.length, 3, "blank filters should behave like omitted filters");
    const options = await attendance.reportOptions(actor("admin-1", "admin", 1));
    assert.equal(options.people.length, 3);
    assert.equal(options.legislatures[0].number, 1);

    await sql("UPDATE users SET partido = 'Partido A' WHERE id = 'councilor-1'");
    const filtered = await attendance.report(actor("admin-1", "admin", 1), {
      party: "Partido A",
      legislatureId: 1,
      eventId: 1,
    });
    assert.deepEqual(filtered.map((record: any) => record.userId), ["councilor-1"]);
    const byDate = await attendance.report(actor("admin-1", "admin", 1), {
      startDate: "1900-01-01",
      endDate: "1900-12-31",
    });
    assert.equal(byDate.length, 0);
  } finally {
    await pg.close();
  }
});
