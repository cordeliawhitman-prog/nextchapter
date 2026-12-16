import "server-only";
import { getAiConfig } from "@/lib/ai/config";

export type AiFailure = "off" | "unavailable" | "timeout" | "bad_response";

export class AiError extends Error {
  constructor(
    readonly kind: AiFailure,
    message: string,
  ) {
    super(message);
    this.name = "AiError";
  }
}

export type ChatResult = {
  content: string;
  /** Milliseconds, as reported by Ollama. */
  loadMs: number;
  totalMs: number;
  tokensPerSecond: number | null;
};

/** Keep the model in graphics memory between quizzes (it frees itself afterwards). */
const KEEP_ALIVE = "30m";
export const AI_TIMEOUT_MS = 20_000;

type ChatResponse = {
  message?: { content?: string };
  load_duration?: number;
  total_duration?: number;
  eval_count?: number;
  eval_duration?: number;
};

/** One request to the local model, with a JSON schema for the answer. */
export async function chatJson(system: string, user: string, schema: object, timeoutMs = AI_TIMEOUT_MS): Promise<ChatResult> {
  const config = getAiConfig();
  if (!config.enabled) throw new AiError("off", "The local AI is switched off.");

  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        format: schema,
        stream: false,
        keep_alive: KEEP_ALIVE,
        options: { temperature: 0.3, num_ctx: 4096 },
      }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch (error) {
    const name = (error as Error).name;
    if (name === "TimeoutError" || name === "AbortError") throw new AiError("timeout", "The local AI took too long.");
    throw new AiError("unavailable", "The local AI isn't running.");
  }
  if (!response.ok) throw new AiError("unavailable", `The local AI answered with status ${response.status}.`);

  const data = (await response.json().catch(() => null)) as ChatResponse | null;
  const content = data?.message?.content;
  if (typeof content !== "string") throw new AiError("bad_response", "The local AI sent an empty answer.");
  const ns = 1e6;
  return {
    content,
    loadMs: Math.round((data?.load_duration ?? 0) / ns),
    totalMs: Math.round((data?.total_duration ?? 0) / ns),
    tokensPerSecond:
      data?.eval_count && data.eval_duration ? Math.round((data.eval_count / data.eval_duration) * 1e9) : null,
  };
}

export type AiStatus = { enabled: boolean; running: boolean; model: string };

/** Is the AI switched on, and is Ollama running with the model downloaded? */
export async function getAiStatus(): Promise<AiStatus> {
  const config = getAiConfig();
  if (!config.enabled) return { enabled: false, running: false, model: config.model };
  try {
    const response = await fetch(`${config.baseUrl}/api/tags`, { signal: AbortSignal.timeout(2000), cache: "no-store" });
    const data = (await response.json()) as { models?: { name?: string }[] };
    const running = response.ok && (data.models ?? []).some((m) => m.name === config.model);
    return { enabled: true, running, model: config.model };
  } catch {
    return { enabled: true, running: false, model: config.model };
  }
}

/** Loads the model into memory ahead of time so the first results come faster. */
export async function warmUp(): Promise<void> {
  const config = getAiConfig();
  if (!config.enabled) return;
  await fetch(`${config.baseUrl}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: config.model, keep_alive: KEEP_ALIVE }),
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  }).catch(() => undefined);
}
