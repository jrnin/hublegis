export type PublicDomain = "OUVIDORIA" | "ESIC";
export type StagedPublicAttachment = { id: string; token: string; name: string; mimeType: string; byteLength: number };
export type IdentificationMode = "IDENTIFIED" | "ANONYMOUS";
export type PublicType = {
  id: string; domain: PublicDomain; code: string; label: string;
  allowsAnonymous: boolean; requiresIdentity: boolean; registrationAvailable: boolean;
};
export type PublicUnit = { id: string; name: string };
export type PublicSubject = PublicUnit & { categories: PublicUnit[] };
export type PublicConfig = {
  types: PublicType[];
  units: PublicUnit[];
  privacyPolicyUrls: Record<PublicDomain, string | null>;
  attachments: {
    enabled: boolean; enabledDomains: PublicDomain[]; maximumFiles: number;
    maximumFileBytes: number; maximumTotalBytes: number; allowedMimeTypes: string[];
  };
};
export type PublicSubmission = {
  domain: PublicDomain;
  typeId: string; unitId: string; subjectId: string; categoryId: string | null;
  identificationMode: IdentificationMode;
  identity?: { name: string; email: string; emailConfirmation: string; phone?: string };
  privacyAcknowledged: boolean;
  description: string;
  priorityRequested: boolean;
  priorityReason?: string;
  attachments?: StagedPublicAttachment[];
  website?: string;
};
export type PublicSubmissionInput = Omit<PublicSubmission, "priorityRequested" | "priorityReason"> & {
  priorityEligibility: {
    age60Plus: boolean;
    hasDisability: boolean;
    dateOfBirth?: string;
  };
};
export type PublicReceipt = {
  protocol: string; openedAt: string; typeLabel: string;
  unitName: string; legalDueAt: string; currentDueAt: string; statusLabel: string;
};
export type PublicLookup = Omit<PublicReceipt, "legalDueAt"> & {
  domain: PublicDomain;
  responseAttachments?: {
    id: string; name: string; mimeType: string; byteLength: number; respondedAt: string;
  }[];
  deadline: { remainingDays: number; text: string };
  timeline: { date: string; description: string }[];
};