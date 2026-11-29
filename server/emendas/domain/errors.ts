export type DomainErrorCode =
  | "VALIDATION"
  | "STRUCTURAL_INTEGRITY"
  | "STATE_TRANSITION"
  | "VERSION"
  | "DUPLICATE_EVENT";

export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message: string,
    public readonly field?: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}
