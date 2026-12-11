import { z } from "zod";

/** One answer choice. tags feed the recommendation engine (Phase 5). */
export const questionOptionSchema = z.object({
  value: z.string().min(1),
  label: z.string().min(1),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
  /** Choosing this option clears the others (e.g. "Nothing in particular"). */
  exclusive: z.boolean().optional(),
});

/** Show a question only when an earlier answer is one of these values. */
export const showIfSchema = z.object({
  question: z.string().min(1),
  in: z.array(z.string()).min(1),
});

/** A question row as stored in the Supabase "questions" table. */
export const questionRowSchema = z.object({
  id: z.string().min(1),
  screen: z.string().min(1),
  sort_order: z.number().int(),
  prompt: z.string().min(1),
  helper_text: z.string().nullable(),
  type: z.enum(["single", "multi", "books"]),
  options: z.array(questionOptionSchema),
  max_choices: z.number().int().positive().nullable(),
  is_required: z.boolean(),
  show_if: showIfSchema.nullable(),
});

export type QuestionOption = z.infer<typeof questionOptionSchema>;
export type ShowIf = z.infer<typeof showIfSchema>;

/** App-friendly question shape (camelCase, nulls removed). */
export type Question = {
  id: string;
  screen: string;
  sortOrder: number;
  prompt: string;
  helperText?: string;
  type: "single" | "multi" | "books";
  options: QuestionOption[];
  maxChoices?: number;
  isRequired: boolean;
  showIf?: ShowIf;
};
