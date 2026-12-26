import type { Avoid } from "./avoid";
import type { Availability, Counts, Move, SlotKey, TimetableState } from "../engine";

export type Trigger = "check_timetable" | "scribe_replied" | "scribe_dropped_out" | "proposal_rejected";

export type ToolName =
  | "check_shortages"
  | "rank_questions"
  | "message_scribe"
  | "read_replies"
  | "record_availability"
  | "test_change"
  | "find_smallest_fix"
  | "propose_plan";

/** One message in the simulated inbox. */
export interface InboxMessage {
  id: string;
  scribeId: string;
  /** The session the conversation is about. */
  slotKey: SlotKey;
  from: "coordinator" | "scribe";
  text: string;
  /** Replies only: true once the agent has read it. */
  read: boolean;
  /** Written by the visitor. The simulated scribe then stays silent in this conversation. */
  typed?: boolean;
}

export interface AgentRequest {
  trigger: Trigger;
  state: TimetableState;
  inbox: InboxMessage[];
  /** Plans the coordinator turned down, newest last. */
  rejected: { moves: Move[]; reason: string }[];
  /** Messages already sent in this run. Above zero when a run continues after a lost connection. */
  messagesSent: number;
}

export type AgentEvent =
  | { type: "start"; model: string }
  | { type: "thinking_summary"; text: string }
  | { type: "tool_call"; id: string; tool: ToolName; args: unknown }
  | { type: "tool_result"; id: string; tool: ToolName; ok: boolean; summary: string; data: unknown }
  | { type: "message_sent"; message: InboxMessage }
  | { type: "reply_received"; message: InboxMessage }
  | { type: "state_patch"; scribeId: string; slotKey: SlotKey; availability: Availability }
  | { type: "proposal"; moves: Move[]; before: Counts; after: Counts; by: "ai" | "rules"; avoid?: Avoid }
  /** The AI stopped, and the rule-based planner finishes the run. */
  | { type: "takeover"; text: string }
  | { type: "reconnecting" }
  | { type: "needs_human"; text: string }
  | { type: "error"; code: "ai_unavailable" | "too_many_runs" | "bad_request"; text: string }
  | { type: "done" };

export type Emit = (event: AgentEvent) => void;
