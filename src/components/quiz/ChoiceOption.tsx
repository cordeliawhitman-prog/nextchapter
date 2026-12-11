import type { ChangeEvent } from "react";

type ChoiceOptionProps = {
  type: "radio" | "checkbox";
  name: string;
  value: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

/**
 * One answer choice. A real radio/checkbox input keeps keyboard and screen
 * reader behavior native; the visible box is drawn next to it.
 */
export function ChoiceOption({
  type,
  name,
  value,
  label,
  description,
  checked,
  disabled = false,
  onChange,
}: ChoiceOptionProps) {
  return (
    <label
      className={`group flex items-start gap-4 rounded-sm border px-4 py-3.5 transition-colors duration-150 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-burgundy ${
        checked
          ? "border-forest bg-parchment-deep"
          : disabled
            ? "cursor-not-allowed border-rule opacity-55"
            : "cursor-pointer border-ink/20 hover:border-ink/50 hover:bg-parchment-deep/60"
      }`}
    >
      <input
        type={type}
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`mt-1 flex size-[18px] shrink-0 items-center justify-center border transition-colors ${
          type === "radio" ? "rounded-full" : "rounded-[2px]"
        } ${checked ? "border-forest bg-forest" : "border-ink/45 bg-parchment"}`}
      >
        {checked &&
          (type === "radio" ? (
            <span className="size-[7px] rounded-full bg-parchment" />
          ) : (
            <svg viewBox="0 0 12 12" className="size-3 text-parchment" fill="none">
              <path d="M2.5 6.2 5 8.5l4.5-5" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          ))}
      </span>
      <span className="flex flex-col">
        <span className="text-ink">{label}</span>
        {description && <span className="text-sm text-ink-soft">{description}</span>}
      </span>
    </label>
  );
}
