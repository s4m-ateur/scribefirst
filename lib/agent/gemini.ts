import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { CallModel } from "./run";

/** Server only: reads the API key. Never import this from a component. */

/**
 * Tried in order. Each model has its own free quota of 15 requests a minute.
 * The larger Flash models are left out: when tested they took over 16 seconds or never answered.
 */
export function modelList(): string[] {
  const names = process.env.GEMINI_MODELS || "gemini-3.5-flash-lite,gemini-3.1-flash-lite";
  return [...new Set(names.split(",").map((m) => m.trim()).filter(Boolean))];
}

export function createCallModel(apiKey: string): CallModel {
  const ai = new GoogleGenAI({ apiKey });
  return (model, { contents, systemInstruction, tools, signal }) =>
    ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: tools }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal: signal,
        // The agent loop does its own retries.
        httpOptions: { retryOptions: { attempts: 1 } },
      },
    });
}
