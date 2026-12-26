import { z } from "zod";
import { validateState, type TimetableState } from "./engine";

const id = z.string().min(1).max(40);
const text = z.string().min(1).max(200);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const slot = z.enum(["AM", "PM"]);
const named = z.object({ id, name: text });

const availability = z.object({
  status: z.enum(["free", "busy", "unknown"]),
  source: z.enum(["calendar", "reply", "none"]),
  quote: z.string().max(500).optional(),
});

const stateSchema = z.object({
  collegeName: text,
  programmes: z.array(named).max(20),
  schools: z.array(named).max(20),
  exams: z
    .array(
      z.object({
        id,
        subject: text,
        programmeId: id,
        date,
        slot,
        durationMin: z.number().int().positive().max(240),
        locked: z.boolean(),
        lockReason: text.optional(),
      }),
    )
    .max(40),
  candidates: z
    .array(
      z.object({
        id,
        name: text,
        programmeId: id,
        examIds: z.array(id).max(40),
        academicYear: z.number().int().min(1).max(25),
        language: text,
        city: text,
      }),
    )
    .max(200),
  scribes: z
    .array(
      z.object({
        id,
        name: text,
        academicYear: z.number().int().min(1).max(25),
        languages: z.array(text).max(10),
        city: text,
        schoolId: id.optional(),
        availability: z.record(
          z.templateLiteral([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), "|", slot]),
          availability,
        ),
      }),
    )
    .max(200),
  schoolEvents: z.array(z.object({ schoolId: id, date, slot, title: text })).max(500),
  rulePacks: z
    .array(
      z.object({
        id,
        label: text,
        minYearsBelow: z.number().int().min(0).max(20),
        maxYearsBelow: z.number().int().min(0).max(20).nullable(),
      }),
    )
    .max(10),
  settings: z.object({
    windowStart: date,
    windowEnd: date,
    holidays: z.array(date).max(60),
    maxExamsPerSlot: z.number().int().min(1).max(20),
    minGapDays: z.number().int().min(0).max(30),
    maxMoves: z.number().int().min(0).max(2),
    messageBudget: z.number().int().min(0).max(20),
    rulePackId: id,
  }),
});

/** Returns the state if it is complete and the engine can use it, otherwise null. */
export function parseState(value: unknown): TimetableState | null {
  const result = stateSchema.safeParse(value);
  if (!result.success) return null;
  return validateState(result.data).length === 0 ? result.data : null;
}
