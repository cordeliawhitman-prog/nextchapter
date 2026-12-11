/** Progress through the quiz: "Question 3 of 8" plus a segmented bar. */
export function QuizProgress({ current, total }: { current: number; total: number }) {
  const label = current > total ? "Review your answers" : `Question ${current} of ${total}`;
  return (
    <div>
      <p className="text-sm text-ink-soft">{label}</p>
      <div
        role="progressbar"
        aria-label="Quiz progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Math.min(current - 1, total)}
        aria-valuetext={label}
        className="mt-2 flex gap-1"
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={`h-1 flex-1 transition-colors duration-300 ${
              i < current - 1 ? "bg-forest" : i === current - 1 ? "bg-gold" : "bg-ink/12"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
