import "server-only";
import { parseQuestionRows } from "@/lib/quiz/parse";
import type { Question } from "@/lib/quiz/types";
import { getPublicSupabase } from "@/lib/supabase/server";

const QUESTION_COLUMNS =
  "id, screen, sort_order, prompt, helper_text, type, options, max_choices, is_required, show_if";

/** Loads all active quiz questions from Supabase (Read in CRUD). */
export async function getActiveQuestions(): Promise<Question[]> {
  const supabase = getPublicSupabase();
  const { data, error } = await supabase
    .from("questions")
    .select(QUESTION_COLUMNS)
    .eq("is_active", true)
    .order("sort_order");

  if (error) {
    throw new Error(`Could not load quiz questions: ${error.message}`);
  }
  return parseQuestionRows(data ?? []);
}
