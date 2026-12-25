import Link from "next/link";
import {
  BOT_LEVEL_BARS,
  matchesSeasonFeature,
  MINI_BOARD_HIGHLIGHT_KEY,
  MINI_BOARD_PIECES,
  seasonFeatures,
  type SeasonFeature,
} from "./config";

interface SummerCardsProps {
  query: string;
  onClearQuery: () => void;
}

function CardVisual({ feature }: { feature: SeasonFeature }) {
  if (feature.visual === "steps") {
    return (
      <div>
        <div className="summer-steps" aria-hidden="true">
          {BOT_LEVEL_BARS.map((bar) => (
            <span
              key={bar.label}
              className="summer-step-bar"
              style={{ height: `${bar.heightPct}%` }}
            />
          ))}
        </div>
        <div className="summer-steps-label" aria-hidden="true">
          <span>{BOT_LEVEL_BARS[0].label}</span>
          <span>{BOT_LEVEL_BARS[BOT_LEVEL_BARS.length - 1].label}</span>
        </div>
      </div>
    );
  }

  if (feature.visual === "board") {
    return (
      <div className="summer-mini-board" aria-hidden="true">
        {Array.from({ length: 36 }, (_, idx) => {
          const col = idx % 6;
          const row = Math.floor(idx / 6);
          const key = `${col},${row}`;
          const piece = MINI_BOARD_PIECES[key];
          const isDark = (col + row) % 2 === 1;
          const isTarget = key === MINI_BOARD_HIGHLIGHT_KEY;
          return (
            <span
              key={key}
              className={`summer-mini-sq ${isDark ? "is-dark" : "is-light"}${isTarget ? " is-target" : ""}`}
            >
              {piece ? (
                <span className={piece[1] === "w" ? "summer-mini-piece-w" : "summer-mini-piece-b"}>
                  {piece[0]}
                </span>
              ) : null}
            </span>
          );
        })}
      </div>
    );
  }

  return (
    <div className="summer-rounds" aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => (
        <span key={i} className="inline-flex items-center">
          <span className={`summer-rounds-dot${i === 0 ? " is-lead" : ""}`} />
          {i < 6 ? <span className="summer-rounds-line" /> : null}
        </span>
      ))}
    </div>
  );
}

export function SummerCards({ query, onClearQuery }: SummerCardsProps) {
  const hasQuery = query.trim().length > 0;
  const matchCount = seasonFeatures.filter((f) => matchesSeasonFeature(f, query)).length;

  return (
    <section
      id="summer-features"
      className="summer-cards-section"
      aria-labelledby="summer-features-heading"
    >
      <h2 id="summer-features-heading" className="summer-cards-heading">
        This summer on Next-Chess
      </h2>
      <p className="summer-cards-sub">
        Three ways onto the board today. Use the search bar above to narrow them down.
        {hasQuery && matchCount === 0 ? (
          <>
            {" "}
            No matches for &ldquo;{query.trim()}&rdquo;.
            <button
              type="button"
              onClick={onClearQuery}
              className="summer-clear-btn"
            >
              Clear filter
            </button>
          </>
        ) : null}
      </p>

      <div className="summer-cards-grid">
        {seasonFeatures.map((feature, index) => {
          const dimmed = hasQuery && !matchesSeasonFeature(feature, query);
          const layoutClass =
            index === 0
              ? "summer-card-c1"
              : index === 1
                ? "summer-card-c2"
                : "summer-card-c3";

          return (
            <article
              key={feature.id}
              className={`summer-card ${layoutClass}${dimmed ? " is-dimmed" : ""}`}
            >
              {feature.visual === "steps" ? (
                <>
                  <div>
                    <h3>{feature.title}</h3>
                    <p>{feature.description}</p>
                    <Link href={feature.href} className="summer-action-btn">
                      {feature.ctaLabel}
                    </Link>
                  </div>
                  <CardVisual feature={feature} />
                </>
              ) : feature.visual === "board" ? (
                <>
                  <CardVisual feature={feature} />
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                  <Link href={feature.href} className="summer-action-btn">
                    {feature.ctaLabel}
                  </Link>
                </>
              ) : (
                <>
                  <div>
                    <h3>{feature.title}</h3>
                    <p>{feature.description}</p>
                    <CardVisual feature={feature} />
                  </div>
                  <Link href={feature.href} className="summer-action-btn">
                    {feature.ctaLabel}
                  </Link>
                </>
              )}
            </article>
          );
        })}
      </div>

      <p className="summer-coming-note">
        <Link href="/puzzles">Solve tactical puzzles</Link>, or replay and analyse your own games in{" "}
        <Link href="/history">History</Link>.
      </p>
    </section>
  );
}
