import type { SupportCase, SupportCasesResponse, SupportMessage } from "@melp/contracts/draft";

/*
 * Development preview only (support-dev-preview.tsx); never imported by a
 * production page. Sample subjects, names and messages on `.example`
 * addresses; none is a real case, person, support hour or reply target.
 */

export type SampleId = "sample" | "no_cases" | "cannot_create" | "no_extras";

const HOUR = 3_600_000;
const at = (now: Date, hours: number) => new Date(now.getTime() + hours * HOUR).toISOString();
const uuid = (n: number) => `8b7a6c5d-4e3f-4a21-9c0b-${String(n).padStart(12, "0")}`;

function message(id: string, from: SupportMessage["from"], body: string, sentAt: string): SupportMessage {
  return { id, from, authorName: from === "melp" ? "Sample support agent" : "Sample partner member", body, sentAt };
}

function cases(now: Date): SupportCase[] {
  return [
    {
      id: uuid(1),
      reference: "SAMPLE-104",
      subject: "Sample question about a payout",
      topic: "earnings",
      status: "waiting_on_partner",
      createdAt: at(now, -30),
      updatedAt: at(now, -1),
      messages: [
        message("a1", "partner", "Sample description of the question.\nA second sample line.", at(now, -30)),
        message("a2", "melp", "Sample answer asking for one more detail.", at(now, -1)),
      ],
    },
    {
      id: uuid(2),
      reference: "SAMPLE-103",
      subject: "Sample deal registration issue",
      topic: "deals",
      status: "open",
      createdAt: at(now, -2),
      updatedAt: at(now, -2),
      messages: [message("b1", "partner", "Sample description of a deal issue.", at(now, -2))],
    },
    {
      id: uuid(3),
      reference: "SAMPLE-101",
      subject: "Sample sign-in problem",
      topic: "technical",
      status: "resolved",
      createdAt: at(now, -200),
      updatedAt: at(now, -150),
      messages: [
        message("c1", "partner", "Sample description of a sign-in problem.", at(now, -200)),
        message("c2", "melp", "Sample answer with the fix.", at(now, -150)),
      ],
    },
  ];
}

export function sample(id: SampleId, now: Date): SupportCasesResponse {
  const extras = id !== "no_extras";
  return {
    canCreate: id !== "cannot_create",
    contact: {
      email: "support@example.test",
      hours: extras ? "Sample hours, Monday to Friday" : null,
      firstReplyHours: extras ? 8 : null,
      helpUrl: extras ? "https://help.example.test" : null,
    },
    items: id === "no_cases" || id === "cannot_create" ? [] : cases(now),
    refreshedAt: now.toISOString(),
  };
}
