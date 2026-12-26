import { z } from "zod";
import { parseState } from "../schema";
import type { SlotKey } from "../engine";
import type { AgentRequest } from "./types";

export const MAX_REPLY = 300;
export const MAX_REASON = 200;
export const MAX_BODY = 400_000;

const slotKey = z.string().regex(/^\d{4}-\d{2}-\d{2}\|(AM|PM)$/).transform((key) => key as SlotKey);

const schema = z.object({
  trigger: z.enum(["check_timetable", "scribe_replied", "scribe_dropped_out", "proposal_rejected"]),
  state: z.unknown(),
  inbox: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        scribeId: z.string().min(1).max(40),
        slotKey,
        from: z.enum(["coordinator", "scribe"]),
        text: z.string().min(1).max(MAX_REPLY + 200),
        read: z.boolean(),
        typed: z.boolean().optional(),
      }),
    )
    .max(100),
  rejected: z
    .array(
      z.object({
        moves: z
          .array(z.object({ examId: z.string().max(40), toDate: z.string().max(10), toSlot: z.enum(["AM", "PM"]) }))
          .min(1)
          .max(2),
        reason: z.string().max(MAX_REASON),
      }),
    )
    .max(5),
  messagesSent: z.number().int().min(0).max(20),
});

/** Checks everything the browser sends. Returns null if any part is wrong. */
export function parseRequest(body: string): AgentRequest | null {
  if (body.length > MAX_BODY) return null;
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return null;
  }
  const parsed = schema.safeParse(value);
  const state = parsed.success ? parseState(parsed.data.state) : null;
  return parsed.success && state ? { ...parsed.data, state } : null;
}
