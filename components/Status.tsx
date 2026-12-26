import type { SittingLabel } from "@/lib/engine";

const STYLES: Record<SittingLabel, string> = {
  "No scribe": "bg-noscribe-tint px-1 font-bold text-noscribe",
  "Waiting for reply": "bg-waiting-tint px-1 text-waiting",
  Covered: "text-covered", // No tint, so that the exams in trouble stand out.
};

/** Used after a count, where space is tight. */
const SHORT: Record<SittingLabel, string> = {
  "No scribe": "no scribe",
  "Waiting for reply": "waiting",
  Covered: "covered",
};

/** Each status has a word and its own shape, so that it does not depend on colour. */
export function Status({ label, count }: { label: SittingLabel; count?: number }) {
  return (
    <span className={`inline-flex items-start gap-1 rounded-sm leading-6 tabular-nums ${STYLES[label]}`}>
      <svg viewBox="0 0 16 16" className="mt-1 size-4 shrink-0" aria-hidden="true" fill="none">
        {label === "Covered" && <path d="m2.5 8.5 3.6 3.6 7.4-8" stroke="currentColor" strokeWidth="2.2" />}
        {label === "Waiting for reply" && (
          <>
            <rect x="1.25" y="1.25" width="13.5" height="13.5" stroke="currentColor" strokeWidth="1.6" />
            <path d="M8 4.2v4.2h3.2" stroke="currentColor" strokeWidth="1.6" />
          </>
        )}
        {label === "No scribe" && (
          <>
            <path d="M8 .8 15.6 15H.4L8 .8Z" fill="currentColor" />
            <path d="M8 5.6v4.6M8 11.6v1.6" stroke="#fff" strokeWidth="1.7" />
          </>
        )}
      </svg>
      <span>
        {count === undefined ? label : `${count} ${SHORT[label]}`}
      </span>
    </span>
  );
}
