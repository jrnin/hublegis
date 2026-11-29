import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  MapPin,
  Radio,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { publicDisplayMode, type PublicDisplayMode, type PublicDisplaySession } from "@shared/sessionPublicDisplay";
import { votingPhaseLabels } from "@shared/sessionVoting";

type SessionPublicDisplayProps = {
  session: PublicDisplaySession | null;
  serverTime: string;
  isLoading?: boolean;
  error?: string | null;
};

function formatDate(value: string) {
  const datePart = value.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" }).format(date);
}

function formatClock(date: Date) {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(date);
}

function formatElapsed(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return [hours, minutes, remainder].map((part) => String(part).padStart(2, "0")).join(":");
}

function appreciationLabel(value: string) {
  const labels: Record<string, string> = { leitura: "Leitura", discussao: "Discussão", votacao: "Votação" };
  return labels[value?.toLowerCase()] ?? value;
}

function speakerContextLabel(value: string) {
  const labels: Record<string, string> = {
    expediente: "Expediente",
    discussao: "Discussão",
    tribuna: "Tribuna",
    explicacoes: "Explicações pessoais",
  };
  return labels[value] ?? "Fala";
}

function DisplayFrame({
  children,
  mode,
}: {
  children: ReactNode;
  mode: PublicDisplayMode;
}) {
  return (
    <main
      data-display-mode={mode}
      className="min-h-[100dvh] bg-[#e6efeb] px-3 py-3 text-[#18372f] sm:px-6 sm:py-5 lg:px-8 lg:py-6"
    >
      <div className="mx-auto flex min-h-[calc(100dvh-1.5rem)] w-full max-w-[1600px] flex-col overflow-hidden rounded-[1.15rem] border border-[#c8d9d0] bg-[#f7faf8] shadow-[0_16px_54px_rgba(19,59,48,0.13)] sm:min-h-[calc(100dvh-2.5rem)] sm:rounded-[1.5rem]">
        {children}
      </div>
    </main>
  );
}

function DisplayHeader({ time }: { time: string }) {
  return (
    <header className="flex flex-col gap-4 bg-[linear-gradient(105deg,#252525_0%,#167f84_53%,#0b663c_100%)] px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10 lg:py-5">
      <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 sm:h-12 sm:w-12">
          <ShieldCheck className="h-6 w-6 text-[#d2e8bd]" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[0.63rem] font-bold uppercase tracking-[0.18em] text-[#c9e2c9] sm:text-xs">Poder Legislativo Municipal</p>
          <h1 className="mt-1 truncate text-lg font-semibold tracking-tight sm:text-xl">Painel público do plenário</h1>
        </div>
      </div>
      <div className="flex w-fit items-center gap-3 rounded-lg border border-white/15 bg-[#173b37]/45 px-3.5 py-2 sm:self-auto">
        <Clock3 className="h-4 w-4 text-[#c9e2c9]" aria-hidden="true" />
        <time className="font-mono text-lg tabular-nums tracking-[0.08em]" aria-label="Horário local">{time}</time>
        <span className="ml-1 h-2 w-2 rounded-full bg-[#d1df8b]" aria-label="Painel atualizado" />
      </div>
    </header>
  );
}

function SessionIdentity({ session }: { session: PublicDisplaySession }) {
  return (
    <section className="border-b border-[#dce7e1] bg-[#edf4f0] px-5 py-4 sm:flex sm:items-center sm:justify-between sm:gap-5 sm:px-8 lg:px-10">
      <div className="min-w-0">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.17em] text-[#39715c]">Sessão legislativa</p>
        <h2 className="mt-1 break-words text-xl font-bold tracking-tight text-[#173f35] sm:text-2xl">
          {session.event.category} <span className="whitespace-nowrap">nº {session.event.eventNumber}</span>
        </h2>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-[#506b61] sm:mt-0 sm:justify-end">
        <span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4 text-[#39715c]" aria-hidden="true" />{formatDate(session.event.eventDate)} · {session.event.eventTime.slice(0, 5)}</span>
        {session.event.location && <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-[#39715c]" aria-hidden="true" />{session.event.location}</span>}
      </div>
    </section>
  );
}

function StageHeading({ eyebrow, title, detail }: { eyebrow: string; title: string; detail?: string }) {
  return (
    <div className="max-w-5xl">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#39715c] sm:text-sm">{eyebrow}</p>
      <h2 className="mt-3 break-words text-[clamp(2rem,5.2vw,5.2rem)] font-bold leading-[1.04] tracking-[-0.045em] text-[#173f35]">{title}</h2>
      {detail && <p className="mt-4 max-w-3xl text-base leading-relaxed text-[#597268] sm:text-xl">{detail}</p>}
    </div>
  );
}

function StatePanel({
  kind,
  message,
  detail,
}: {
  kind: "loading" | "error" | "empty";
  message: string;
  detail: string;
}) {
  const Icon = kind === "error" ? Radio : kind === "loading" ? Clock3 : CalendarDays;
  return (
    <DisplayFrame mode="waiting">
      <section className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center sm:px-12" aria-live="polite">
        <span className={`flex h-16 w-16 items-center justify-center rounded-2xl border ${kind === "error" ? "border-[#e3c7ba] bg-[#fbf0eb] text-[#92543b]" : "border-[#c9ddd2] bg-[#eaf3ee] text-[#28634e]"}`}>
          <Icon className={`h-7 w-7 ${kind === "loading" ? "animate-pulse motion-reduce:animate-none" : ""}`} aria-hidden="true" />
        </span>
        <h2 className="mt-6 max-w-2xl text-2xl font-bold tracking-tight text-[#173f35] sm:text-4xl">{message}</h2>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[#60746c] sm:text-base">{detail}</p>
        <div className="mt-10 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#71827a]">
          <span className="h-px w-8 bg-[#bacbc2]" />Informação pública da sessão<span className="h-px w-8 bg-[#bacbc2]" />
        </div>
      </section>
      <DisplayFooter />
    </DisplayFrame>
  );
}

function DisplayFooter() {
  return (
    <footer className="flex flex-col gap-2 border-t border-[#dce7e1] bg-[#f7faf8] px-5 py-4 text-xs text-[#6b7e75] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
      <span>Câmara Municipal · Painel público do plenário</span>
      <span className="font-medium">Informações oficiais da sessão</span>
    </footer>
  );
}

function AttendanceStage({ session }: { session: PublicDisplaySession }) {
  const attendance = session.attendance;
  return (
    <section className="flex flex-1 flex-col justify-center px-6 py-10 sm:px-10 lg:px-14 lg:py-14" aria-label="Chamada nominal" aria-live="polite">
      <StageHeading
        eyebrow={attendance?.callOpen ? "Chamada nominal aberta" : "Verificação de presença"}
        title="Registro de presença"
        detail="A presença será exibida conforme confirmação oficial da sessão."
      />
      {attendance ? (
        <div className="mt-8 grid gap-5 sm:mt-12 sm:grid-cols-[minmax(0,1fr)_minmax(240px,0.65fr)]">
          <div className="grid grid-cols-2 gap-3 sm:gap-5">
            <div className="rounded-2xl border border-[#d3e1da] bg-white/70 p-4 sm:p-7">
              <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#688078] sm:text-sm">Presentes</p>
              <p className="mt-3 font-mono text-[clamp(2.8rem,8vw,6rem)] font-semibold leading-none tabular-nums tracking-[-0.06em] text-[#0b663c]">{attendance.present}</p>
            </div>
            <div className="rounded-2xl border border-[#d3e1da] bg-white/70 p-4 sm:p-7">
              <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#688078] sm:text-sm">Total de cadeiras</p>
              <p className="mt-3 font-mono text-[clamp(2.8rem,8vw,6rem)] font-semibold leading-none tabular-nums tracking-[-0.06em] text-[#173f35]">{attendance.total}</p>
            </div>
          </div>
          <div className="flex flex-col justify-center rounded-2xl border border-[#d3e1da] bg-[#eaf3ee] p-5 sm:p-7">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-[#39715c]"><UsersRound className="h-4 w-4" aria-hidden="true" />Quórum</div>
            <p className="mt-3 text-2xl font-bold text-[#173f35] sm:text-3xl">
              {attendance.quorumReached === null || attendance.minimum === null
                ? "Não configurado"
                : attendance.quorumReached ? "Alcançado" : "Não alcançado"}
            </p>
            <p className="mt-2 text-sm leading-6 text-[#597268]">
              {attendance.minimum === null
                ? "O mínimo de presença não foi configurado para esta sessão."
                : `Mínimo informado: ${attendance.minimum} presença(s).`}
            </p>
          </div>
        </div>
      ) : (
        <p className="mt-8 rounded-xl border border-[#d3e1da] bg-white/70 px-5 py-4 text-base text-[#597268]">Aguardando confirmação oficial dos dados de presença.</p>
      )}
    </section>
  );
}

function MatterStage({ session }: { session: PublicDisplaySession }) {
  const item = session.currentItem;
  const phase = session.runtime.votingState?.phase;
  const phaseLabel = item?.appreciationType === "votacao" && phase && phase !== "waiting"
    ? votingPhaseLabels[phase] : appreciationLabel(item?.appreciationType ?? "");
  return (
    <section className="flex flex-1 flex-col justify-center px-6 py-10 sm:px-10 lg:px-14 lg:py-16" aria-label="Matéria em apreciação" aria-live="polite">
      <div className="mb-7 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#39715c] sm:mb-10 sm:text-sm">
        <FileText className="h-4 w-4" aria-hidden="true" /> Matéria em apreciação
      </div>
      <p className="text-sm font-semibold text-[#71847b] sm:text-base">{item?.sectionTitle}</p>
      <h2 className="mt-3 max-w-6xl break-words text-[clamp(2rem,5.5vw,5.8rem)] font-bold leading-[1.04] tracking-[-0.045em] text-[#173f35]">
        {item?.title || "Matéria em pauta"}
      </h2>
      <div className="mt-7 flex flex-wrap items-center gap-3">
        {item?.appreciationType && <span className="rounded-lg border border-[#cbded3] bg-[#eaf3ee] px-4 py-2 text-sm font-bold text-[#28634e]">{phaseLabel}</span>}
        {item?.turn && <span className="rounded-lg border border-[#d6e2dc] bg-white/65 px-4 py-2 text-sm font-semibold text-[#536d62]">Turno: {item.turn}</span>}
      </div>
      {(item?.ementa || item?.author) && (
        <div className="mt-8 grid gap-5 border-t border-[#dce7e1] pt-6 sm:grid-cols-2 sm:pt-8">
          {item.ementa && <div><p className="text-xs font-bold uppercase tracking-[0.15em] text-[#688078]">Ementa</p><p className="mt-2 max-w-3xl text-base leading-relaxed text-[#435f54] sm:text-lg">{item.ementa}</p></div>}
          {item.author && <div><p className="text-xs font-bold uppercase tracking-[0.15em] text-[#688078]">Autoria</p><p className="mt-2 text-base font-semibold text-[#435f54] sm:text-lg">{item.author}</p></div>}
        </div>
      )}
    </section>
  );
}

function SpeakerStage({
  session,
  remaining,
  elapsed,
}: {
  session: PublicDisplaySession;
  remaining: number;
  elapsed: number;
}) {
  const speaker = session.activeSpeaker!;
  const started = Boolean(session.runtime.timerStartedAt);
  const isPaused = !started && elapsed > 0;
  const initials = speaker.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return (
    <section className="flex flex-1 flex-col justify-center px-6 py-10 sm:px-10 lg:px-14 lg:py-14" aria-label="Orador com a palavra" aria-live="polite">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#39715c] sm:text-sm">Com a palavra · {speakerContextLabel(speaker.context)}</p>
      <div className="mt-7 flex flex-col gap-8 sm:mt-10 lg:flex-row lg:items-center lg:gap-12">
        {speaker.photo
          ? <img src={speaker.photo} alt={`Foto de ${speaker.name}`} className="h-28 w-28 shrink-0 rounded-full border-4 border-[#cbded3] object-cover sm:h-40 sm:w-40 lg:h-52 lg:w-52" />
          : <span aria-hidden="true" className="flex h-28 w-28 shrink-0 items-center justify-center rounded-full border-4 border-[#cbded3] bg-[#eaf3ee] text-3xl font-semibold text-[#28634e] sm:h-40 sm:w-40 sm:text-5xl lg:h-52 lg:w-52">{initials}</span>}
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-[clamp(2rem,5vw,5.2rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[#173f35]">{speaker.name}</h2>
          <div className="mt-7 rounded-2xl border border-[#cadbd2] bg-[#edf4f0] p-5 sm:mt-9 sm:p-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#57756a]">Tempo restante</p>
                <p className="mt-2 font-mono text-[clamp(3rem,9vw,7rem)] font-semibold leading-none tabular-nums tracking-[-0.07em] text-[#173f35]" aria-live="off">{formatElapsed(remaining)}</p>
              </div>
              <div className="sm:pb-2 sm:text-right">
                <p className="text-sm font-bold text-[#28634e]">{started ? "Cronômetro em andamento" : isPaused ? "Cronômetro pausado" : "Cronômetro não iniciado"}</p>
                {elapsed > speaker.durationSeconds && <p className="mt-1 text-sm font-semibold text-[#8a5839]">Tempo previsto excedido</p>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function VotingStage({ session }: { session: PublicDisplaySession }) {
  const voting = session.runtime.votingState;
  const reception = voting?.reception;
  const participants = reception?.participants ?? [];
  const voteLabel = voting ? votingPhaseLabels[voting.phase] : "Votação";
  return (
    <section className="flex flex-1 flex-col justify-center px-6 py-8 sm:px-10 lg:px-14 lg:py-12" aria-label="Recebimento da votação" aria-live="polite">
      <StageHeading eyebrow={voting?.phase === "open" ? "Votação aberta" : "Aguardando divulgação autorizada"} title={voteLabel} detail="O painel informa o recebimento dos votos. As escolhas individuais permanecem reservadas até a autorização explícita da Presidência." />
      <div className="mt-7 grid gap-4 sm:mt-9 sm:grid-cols-3">
        <CountPanel label="Votos recebidos" count={reception?.received} />
        <CountPanel label="Aguardando registro" count={reception?.notVoted} />
        <CountPanel label="Eleitores elegíveis" count={reception?.eligible} />
      </div>
      <div className="mt-6 rounded-2xl border border-[#d3e1da] bg-white/70 p-4 sm:p-6">
        <h3 className="text-xs font-bold uppercase tracking-[0.15em] text-[#57756a]">Situação de recebimento nominal</h3>
        {participants.length ? (
          <ul className="mt-3 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map((person, index) => (
              <li key={`${person.name}-${index}`} className="flex min-w-0 items-center justify-between gap-3 border-b border-[#e2ebe6] py-3 text-sm sm:text-base">
                <span className="truncate font-medium text-[#28483d]">{person.name}</span>
                <span className={`shrink-0 text-xs font-bold sm:text-sm ${person.received ? "text-[#28634e]" : "text-[#85683a]"}`}>
                  {person.received ? `Recebido · ${person.source === "manual" ? "registro manual" : person.source === "electronic" ? "eletrônico" : "registrado"}` : "Aguardando"}
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-sm leading-6 text-[#60746c]">Aguardando dados de recebimento da votação.</p>}
      </div>
    </section>
  );
}

function CountPanel({ label, count }: { label: string; count?: number }) {
  return (
    <div className="rounded-2xl border border-[#d3e1da] bg-[#edf4f0] p-4 sm:p-6">
      <p className="text-xs font-bold uppercase tracking-[0.13em] text-[#688078] sm:text-sm">{label}</p>
      <p className="mt-3 font-mono text-[clamp(2.5rem,6vw,4.8rem)] font-semibold leading-none tabular-nums tracking-[-0.06em] text-[#173f35]">{count ?? "—"}</p>
    </div>
  );
}

function ResultStage({ session }: { session: PublicDisplaySession }) {
  const voting = session.runtime.votingState!;
  const tally = voting.tally!;
  const proclamation = voting.proclamation!;
  return (
    <section className="flex flex-1 flex-col justify-center px-6 py-8 sm:px-10 lg:px-14 lg:py-12" aria-label="Resultado proclamado" aria-live="polite">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#28634e] sm:text-sm">
        <CheckCircle2 className="h-5 w-5" aria-hidden="true" />Resultado oficialmente proclamado
      </div>
      <h2 className="mt-5 max-w-5xl whitespace-pre-wrap break-words text-[clamp(2rem,5vw,5rem)] font-bold leading-[1.07] tracking-[-0.045em] text-[#173f35]">{proclamation.declaration}</h2>
      <p className="mt-5 max-w-4xl whitespace-pre-wrap text-base leading-relaxed text-[#506b61] sm:text-xl">{proclamation.basis}</p>
      <div className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:grid-cols-4 sm:gap-4">
        <TallyPanel label="A favor" count={tally.favor} />
        <TallyPanel label="Contra" count={tally.against} />
        <TallyPanel label="Abstenções" count={tally.abstention} />
        <TallyPanel label="Não votaram" count={tally.notVoted} />
      </div>
      {Boolean(voting.nominalVotes?.length) && (
        <div className="mt-7 rounded-xl border border-[#d3e1da] bg-white/70 p-4 sm:p-6">
          <h3 className="text-sm font-bold uppercase tracking-wide text-[#39715c]">Votos nominais autorizados</h3>
          <ul className="mt-3 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            {voting.nominalVotes!.map((vote, index) => (
              <li key={`${vote.name}-${index}`} className="flex min-w-0 items-center justify-between gap-3 border-b border-[#e2ebe6] py-3 text-base">
                <span className="break-words">{vote.name}</span>
                <strong className="shrink-0">{vote.choice === "A_FAVOR" ? "A favor" : vote.choice === "CONTRA" ? "Contra" : "Abstenção"}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function TallyPanel({ label, count }: { label: string; count?: number }) {
  return (
    <div className="rounded-xl border border-[#d3e1da] bg-white/70 p-4 sm:p-5">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-[#688078] sm:text-xs">{label}</p>
      <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-[#173f35] sm:text-4xl">{count ?? "—"}</p>
    </div>
  );
}

function ClosedStage({ mode }: { mode: "suspended" | "finished" }) {
  const suspended = mode === "suspended";
  return (
    <section className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center sm:px-10" role="status" aria-live="polite">
      <span className={`flex h-16 w-16 items-center justify-center rounded-2xl border ${suspended ? "border-[#e5d6ae] bg-[#faf3df] text-[#806932]" : "border-[#cadbd2] bg-[#eaf3ee] text-[#28634e]"}`}>
        {suspended ? <Clock3 className="h-7 w-7" aria-hidden="true" /> : <ShieldCheck className="h-7 w-7" aria-hidden="true" />}
      </span>
      <p className="mt-7 text-xs font-bold uppercase tracking-[0.2em] text-[#57756a]">{suspended ? "Sessão suspensa" : "Sessão encerrada"}</p>
      <h2 className="mt-3 max-w-4xl text-[clamp(2rem,5vw,4.8rem)] font-bold leading-tight tracking-[-0.04em] text-[#173f35]">
        {suspended ? "Os trabalhos estão temporariamente suspensos." : "Os trabalhos desta sessão foram oficialmente encerrados."}
      </h2>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#60746c] sm:text-lg">
        {suspended ? "As informações ao vivo serão retomadas após a confirmação oficial da continuidade." : "Este painel apresenta o estado oficial da sessão."}
      </p>
    </section>
  );
}

export default function SessionPublicDisplay({
  session,
  serverTime,
  isLoading = false,
  error = null,
}: SessionPublicDisplayProps) {
  const [localNow, setLocalNow] = useState(() => Date.now());
  const serverAnchor = useMemo(() => {
    const parsed = Date.parse(serverTime);
    return Number.isFinite(parsed) ? parsed : null;
  }, [serverTime]);
  const receivedAt = useMemo(() => Date.now(), [serverTime]);
  useEffect(() => {
    const interval = window.setInterval(() => setLocalNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const displayNow = serverAnchor === null
    ? new Date(localNow)
    : new Date(serverAnchor + Math.max(0, localNow - receivedAt));
  const mode = publicDisplayMode(session);
  const timerStartedAt = session?.runtime.timerStartedAt ? Date.parse(session.runtime.timerStartedAt) : Number.NaN;
  const elapsed = session
    ? Math.max(0, session.runtime.timerElapsedSeconds + (Number.isFinite(timerStartedAt) ? Math.max(0, Math.floor((displayNow.getTime() - timerStartedAt) / 1000)) : 0))
    : 0;
  const speakerRemaining = session?.activeSpeaker ? Math.max(0, session.activeSpeaker.durationSeconds - elapsed) : 0;

  if (error) return <StatePanel kind="error" message="Não foi possível carregar a sessão" detail={error} />;
  if (isLoading || session === undefined) {
    return <StatePanel kind="loading" message="Carregando informações da sessão" detail="O painel será atualizado assim que os dados oficiais estiverem disponíveis." />;
  }
  if (!session) return <StatePanel kind="empty" message="Nenhuma sessão em andamento" detail="As informações da próxima sessão serão exibidas aqui quando estiverem disponíveis." />;

  return (
    <DisplayFrame mode={mode}>
      <DisplayHeader time={formatClock(displayNow)} />
      <SessionIdentity session={session} />
      {mode === "attendance" && <AttendanceStage session={session} />}
      {mode === "matter" && <MatterStage session={session} />}
      {mode === "speaker" && <SpeakerStage session={session} remaining={speakerRemaining} elapsed={elapsed} />}
      {mode === "voting" && <VotingStage session={session} />}
      {mode === "result" && <ResultStage session={session} />}
      {(mode === "suspended" || mode === "finished") && <ClosedStage mode={mode} />}
      {mode === "waiting" && (
        <section className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center" aria-live="polite">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#39715c]">Acompanhamento oficial</p>
          <h2 className="mt-4 text-3xl font-bold tracking-tight text-[#173f35] sm:text-5xl">{session.runtime.execution?.status === "running" ? "Aguardando a próxima etapa" : "Aguardando o início dos trabalhos"}</h2>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-[#60746c]">As informações serão atualizadas conforme o estado oficial da sessão.</p>
        </section>
      )}
      <DisplayFooter />
    </DisplayFrame>
  );
}
