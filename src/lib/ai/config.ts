import "server-only";

export type AiConfig = { enabled: boolean; baseUrl: string; model: string };

/** Only an Ollama running on this computer is ever used (the project is local-only). */
const LOCAL_URL = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d{2,5}$/;

/**
 * AI settings from .env.local. The AI is off unless AI_ENABLED=true, a model
 * is named and the address points at this computer. When it's off, the
 * matching rules pick every book.
 */
export function getAiConfig(): AiConfig {
  const baseUrl = (process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434").trim().replace(/\/+$/, "");
  const model = (process.env.OLLAMA_MODEL ?? "").trim();
  const switchedOn = (process.env.AI_ENABLED ?? "").trim().toLowerCase() === "true";
  const usable = LOCAL_URL.test(baseUrl) && model.length > 0 && model !== "your-chosen-model";
  return { enabled: switchedOn && usable, baseUrl, model };
}
