import type { Counts, Slot } from "./engine";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Written by hand so that the server and every browser give the same text.
export function formatDate(date: string): string {
  const [, month, day] = date.split("-").map(Number);
  return `${DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]} ${day} ${MONTHS[month - 1]}`;
}

export const SLOT_NAMES: Record<Slot, string> = { AM: "Morning", PM: "Afternoon" };
export const SLOT_TIMES: Record<Slot, string> = { AM: "9 am to 1 pm", PM: "2 pm to 6 pm" };

export const formatWhen = (date: string, slot: Slot): string =>
  `${formatDate(date)}, ${SLOT_NAMES[slot].toLowerCase()}`;

export const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 ? plural(hours, "hour", "hours") : "", rest > 0 ? `${rest} min` : ""].filter(Boolean).join(" ");
}

export function statusSentence(counts: Counts): string {
  if (counts.total === 0) return "There are no exam sittings yet.";
  if (counts.noScribe > 0) {
    return `${counts.noScribe} of ${counts.total} exam sittings ${counts.noScribe === 1 ? "has" : "have"} no scribe`;
  }
  if (counts.waiting > 0) {
    return `${counts.waiting} of ${counts.total} exam sittings still ${counts.waiting === 1 ? "waits" : "wait"} for a scribe to reply`;
  }
  return `All ${counts.total} exam sittings have a scribe`;
}
