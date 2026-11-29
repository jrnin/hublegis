import type { SessionPanelControlCommand, SessionPanelRuntime } from "../../shared/councilorPanel";

export type PanelAgendaItem = { id: string; appreciationType: string };
export type PanelSpeakerRequest = { id: string; status: string };

export class SessionPanelConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SessionPanelConflictError";
  }
}

export function canOperateSession(input: {
  active: boolean;
  role: string;
  userLegislatureId: number | null;
  eventLegislatureId: number;
  isCurrentBoardMember: boolean;
}) {
  if (!input.active) return false;
  if (input.role === "admin") return true;
  return input.role === "councilor" &&
    input.userLegislatureId === input.eventLegislatureId &&
    input.isCurrentBoardMember;
}

export function applySessionPanelCommand(
  state: SessionPanelRuntime,
  command: SessionPanelControlCommand,
  agendaItems: PanelAgendaItem[],
  speakerRequests: PanelSpeakerRequest[],
  now: Date,
): SessionPanelRuntime {
  if (command.expectedRevision !== state.revision) {
    throw new SessionPanelConflictError("A sessão mudou. Atualize o painel antes de continuar.");
  }
  const next: SessionPanelRuntime = { ...state, revision: state.revision + 1, updatedAt: now.toISOString() };
  const currentItem = agendaItems.find((item) => item.id === state.currentItemId);

  switch (command.action) {
    case "open_call":
      if (state.attendanceCallOpen) throw new SessionPanelConflictError("A chamada já está aberta.");
      next.attendanceCallOpen = true;
      return next;
    case "close_call":
      if (!state.attendanceCallOpen) throw new SessionPanelConflictError("A chamada já está encerrada.");
      next.attendanceCallOpen = false;
      return next;
    case "open_speech":
      if (state.speechRequestsOpen) throw new SessionPanelConflictError("As solicitações de palavra já estão abertas.");
      next.speechRequestsOpen = true;
      return next;
    case "close_speech":
      if (!state.speechRequestsOpen) throw new SessionPanelConflictError("As solicitações de palavra já estão encerradas.");
      if (state.activeSpeakerRequestId) throw new SessionPanelConflictError("Encerre a fala em andamento antes de fechar as inscrições.");
      next.speechRequestsOpen = false;
      return next;
    case "select_item":
      if (["open", "closed", "tallied"].includes(state.votingState?.phase ?? "")) {
        throw new SessionPanelConflictError("Conclua ou anule a votação atual antes de trocar a matéria.");
      }
      if (state.activeVotingRound) throw new SessionPanelConflictError("Encerre a votação antes de trocar a matéria em apreciação.");
      if (state.activeSpeakerRequestId) throw new SessionPanelConflictError("Encerre a fala em andamento antes de trocar a matéria.");
      if (command.itemId && !agendaItems.some((item) => item.id === command.itemId)) {
        throw new SessionPanelConflictError("A matéria selecionada não pertence à pauta desta sessão.");
      }
      next.currentItemId = command.itemId;
      next.timerStartedAt = null;
      next.timerElapsedSeconds = 0;
      next.activeSpeakerRequestId = null;
      return next;
    case "timer_start":
      if (!currentItem) throw new SessionPanelConflictError("Selecione uma matéria antes de iniciar o cronômetro.");
      if (state.timerStartedAt) throw new SessionPanelConflictError("O cronômetro já está em andamento.");
      if (state.activeSpeakerRequestId) throw new SessionPanelConflictError("A fala em andamento já controla o cronômetro.");
      next.timerStartedAt = now.toISOString();
      return next;
    case "timer_pause":
      if (!state.timerStartedAt) throw new SessionPanelConflictError("O cronômetro não está em andamento.");
      next.timerElapsedSeconds += Math.max(0, Math.floor((now.getTime() - Date.parse(state.timerStartedAt)) / 1000));
      next.timerStartedAt = null;
      return next;
    case "timer_reset":
      if (!currentItem) throw new SessionPanelConflictError("Selecione uma matéria antes de zerar o cronômetro.");
      if (state.activeSpeakerRequestId) throw new SessionPanelConflictError("Encerre a fala antes de zerar o cronômetro.");
      next.timerStartedAt = null;
      next.timerElapsedSeconds = 0;
      return next;
    case "open_vote":
      if (state.votingState?.phase !== "quorum" || !state.votingState.quorum?.verifiedAt) {
        throw new SessionPanelConflictError("Conclua a discussão e verifique o quórum antes de abrir a votação.");
      }
      if (state.activeVotingRound) throw new SessionPanelConflictError("Já existe uma rodada aberta nesta sessão.");
      if (!currentItem || currentItem.appreciationType !== "votacao") {
        throw new SessionPanelConflictError("Selecione uma matéria configurada para votação.");
      }
      return next;
    case "close_vote":
      if (state.votingState?.phase !== "open") throw new SessionPanelConflictError("A matéria não está em votação aberta.");
      if (!state.activeVotingRound) throw new SessionPanelConflictError("Não há votação aberta.");
      next.activeVotingRound = null;
      return next;
    case "grant_speaker": {
      if (!state.speechRequestsOpen) throw new SessionPanelConflictError("As solicitações de palavra estão fechadas.");
      if (state.activeSpeakerRequestId) throw new SessionPanelConflictError("Já existe uma fala em andamento.");
      const request = speakerRequests.find((entry) => entry.id === command.requestId && entry.status === "requested");
      if (!request) throw new SessionPanelConflictError("A solicitação não está mais aguardando atendimento.");
      if ("itemId" in request && request.itemId && request.itemId !== state.currentItemId) {
        throw new SessionPanelConflictError("A solicitação pertence a outra matéria; peça ao vereador que solicite a palavra novamente.");
      }
      next.activeSpeakerRequestId = request.id;
      next.timerStartedAt = now.toISOString();
      next.timerElapsedSeconds = 0;
      return next;
    }
    case "finish_speaker":
      if (state.activeSpeakerRequestId !== command.requestId) {
        throw new SessionPanelConflictError("Esta fala não está em andamento.");
      }
      next.activeSpeakerRequestId = null;
      next.timerStartedAt = null;
      next.timerElapsedSeconds += state.timerStartedAt
        ? Math.max(0, Math.floor((now.getTime() - Date.parse(state.timerStartedAt)) / 1000))
        : 0;
      return next;
    case "cancel_speaker": {
      const request = speakerRequests.find((entry) => entry.id === command.requestId && entry.status === "requested");
      if (!request) throw new SessionPanelConflictError("A solicitação não está mais aguardando atendimento.");
      return next;
    }
  }
  throw new SessionPanelConflictError("Comando de sessão não reconhecido.");
}
