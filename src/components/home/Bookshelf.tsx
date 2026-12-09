/**
 * Decorative bookshelf drawn with plain elements. Spines deliberately carry
 * no titles, so the illustration never shows invented books.
 */

type Spine = {
  width: number; // px
  height: number; // % of shelf height
  color: string;
  bands: "double" | "single" | "label" | "none";
  lean?: boolean;
  ribbon?: boolean;
};

const SPINES: Spine[] = [
  { width: 30, height: 74, color: "bg-ink", bands: "double" },
  { width: 42, height: 88, color: "bg-forest", bands: "label" },
  { width: 24, height: 66, color: "bg-parchment-deep border border-ink/25", bands: "single" },
  { width: 36, height: 95, color: "bg-burgundy", bands: "double", ribbon: true },
  { width: 28, height: 80, color: "bg-gold", bands: "none" },
  { width: 46, height: 70, color: "bg-forest-dark", bands: "label" },
  { width: 22, height: 84, color: "bg-burgundy", bands: "single" },
  { width: 34, height: 78, color: "bg-ink", bands: "label" },
  { width: 30, height: 72, color: "bg-forest", bands: "double", lean: true },
];

function Bands({ kind }: { kind: Spine["bands"] }) {
  const line = "absolute inset-x-[3px] h-px bg-gold/80";
  switch (kind) {
    case "double":
      return (
        <>
          <span className={`${line} top-3`} />
          <span className={`${line} top-[18px]`} />
          <span className={`${line} bottom-[18px]`} />
          <span className={`${line} bottom-3`} />
        </>
      );
    case "single":
      return (
        <>
          <span className={`${line} top-4`} />
          <span className={`${line} bottom-4`} />
        </>
      );
    case "label":
      return (
        <span className="absolute inset-x-[5px] top-[22%] h-[18%] border border-gold/70" />
      );
    default:
      return null;
  }
}

export function Bookshelf() {
  return (
    <div
      aria-hidden="true"
      className="relative select-none [--spine-scale:0.8] sm:[--spine-scale:1]"
    >
      <div className="relative z-10 flex h-56 items-end gap-[3px] px-3 sm:h-72 lg:h-80">
        {SPINES.map((spine, i) => (
          <div
            key={i}
            className="spine flex h-full items-end"
            style={{ ["--i" as string]: i }}
          >
            <div
              className={`relative rounded-t-[2px] ${spine.color} ${
                spine.lean ? "ml-5 origin-bottom-right -rotate-6" : ""
              }`}
              style={{
                width: `calc(${spine.width}px * var(--spine-scale))`,
                height: `${spine.height}%`,
              }}
            >
              <Bands kind={spine.bands} />
              {spine.ribbon && (
                // Bookmark ribbon draping over the front of the shelf.
                <span className="absolute -bottom-10 left-[60%] z-10 h-12 w-[7px] bg-gold [clip-path:polygon(0_0,100%_0,100%_100%,50%_84%,0_100%)]" />
              )}
            </div>
          </div>
        ))}
      </div>
      {/* Shelf board */}
      <div className="h-3 rounded-[1px] bg-ink" />
      <div className="mx-2 h-2 bg-ink/15" />
    </div>
  );
}
