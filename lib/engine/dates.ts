import type { Slot, SlotKey } from "./types";

const DAY_MS = 86_400_000;

export const SLOTS: readonly Slot[] = ["AM", "PM"];

export function slotKey(date: string, slot: Slot): SlotKey {
  return `${date}|${slot}`;
}

/** Days since 1970-01-01. Uses UTC, so the device's time zone has no effect. */
export function dayNumber(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / DAY_MS;
}

export function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const day = dayNumber(date);
  return Number.isInteger(day) && fromDayNumber(day) === date;
}

export function fromDayNumber(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

export function isSunday(date: string): boolean {
  return new Date(dayNumber(date) * DAY_MS).getUTCDay() === 0;
}

export function daysBetween(a: string, b: string): number {
  return Math.abs(dayNumber(a) - dayNumber(b));
}

export function datesInRange(start: string, end: string): string[] {
  const dates: string[] = [];
  for (let day = dayNumber(start); day <= dayNumber(end); day++) dates.push(fromDayNumber(day));
  return dates;
}

/** Second Saturdays are holidays. The 2nd Saturday of a month is always on day 8 to 14. */
export function isSecondSaturday(date: string): boolean {
  const day = Number(date.slice(8));
  return new Date(dayNumber(date) * DAY_MS).getUTCDay() === 6 && day >= 8 && day <= 14;
}
