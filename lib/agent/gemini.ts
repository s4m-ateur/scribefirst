import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { CallModel } from "./run";

/** Server only: reads the API key. Never import this from a component. */

/** Tried in order. Each model has its own free quota, so a busy one does not stop the demo. */
export function modelList(): string[] {
  const fallbacks = (process.env.GEMINI_FALLBACK_MODELS ?? "gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",");
  return [...new Set([process.env.GEMINI_MODEL || "gemini-3.8-flash", ...fallbacks].map((m) => m.trim()).filter(Boolean))];
}

export function createCallModel(apiKey: string): CallModel {
  const ai = new GoogleGenAI({ apiKey });
  return (model, { contents, systemInstruction, tools, timeoutMs }) =>
    ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: tools }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal: AbortSignal.timeout(timeoutMs),
        // The agent loop does its own single retry.
        httpOptions: { retryOptions: { attempts: 1 } },
      },
    });
}
