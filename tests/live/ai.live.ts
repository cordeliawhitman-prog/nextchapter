/**
 * Phase 7 check for the local AI (needs Ollama running with OLLAMA_MODEL).
 * Real quizzes go through Open Library and the AI. Every pick must still be a
 * verified, unique Open Library book from the rules' shortlist, and when the
 * AI can't be reached the matching rules must answer instead. Prints timings,
 * graphics-memory use and every AI note so a person can read them.
 */
import { execSync } from "node:child_process";
import { afterAll, describe, expect, it, vi } from "vitest";
import { WORK_KEY_PATTERN } from "@/lib/openlibrary/parse";
import { getActiveQuestions } from "@/lib/quiz/questions";
import type { Answers } from "@/lib/quiz/engine";
import { generateRecommendations, generateRefinement } from "@/lib/recommend/generate";
import { buildProfile } from "@/lib/recommend/profile";

const PROFILES: { name: string; answers: Answers }[] = [
  { name: "Cozy fantasy, medium, adult", answers: { format: "fiction", fiction_genres: ["fantasy"], mood: ["cozy"], pace: "steady", reading_time: "some", length: "medium", audience: "adult", avoid: ["none"] } },
  { name: "Fast thrillers, skip violence", answers: { format: "fiction", fiction_genres: ["thriller", "mystery"], mood: ["gripped"], pace: "fast", reading_time: "lots", length: "any", audience: "adult", avoid: ["graphic_violence"] } },
  { name: "YA romance, skip explicit content", answers: { format: "fiction", fiction_genres: ["romance"], mood: ["moved"], pace: "steady", reading_time: "some", length: "any", audience: "ya", avoid: ["sexual_content"] } },
  { name: "Nonfiction history and science", answers: { format: "nonfiction", nonfiction_topics: ["history", "science"], mood: ["thoughtful"], pace: "steady", reading_time: "some", length: "medium", audience: "adult", avoid: ["none"] } },
  { name: "Short literary, slow, little time", answers: { format: "fiction", fiction_genres: ["literary", "historical"], mood: ["thoughtful"], pace: "slow", reading_time: "little", length: "short", audience: "adult", avoid: ["none"] } },
  { name: "Science fiction, long, skip war", answers: { format: "fiction", fiction_genres: ["science_fiction"], mood: ["swept_away"], pace: "steady", reading_time: "lots", length: "long", audience: "either", avoid: ["war"] } },
];

const logs: string[] = [];
const info = vi.spyOn(console, "info").mockImplementation((message: string) => void logs.push(String(message)));

function vramMb(): number | null {
  try {
    return Number(execSync("nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits").toString().trim());
  } catch {
    return null;
  }
}

afterAll(() => {
  info.mockRestore();
  const times = logs.map((l) => /in (\d+) ms/.exec(l)?.[1]).filter(Boolean).map(Number);
  const fallbacks = logs.filter((l) => l.includes("using the matching rules"));
  console.log(
    `\nAI answers used: ${times.length}; fell back to rules: ${fallbacks.length}` +
      (times.length ? `; AI time min ${Math.min(...times)} ms, max ${Math.max(...times)} ms` : "") +
      `\n${logs.join("\n")}`,
  );
});

describe("local AI (proof-of-concept)", async () => {
  const questions = await getActiveQuestions();
  const report: string[] = [];

  it("Ollama is running with the configured model", async () => {
    const base = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434";
    const tags = (await (await fetch(`${base}/api/tags`)).json()) as { models: { name: string }[] };
    expect(tags.models.map((m) => m.name)).toContain(process.env.OLLAMA_MODEL);
    // Unload the model first so the memory reading shows what it really uses.
    await fetch(`${base}/api/generate`, { method: "POST", body: JSON.stringify({ model: process.env.OLLAMA_MODEL, keep_alive: 0 }) });
    await new Promise((resolve) => setTimeout(resolve, 2000));
    report.push(`Graphics memory without the model: ${vramMb()} MB`);
  });

  for (const profileCase of PROFILES) {
    it(`${profileCase.name}: AI picks are verified, unique and explained`, async () => {
      const profile = buildProfile(questions, profileCase.answers, []);
      const before = JSON.stringify(profile);
      const picks = await generateRecommendations(profile);

      expect(picks.length).toBeGreaterThanOrEqual(3);
      expect(picks.length).toBeLessThanOrEqual(5);
      expect(new Set(picks.map((p) => p.book.key)).size).toBe(picks.length);
      for (const pick of picks) {
        expect(pick.book.key).toMatch(WORK_KEY_PATTERN);
        expect(pick.explanation.length).toBeGreaterThan(20);
      }
      expect(JSON.stringify(profile)).toBe(before);

      console.log(`\n=== ${profileCase.name} (${picks[0].source}) ===`);
      for (const pick of picks) console.log(`  ${pick.rank}. ${pick.book.title} — ${pick.book.authors[0] ?? "?"}\n     ${pick.explanation}`);
    });
  }

  it("refinement with the AI: More like this and Not for me", async () => {
    const profile = buildProfile(questions, PROFILES[0].answers, []);
    const first = await generateRecommendations(profile);
    const more = await generateRefinement(profile, { action: "more_like_this", target: first[0].book, shown: first, round: 2 });
    expect(more.length).toBeGreaterThanOrEqual(1);
    expect(more.length).toBeLessThanOrEqual(3);
    const shown = [...first, ...more];
    const keys = new Set(first.map((p) => p.book.key));
    for (const pick of more) expect(keys.has(pick.book.key)).toBe(false);
    const replaced = await generateRefinement(profile, {
      action: "not_for_me",
      target: first[1].book,
      shown: shown.map((p) => (p.book.key === first[1].book.key ? { ...p, feedback: "not_for_me" as const } : p)),
      round: 3,
    });
    expect(replaced.length).toBe(1);
    expect(shown.some((p) => p.book.key === replaced[0].book.key)).toBe(false);
    console.log(`\n=== More like "${first[0].book.title}" (${more[0]?.source}) ===`);
    for (const pick of more) console.log(`  ${pick.book.title} — ${pick.book.authors[0]}\n     ${pick.explanation}`);
    console.log(`=== Instead of "${first[1].book.title}" (${replaced[0].source}) ===\n  ${replaced[0].book.title} — ${replaced[0].book.authors[0]}\n     ${replaced[0].explanation}`);
    report.push(`Graphics memory with the model loaded: ${vramMb()} MB`);
    console.log(`\n${report.join("\n")}`);
  });

  it("when the AI can't be reached, the matching rules answer instead", async () => {
    const saved = process.env.OLLAMA_BASE_URL;
    process.env.OLLAMA_BASE_URL = "http://127.0.0.1:11999"; // nothing listens here
    try {
      const started = Date.now();
      const picks = await generateRecommendations(buildProfile(questions, PROFILES[1].answers, []));
      expect(picks.length).toBeGreaterThanOrEqual(3);
      for (const pick of picks) expect(pick.source).toBe("rules");
      console.log(`\nAI unreachable: ${picks.length} rule-based picks in ${Date.now() - started} ms`);
    } finally {
      process.env.OLLAMA_BASE_URL = saved;
    }
  });
});

