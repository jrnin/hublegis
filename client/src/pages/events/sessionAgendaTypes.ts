import type {
  SessionAgendaPermissions,
  SessionAgendaRole,
  SessionAgendaSection,
  SessionAgendaStatus,
} from "@shared/sessionAgendas";

export type AgendaEventOption = {
  id: number;
  eventNumber: number;
  eventDate: string;
  eventTime: string;
  category: string;
  status: string;
  description: string;
  location: string;
};

export type AgendaActivityOption = {
  id: number;
  activityNumber: number;
  activityType: string;
  exercise: string;
  date: string;
  situation: string;
  description: string;
  fileName: string | null;
  hasFile: boolean;
  authors: string[];
};

export type AgendaDocumentOption = {
  id: number;
  documentNumber: number;
  documentType: string;
  category: string | null;
  documentDate: string;
  authorType: string;
  description: string;
  status: string;
  eventId: number | null;
  parentDocumentId: number | null;
  fileName: string | null;
  hasFile: boolean;
};

export type AgendaOptions = {
  events: AgendaEventOption[];
  activities: AgendaActivityOption[];
  documents: AgendaDocumentOption[];
  permissions: SessionAgendaPermissions;
  currentUserRole: SessionAgendaRole;
  canManagePermissions: boolean;
};

export type SessionAgendaRecord = {
  agenda: {
    id: number;
    eventId: number;
    status: SessionAgendaStatus;
    revision: number;
    sections: SessionAgendaSection[];
    publishedDocumentId: number | null;
    createdBy: string;
    updatedBy: string;
    createdAt: string;
    updatedAt: string;
  };
  event: AgendaEventOption;
  publishedDocument: AgendaDocumentOption | null;
};

export type SessionAgendaHistoryEntry = {
  id: number;
  agendaId: number;
  action: string;
  fromStatus: SessionAgendaStatus | null;
  toStatus: SessionAgendaStatus;
  justification: string | null;
  snapshot: Record<string, unknown>;
  actorId: string;
  actorName: string;
  createdAt: string;
};
