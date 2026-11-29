import type { SessionAgendaSection } from "./sessionAgendas";
import type { SessionPanelFile, SessionPanelItem, SessionPanelRuntime, SessionPanelVoteChoice } from "./councilorPanel";

export type CouncilorDashboardCalendarSession = {
  id: number;
  eventNumber: number;
  category: string;
  eventDate: string;
  eventTime: string;
  status: string;
  location: string;
  agendaStatus: string | null;
  itemCount: number;
  ready: boolean;
};

export type CouncilorDashboardPanelSession = {
  event: {
    id: number;
    eventNumber: number;
    eventDate: string;
    eventTime: string;
    category: string;
    status: string;
    description: string;
    location: string;
    legislatureId: number;
    isActionable: boolean;
  };
  agenda: {
    id: number;
    status: string;
    revision: number;
    sections: Array<Omit<SessionAgendaSection, "items"> & { items: SessionPanelItem[] }>;
    publishedDocument: SessionPanelFile | null;
  };
  runtime: SessionPanelRuntime;
  attendance: { status: string; registeredAt: string | null } | null;
  activeRound: {
    id: string;
    sequence: number;
    itemId: string;
    eligible: boolean;
    ownVote: { id: string; choice: SessionPanelVoteChoice; receivedAt: string; voteRevision?: number; source?: "electronic" | "manual" } | null;
  } | null;
  ownSpeakerRequest: { id: string; name?: string; itemId: string | null; status: string; requestedAt?: string } | null;
};

export type CouncilorDashboardAttendance = {
  eventId: number;
  eventNumber: number;
  category: string;
  eventDate: string;
  status: string;
};

export type CouncilorDashboardVote = {
  id: string;
  eventId: number;
  eventNumber: number;
  category: string;
  eventDate: string;
  itemKey: string;
  itemTitle: string;
  activityTitle: string | null;
  documentTitles: string[];
  choice: string;
  recordedAt: string;
  roundSequence: number | null;
};

export type CouncilorDashboardMetrics = {
  exerciseYear: number;
  activitiesAuthored: number;
  associatedDocuments: number;
  sessionsWithAttendance: number;
  presentSessions: number;
  absentSessions: number;
  justifiedSessions: number;
  attendanceRate: number | null;
  votedMatters: number;
};

export type CouncilorDashboardResponse = {
  exerciseYears: number[];
  metrics: CouncilorDashboardMetrics;
  calendar: CouncilorDashboardCalendarSession[];
  sessions: CouncilorDashboardPanelSession[];
  attendanceHistory: CouncilorDashboardAttendance[];
  recentVotes: CouncilorDashboardVote[];
  serverTime: string;
};
