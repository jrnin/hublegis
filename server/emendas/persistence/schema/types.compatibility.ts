// Compile-time checks only. No services, mapper execution or database connection.
import type {
  Municipality, Organization, InstitutionalMembership, Amendment,
  ParliamentaryAuthor, Beneficiary, Money, IntegrationEvent, AuditEvent,
  DocumentMetadata, TechnicalImpediment, Reassignment, BudgetExecution,
} from "../../domain/types";
import type {
  municipalities, organizations, memberships, amendments, authors, beneficiaries,
  allocations, domainEvents, auditEvents, documents, impediments, reassignments, executions,
} from "./index";

type Expect<T extends true> = T;
type Fits<Source, Target> = Source extends Target ? true : false;
type Nullables = "externalCode" | "externalReference";
export type MunicipalityCompatibility = Expect<Fits<Omit<typeof municipalities.$inferSelect, Nullables>, Municipality>>;
export type OrganizationCompatibility = Expect<Fits<Omit<typeof organizations.$inferSelect, Nullables>, Organization>>;
export type MembershipCompatibility = Expect<Fits<typeof memberships.$inferSelect, InstitutionalMembership>>;
export type AmendmentCompatibility = Expect<Fits<typeof amendments.$inferSelect & { authorIds: string[] }, Amendment>>;
export type AuthorCompatibility = Expect<Fits<typeof authors.$inferSelect, ParliamentaryAuthor>>;
export type BeneficiaryCompatibility = Expect<Fits<Omit<typeof beneficiaries.$inferSelect, Nullables>, Beneficiary>>;
export type MoneyCompatibility = Expect<Fits<Pick<typeof allocations.$inferSelect, keyof Money>, Money>>;
export type EventCompatibility = Expect<Fits<typeof domainEvents.$inferSelect, IntegrationEvent>>;
export type AuditCompatibility = Expect<Fits<typeof auditEvents.$inferSelect, AuditEvent>>;
export type DocumentCompatibility = Expect<Fits<typeof documents.$inferSelect & Pick<DocumentMetadata, "ownerType" | "ownerId">, DocumentMetadata>>;
export type ImpedimentCompatibility = Expect<Fits<typeof impediments.$inferSelect, TechnicalImpediment>>;
export type ReassignmentCompatibility = Expect<Fits<typeof reassignments.$inferSelect & { amount: Money }, Reassignment>>;
export type ExecutionCompatibility = Expect<Fits<Omit<typeof executions.$inferSelect, "externalReference"> & { amount: Money }, BudgetExecution>>;
