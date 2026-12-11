import type { ComponentProps } from "react";
import { buttonClasses } from "@/components/ui/ButtonLink";

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "secondary" | "quiet";
};

/** A <button> with the same styles as ButtonLink, for actions on the page. */
export function Button({ variant = "primary", className = "", type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(
        variant,
        `cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${className}`,
      )}
      {...props}
    />
  );
}
