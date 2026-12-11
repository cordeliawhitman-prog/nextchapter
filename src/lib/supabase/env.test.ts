import { describe, expect, it } from "vitest";
import { readPublicSupabaseEnv, SupabaseConfigError } from "@/lib/supabase/env";

describe("readPublicSupabaseEnv", () => {
  it("returns trimmed values when both are set", () => {
    expect(
      readPublicSupabaseEnv({
        NEXT_PUBLIC_SUPABASE_URL: " https://abc.supabase.co ",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_123",
      }),
    ).toEqual({ url: "https://abc.supabase.co", publishableKey: "sb_publishable_123" });
  });

  it("names every missing setting", () => {
    expect(() => readPublicSupabaseEnv({})).toThrow(SupabaseConfigError);
    expect(() => readPublicSupabaseEnv({})).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it("treats the .env.example placeholders as missing", () => {
    expect(() =>
      readPublicSupabaseEnv({
        NEXT_PUBLIC_SUPABASE_URL: "https://your-project-ref.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_xxx",
      }),
    ).toThrow(SupabaseConfigError);
  });

  it("refuses a secret key in the public variable", () => {
    expect(() =>
      readPublicSupabaseEnv({
        NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_oops",
      }),
    ).toThrow(/secret key/);
  });
});
