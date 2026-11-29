import { z } from "zod";

export const sessionReportSnapshotSchema = z.object({
  event: z.object({
    id: z.number().int().positive(),
    eventNumber: z.number().int(),
    eventDate: z.string(),
    eventTime: z.string(),
    category: z.string(),
    status: z.string(),
    description: z.string(),
    location: z.string(),
  }),
  agenda: z.object({
    status: z.string(),
    revision: z.number().int().nonnegative(),
    sections: z.array(z.object({
      id: z.string(),
      title: z.string(),
      items: z.array(z.object({
        id: z.string(),
        title: z.string(),
        appreciationType: z.string(),
        kind: z.string(),
        executed: z.boolean(),
      })),
    })),
  }),
  attendance: z.array(z.object({
    name: z.string(),
    status: z.string(),
    registeredAt: z.string().nullable(),
  })),
  votingRounds: z.array(z.object({
    sequence: z.number().int().positive(),
    itemId: z.string(),
    itemTitle: z.string(),
    closedAt: z.string().nullable(),
    votes: z.array(z.object({
      name: z.string(),
      choice: z.enum(["A_FAVOR", "CONTRA", "ABSTENCAO"]),
      receivedAt: z.string().nullable(),
    })),
  })),
}).strict();

export type SessionReportSnapshot = z.infer<typeof sessionReportSnapshotSchema>;

export type SessionReportVersion = {
  id: number;
  eventId: number;
  version: number;
  fileName: string;
  generatedAt: string;
  generatedBy: string;
  downloadUrl: string;
};

export type SessionReportSession = {
  snapshot: SessionReportSnapshot;
  versions: SessionReportVersion[];
};
