import { describe, expect, it } from "vitest";

import { createTicketSchema, updateTicketSchema } from "@/lib/validation/ticket-schemas";

describe("createTicketSchema", () => {
  it("rejects malformed intake payloads at the API boundary", () => {
    // Why this test exists:
    // A weak validation boundary lets half-formed tickets into the workflow,
    // which creates downstream audit, SLA, and reporting noise that is hard to unwind.
    const result = createTicketSchema.safeParse({
      subject: "Bad",
      description: "Too short",
      requesterId: "",
      queueId: "",
      priority: "LOW",
      type: "QUESTION",
      source: "EMAIL",
      tagIds: [],
    });

    expect(result.success).toBe(false);
  });

  it("rejects duplicate tag ids before relation creation", () => {
    const result = createTicketSchema.safeParse({
      subject: "A valid ticket subject",
      description: "A sufficiently descriptive ticket body for intake.",
      requesterId: "requester-1",
      queueId: "queue-1",
      priority: "LOW",
      type: "QUESTION",
      source: "EMAIL",
      tagIds: ["tag-1", "tag-1"],
    });
    expect(result.success).toBe(false);
  });

  it("rejects duplicate tag ids in metadata updates", () => {
    const result = updateTicketSchema.safeParse({ tagIds: ["tag-1", "tag-1"] });
    expect(result.success).toBe(false);
  });
});
