import type { DraftService } from "./types";

export class DraftServiceUnavailableError extends Error {
  constructor(message = "O acesso operacional e os dados de referência não estão disponíveis.") {
    super(message);
    this.name = "DraftServiceUnavailableError";
  }
}

/**
 * Production-safe default: deliberately has no transport, persistence, or
 * inferred institutional scope. Integrators must inject an approved adapter.
 */
export const unavailableDraftService: DraftService = {
  async list() {
    throw new DraftServiceUnavailableError();
  },
  async detail() {
    throw new DraftServiceUnavailableError();
  },
  async references() {
    throw new DraftServiceUnavailableError();
  },
  async summary() {
    throw new DraftServiceUnavailableError();
  },
  async create() {
    throw new DraftServiceUnavailableError("A criação está bloqueada até que o acesso institucional seja aprovado.");
  },
  async update() {
    throw new DraftServiceUnavailableError("A edição está bloqueada até que o acesso institucional seja aprovado.");
  },
};

const viteDevelopment = typeof import.meta.env !== "undefined" && import.meta.env.DEV === true;

async function getDevelopmentSandbox(): Promise<DraftService> {
  if (!viteDevelopment) {
    throw new DraftServiceUnavailableError("O sandbox sintético só está disponível no ambiente Development.");
  }
  const module = await import("./devSandbox");
  return module.devSandboxDraftService;
}

const developmentSandboxService: DraftService = {
  async list(query) { return (await getDevelopmentSandbox()).list(query); },
  async detail(id) { return (await getDevelopmentSandbox()).detail(id); },
  async references() { return (await getDevelopmentSandbox()).references(); },
  async summary() { return (await getDevelopmentSandbox()).summary(); },
  async create(input) { return (await getDevelopmentSandbox()).create(input); },
  async update(id, expectedVersion, input) {
    return (await getDevelopmentSandbox()).update(id, expectedVersion, input);
  },
};

/** Development-only in-memory sandbox; production always remains fail-closed. */
export const defaultDraftService = viteDevelopment
  ? developmentSandboxService
  : unavailableDraftService;
