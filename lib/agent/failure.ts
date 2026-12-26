/** What went wrong with a model call, without any text that could hold request details. */
export interface Failure {
  kind: "rate_limit" | "overload" | "timeout" | "connection" | "key" | "bad_request" | "empty_reply" | "other";
  status: number | null;
  error: string;
  /** For a rate limit: which quota, such as "PerMinute", and how long Google asks us to wait. */
  quota?: string;
  retryAfterMs?: number;
}

export class EmptyReply extends Error {
  name = "EmptyReply";
}

export function describeFailure(error: unknown): Failure {
  const { name, status, message } = (typeof error === "object" && error !== null ? error : {}) as Partial<Error> & { status?: unknown };
  const code = typeof status === "number" ? status : null;
  const base = { status: code, error: /^\w{1,40}$/.test(name ?? "") ? name! : "unknown" };
  if (code === 429) {
    const quota = /"quotaId":\s*"[A-Za-z]*?(PerMinute|PerDay)/.exec(message ?? "")?.[1];
    const seconds = /"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(message ?? "")?.[1];
    return { kind: "rate_limit", ...base, ...(quota && { quota }), ...(seconds && { retryAfterMs: Number(seconds) * 1000 }) };
  }
  if (code === 401 || code === 403) return { kind: "key", ...base };
  if (code !== null && code >= 500) return { kind: "overload", ...base };
  if (code !== null) return { kind: "bad_request", ...base };
  if (name === "EmptyReply") return { kind: "empty_reply", ...base };
  if (name === "AbortError" || name === "TimeoutError") return { kind: "timeout", ...base };
  if (name === "TypeError") return { kind: "connection", ...base }; // How fetch reports a network failure.
  return { kind: "other", ...base };
}

/** Plain words for the screen. */
export const FAILURE_TEXT: Record<Failure["kind"], string> = {
  rate_limit: "The AI stopped: its free limit for now is used up.",
  overload: "The AI stopped: Google's servers are overloaded.",
  timeout: "The AI stopped: it took too long to answer.",
  connection: "The AI stopped: the connection to it failed.",
  key: "The AI stopped: its key was refused.",
  bad_request: "The AI stopped: it could not use our request.",
  empty_reply: "The AI stopped: it sent empty answers.",
  other: "The AI stopped because of an unexpected problem.",
};
