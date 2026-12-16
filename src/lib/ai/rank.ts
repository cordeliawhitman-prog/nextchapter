import "server-only";
import { getAiConfig } from "@/lib/ai/config";
import { AiError, chatJson } from "@/lib/ai/ollama";
import { buildUserPrompt, matchedTerms, responseSchema, SYSTEM_PROMPT, type AiCandidate, type AiTask } from "@/lib/ai/prompt";
import { parseAiPicks } from "@/lib/ai/validate";
import type { Scored } from "@/lib/recommend/engine";
import type { Profile } from "@/lib/recommend/profile";

export type ShortlistItem = { scored: Scored; description: string | null };

export type AiChoice =
  | { used: true; picks: { item: ShortlistItem; note: string | null }[]; ms: number }
  | { used: false; reason: string };

/**
 * Asks the local AI to choose and explain books from a shortlist the
 * matching rules already verified and filtered. Returns { used: false } when
 * the AI is off, not running, too slow or gives an unusable answer; the
 * caller then keeps the rule-based picks. Tries a second time only when the
 * answer itself was unusable.
 */
export async function aiChoose(profile: Profile, shortlist: ShortlistItem[], task: AiTask): Promise<AiChoice> {
  if (!getAiConfig().enabled) return { used: false, reason: "off" };
  if (shortlist.length < task.min) return { used: false, reason: "shortlist too short" };

  const candidates: AiCandidate[] = shortlist.map((item, index) => ({
    id: `B${index + 1}`,
    book: item.scored.candidate.book,
    description: item.description,
    matched: matchedTerms(item.scored.reasons),
  }));
  const user = buildUserPrompt(profile, candidates, task);
  const schema = responseSchema(candidates, task);

  let reason = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const started = Date.now();
    try {
      const result = await chatJson(SYSTEM_PROMPT, user, schema);
      const parsed = parseAiPicks(result.content, candidates, task);
      if (parsed.ok) {
        const ms = Date.now() - started;
        console.info(`[ai] ${task.kind}: ${parsed.picks.length} picks in ${ms} ms (attempt ${attempt})`);
        return {
          used: true,
          ms,
          picks: parsed.picks.map((pick) => ({
            item: shortlist[candidates.indexOf(pick.candidate)],
            note: pick.why,
          })),
        };
      }
      reason = parsed.reason;
    } catch (error) {
      reason = error instanceof AiError ? error.kind : "error";
      // Off, not running or too slow: a second try would only make the reader wait.
      break;
    }
  }
  console.info(`[ai] ${task.kind}: using the matching rules instead (${reason})`);
  return { used: false, reason };
}
