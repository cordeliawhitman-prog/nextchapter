import { getAiStatus, warmUp } from "@/lib/ai/ollama";

/**
 * GET /api/health/ai: is the local AI switched on, and is Ollama running with
 * the model downloaded? Never fails: the app works without the AI.
 */
export async function GET() {
  return Response.json(await getAiStatus());
}

/**
 * POST /api/health/ai: loads the model into memory while the reader takes
 * the quiz, so the first results don't wait for it. Does nothing when the AI
 * is off or not running.
 */
export async function POST() {
  const status = await getAiStatus();
  if (status.running) void warmUp();
  return Response.json(status);
}
