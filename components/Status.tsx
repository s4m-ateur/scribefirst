import type { SittingLabel } from "@/lib/engine";

const STYLES: Record<SittingLabel, string> = {
  Covered: "bg-covered-tint text-covered",
  "Waiting for reply": "bg-waiting-tint text-waiting",
  "No scribe": "bg-noscribe-tint text-noscribe",
};

/** Each status has its own shape, so that it does not depend on colour. */
function StatusIcon({ label }: { label: SittingLabel }) {
  return (
    <svg viewBox="0 0 16 16" className="mt-1 size-4 shrink-0" aria-hidden="true" fill="none">
      {label === "Covered" && (
        <>
          <circle cx="8" cy="8" r="7.5" fill="currentColor" />
          <path d="m4.5 8.3 2.4 2.4 4.6-5" stroke="#fff" strokeWidth="1.8" />
        </>
      )}
      {label === "Waiting for reply" && (
        <>
          <rect x="1.25" y="1.25" width="13.5" height="13.5" stroke="currentColor" strokeWidth="1.6" />
          <path d="M8 4.2V8.4h3.2" stroke="currentColor" strokeWidth="1.6" />
        </>
      )}
      {label === "No scribe" && (
        <>
          <path d="M8 .8 15.6 15H.4L8 .8Z" fill="currentColor" />
          <path d="M8 5.6v4.6M8 11.6v1.6" stroke="#fff" strokeWidth="1.7" />
        </>
      )}
    </svg>
  );
}

export function Status({ label, count }: { label: SittingLabel; count?: number }) {
  return (
    <span className={`inline-flex items-start gap-1 rounded-sm px-1 leading-6 tabular-nums ${STYLES[label]}`}>
      <StatusIcon label={label} />
      <span>
        {count !== undefined && <strong>{count} </strong>}
        {label}
      </span>
    </span>
  );
}
