import { executionSteps, type ExecutionState, type ExecutionCommand } from "../../shared/sessionExecution";
import { SessionPanelConflictError } from "./domain";

export function transitionExecution(state: ExecutionState, command: ExecutionCommand, blockers: string[], now: Date): ExecutionState {
  const fail = (message: string): never => { throw new SessionPanelConflictError(message); };
  const at = now.toISOString();
  const next: ExecutionState = { ...state, steps: { ...state.steps } };
  if (state.status === "finished") fail("A sessão foi encerrada. O histórico permanece disponível somente para consulta.");
  if (command.action === "occurrence") return next;
  if (command.action === "start") {
    if (state.status !== "prepared") fail("A sessão já foi iniciada.");
    if (blockers.length) fail(blockers.join(" "));
    return { ...next, status: "running", startedAt: at, stepStartedAt: at };
  }
  if (command.action === "resume") {
    if (state.status !== "suspended") fail("A sessão não está suspensa.");
    return { ...next, status: "running", suspendedAt: null, suspendedSeconds: state.suspendedSeconds + Math.max(0, Math.floor((now.getTime() - Date.parse(state.suspendedAt!)) / 1000)) };
  }
  if (state.status !== "running") fail("Inicie ou retome a sessão antes de executar este comando.");
  if (command.action === "suspend") {
    if (blockers.length) fail(blockers.join(" "));
    return { ...next, status: "suspended", suspendedAt: at };
  }
  if (command.action === "finish") {
    if (state.step !== executionSteps.length - 1 || blockers.length) fail(blockers.join(" ") || "Conclua o roteiro antes de encerrar a sessão.");
    next.status = "finished";
    next.endedAt = at;
    next.steps.closing = { status: "completed", at };
    return next;
  }
  if (state.step >= executionSteps.length - 1) fail("Utilize o comando de encerramento para finalizar a sessão.");
  if (command.action === "advance" && blockers.length) fail(blockers.join(" "));
  // Structural locks (open call/vote/speech) cannot be bypassed by waiving a step.
  if (command.action === "waive" && blockers.some(b => b.startsWith("Encerre") || b.startsWith("Conclua a votação"))) fail(blockers.join(" "));
  next.steps[executionSteps[state.step].id] = {
    status: command.action === "waive" ? "waived" : "completed", at,
    ...(command.action === "waive" ? { reason: command.reason } : {}),
  };
  next.step += 1;
  next.stepStartedAt = at;
  return next;
}
