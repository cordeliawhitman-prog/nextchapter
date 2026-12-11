/**
 * Reads the public Supabase settings. These two values are safe in the
 * browser: the publishable key only grants what row-level security allows.
 *
 * process.env.NEXT_PUBLIC_* must be written out in full so Next.js can
 * inline the values into browser code.
 */
export type PublicSupabaseEnv = { url: string; publishableKey: string };

export class SupabaseConfigError extends Error {
  constructor(missing: string[]) {
    super(
      `Supabase is not configured. Add ${missing.join(" and ")} to .env.local (see .env.example), then restart the dev server.`,
    );
    this.name = "SupabaseConfigError";
  }
}

export function readPublicSupabaseEnv(
  env: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  },
): PublicSupabaseEnv {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  const missing: string[] = [];
  if (!url || url.includes("your-project-ref")) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!publishableKey || publishableKey.endsWith("_xxx")) {
    missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }
  if (missing.length > 0) throw new SupabaseConfigError(missing);

  if (publishableKey!.startsWith("sb_secret_")) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY contains a secret key. Use the publishable key (sb_publishable_...) instead.",
    );
  }

  return { url: url!, publishableKey: publishableKey! };
}

/** True when the public Supabase settings are present (no throw). */
export function isSupabaseConfigured(): boolean {
  try {
    readPublicSupabaseEnv();
    return true;
  } catch {
    return false;
  }
}
