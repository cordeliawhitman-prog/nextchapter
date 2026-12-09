import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "quiet";

const base =
  "inline-flex items-center justify-center gap-2 rounded-sm font-medium transition-colors duration-150";

const variants: Record<Variant, string> = {
  primary:
    "bg-forest px-6 py-3 text-parchment hover:bg-forest-dark active:bg-forest-dark",
  secondary:
    "border border-ink/40 px-6 py-3 text-ink hover:border-ink hover:bg-parchment-deep",
  quiet:
    "py-1 text-forest underline decoration-gold decoration-2 underline-offset-[6px] hover:decoration-forest",
};

/** Exported so <button> elements can share the exact same styles. */
export function buttonClasses(variant: Variant = "primary", extra = "") {
  return `${base} ${variants[variant]} ${extra}`.trim();
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant };

/** A link styled as a button, for navigation actions. */
export function ButtonLink({
  variant = "primary",
  className = "",
  ...props
}: ButtonLinkProps) {
  return <Link className={buttonClasses(variant, className)} {...props} />;
}
