/**
 * NextChapter database check (Phase 2).
 *
 * Run with:  npm run verify:db
 *
 * Talks to your real Supabase project and checks that:
 *   - the quiz questions are seeded and publicly readable,
 *   - anonymous sign-in works,
 *   - row-level security keeps two anonymous visitors' data apart,
 *   - only the server (secret key) can write to the books cache.
 *
 * It creates two temporary anonymous users and one clearly labeled test book,
 * then deletes all of them at the end, even if a check fails.
 * Self-contained on purpose: Node runs this TypeScript file directly (.mts = ES module).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

try {
  process.loadEnvFile(".env.local");
} catch {
  console.error("Could not read .env.local. Copy .env.example to .env.local and fill it in.");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!url || !publishableKey || !secretKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or SUPABASE_SECRET_KEY in .env.local.",
  );
  process.exit(1);
}

const TEST_BOOK_KEY = "/works/OL999999999W";
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const newClient = (key: string) => createClient(url, key, options);

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? `  (${detail})` : ""}`);
  }
}

async function signInAnon(client: SupabaseClient, label: string): Promise<string> {
  const { data, error } = await client.auth.signInAnonymously();
  if (error || !data.user) {
    throw new Error(
      `Anonymous sign-in failed for ${label}: ${error?.message}. ` +
        "Enable it in Supabase under Authentication > Sign In / Providers > Allow anonymous sign-ins.",
    );
  }
  return data.user.id;
}

const admin = newClient(secretKey);
const createdUsers: string[] = [];

async function main() {
  // --- Public data -----------------------------------------------------------
  console.log("\nPublic data (no sign-in)");
  const visitor = newClient(publishableKey!);

  const questions = await visitor.from("questions").select("id, type, options");
  const ids = (questions.data ?? []).map((q) => q.id);
  check(
    "Quiz questions are seeded and readable",
    !questions.error && ids.length >= 11 && ids.includes("format") && ids.includes("favorites"),
    questions.error?.message ?? `found ${ids.length} questions`,
  );

  const peek = await visitor.from("quiz_sessions").select("id");
  check(
    "Signed-out visitors cannot read quiz sessions",
    Boolean(peek.error) || (peek.data ?? []).length === 0,
  );

  const sneak = await visitor.from("quiz_sessions").insert({ answers: {} });
  check("Signed-out visitors cannot create quiz sessions", Boolean(sneak.error));

  // --- Two anonymous visitors -----------------------------------------------
  console.log("\nAnonymous sessions");
  const alice = newClient(publishableKey!);
  const bob = newClient(publishableKey!);
  const aliceId = await signInAnon(alice, "visitor A");
  createdUsers.push(aliceId);
  const bobId = await signInAnon(bob, "visitor B");
  createdUsers.push(bobId);
  check("Anonymous sign-in creates two different users", aliceId !== bobId);

  // Create (CRUD): A starts a quiz session.
  const created = await alice
    .from("quiz_sessions")
    .insert({ answers: { format: "fiction" } })
    .select("id, user_id")
    .single();
  check("Visitor A can create a quiz session", !created.error && created.data?.user_id === aliceId,
    created.error?.message);
  const sessionId = created.data?.id as string;

  // Read (CRUD)
  const own = await alice.from("quiz_sessions").select("id").eq("id", sessionId);
  check("Visitor A can read their own session", own.data?.length === 1, own.error?.message);

  // Update (CRUD)
  const updated = await alice
    .from("quiz_sessions")
    .update({ answers: { format: "nonfiction" } })
    .eq("id", sessionId)
    .select("answers");
  check(
    "Visitor A can update their own answers",
    (updated.data?.[0]?.answers as { format?: string } | undefined)?.format === "nonfiction",
    updated.error?.message,
  );

  console.log("\nIsolation between visitors");
  const bobRead = await bob.from("quiz_sessions").select("id").eq("id", sessionId);
  check("Visitor B cannot read A's session", (bobRead.data ?? []).length === 0);

  const bobUpdate = await bob
    .from("quiz_sessions")
    .update({ status: "completed" })
    .eq("id", sessionId)
    .select("id");
  check("Visitor B cannot change A's session", (bobUpdate.data ?? []).length === 0);

  const bobDelete = await bob.from("quiz_sessions").delete().eq("id", sessionId).select("id");
  const stillThere = await alice.from("quiz_sessions").select("status").eq("id", sessionId);
  check(
    "Visitor B cannot delete A's session",
    (bobDelete.data ?? []).length === 0 && stillThere.data?.[0]?.status === "in_progress",
  );

  const forged = await bob.from("quiz_sessions").insert({ user_id: aliceId, answers: {} });
  check("Visitor B cannot create a session owned by A", Boolean(forged.error));

  // --- Books cache ------------------------------------------------------------
  console.log("\nBooks cache");
  const aliceBook = await alice
    .from("books")
    .insert({ key: TEST_BOOK_KEY, title: "Should not be allowed" });
  check("Visitors cannot write to the books cache", Boolean(aliceBook.error));

  const serverBook = await admin.from("books").upsert({
    key: TEST_BOOK_KEY,
    title: "NextChapter security test record (temporary)",
  });
  check("The server's secret key can write to the books cache", !serverBook.error,
    serverBook.error?.message);

  // --- Saved picks ------------------------------------------------------------
  console.log("\nSaved picks");
  const save = await alice
    .from("saved_picks")
    .insert({ book_key: TEST_BOOK_KEY, session_id: sessionId })
    .select("id")
    .single();
  check("Visitor A can save a book", !save.error, save.error?.message);

  const bobPicks = await bob.from("saved_picks").select("id").eq("id", save.data?.id ?? "");
  check("Visitor B cannot see A's saved books", (bobPicks.data ?? []).length === 0);

  const bobUnsave = await bob.from("saved_picks").delete().eq("id", save.data?.id ?? "").select("id");
  check("Visitor B cannot remove A's saved books", (bobUnsave.data ?? []).length === 0);

  const bobLink = await bob
    .from("saved_picks")
    .insert({ book_key: TEST_BOOK_KEY, session_id: sessionId });
  check("Visitor B cannot attach a save to A's session", Boolean(bobLink.error));

  // Delete (CRUD)
  const unsave = await alice.from("saved_picks").delete().eq("id", save.data?.id ?? "").select("id");
  check("Visitor A can remove their own saved book", unsave.data?.length === 1, unsave.error?.message);

  // --- Recommendations ----------------------------------------------------------
  console.log("\nRecommendations");
  const rec = await alice
    .from("recommendations")
    .insert({
      session_id: sessionId,
      book_key: TEST_BOOK_KEY,
      rank: 1,
      explanation: "Test explanation",
      source: "rules",
    })
    .select("id")
    .single();
  check("Visitor A can add a recommendation to their session", !rec.error, rec.error?.message);

  const duplicate = await alice.from("recommendations").insert({
    session_id: sessionId,
    book_key: TEST_BOOK_KEY,
    rank: 2,
    explanation: "Duplicate",
    source: "rules",
  });
  check("The same book cannot be recommended twice in a session", Boolean(duplicate.error));

  const bobRecs = await bob.from("recommendations").select("id").eq("session_id", sessionId);
  check("Visitor B cannot read A's recommendations", (bobRecs.data ?? []).length === 0);

  const bobRec = await bob.from("recommendations").insert({
    session_id: sessionId,
    book_key: TEST_BOOK_KEY,
    rank: 3,
    explanation: "Injected",
    source: "ai",
  });
  check("Visitor B cannot add recommendations to A's session", Boolean(bobRec.error));

  const feedback = await alice
    .from("recommendations")
    .update({ feedback: "not_for_me" })
    .eq("id", rec.data?.id ?? "")
    .select("feedback");
  check("Visitor A can give feedback on a recommendation",
    feedback.data?.[0]?.feedback === "not_for_me", feedback.error?.message);

  const rewrite = await alice
    .from("recommendations")
    .update({ explanation: "Rewritten" })
    .eq("id", rec.data?.id ?? "");
  check("Visitors cannot rewrite a recommendation's explanation", Boolean(rewrite.error));
}

async function cleanup() {
  for (const id of createdUsers) {
    // Deleting a user also deletes their sessions, recommendations and saves.
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) console.log(`  Could not delete test user ${id}: ${error.message}`);
  }
  const { error } = await admin.from("books").delete().eq("key", TEST_BOOK_KEY);
  if (error) console.log(`  Could not delete the test book: ${error.message}`);
}

try {
  await main();
} catch (error) {
  failed++;
  console.log(`\n  FAIL  ${(error as Error).message}`);
} finally {
  await cleanup();
  console.log(`\n${passed} passed, ${failed} failed. Temporary test data removed.`);
  process.exit(failed === 0 ? 0 : 1);
}
