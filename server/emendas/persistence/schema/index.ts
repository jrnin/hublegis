// Review-only schema. Deliberately NOT re-exported from shared/schema.ts.
export { municipalities, organizations, memberships, exercises, authors } from "./institutions";
export { amendments, amendmentAuthors, beneficiaries, allocations } from "./amendments";
export { impediments, reassignments, executions } from "./operations";
export { documents, documentReferences, domainEvents, auditEvents, amendmentRevisions } from "./history";
