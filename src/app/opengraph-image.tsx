import { ImageResponse } from "next/og";
import { getFestiveGreeting, isFestiveSeason } from "@/lib/festive";

export const dynamic = "force-dynamic";
export const alt = "Next-Chess — Play Chess Online & Local";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Dynamic Open Graph / Twitter share card (1200x630 PNG) using Satori-compatible
 * flexbox + literal clay palette colors (no CSS grid or CSS variables).
 * Automatically renders a festive seasonal variant during Dec 1 .. Jan 7.
 */
export default function OpenGraphImage() {
  const now = new Date();
  const festive = isFestiveSeason(now);
  const greeting = festive ? getFestiveGreeting(now) : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          backgroundColor: "#43341e",
          color: "#fdf3e3",
          fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
        }}
      >
        {/* Top bar: brand badge + optional seasonal pill */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "72px",
                height: "72px",
                borderRadius: "22px",
                backgroundColor: "#f5e4b0",
                color: "#2e2010",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "44px",
                fontWeight: 900,
                boxShadow: "6px 8px 18px rgba(28, 18, 6, 0.55)",
              }}
            >
              ♟
            </div>
            <div style={{ display: "flex", fontSize: "34px", fontWeight: 900, letterSpacing: "-0.02em" }}>
              <span style={{ color: "#f5e4b0" }}>NEXT-</span>
              <span style={{ color: "#fdf3e3" }}>CHESS</span>
            </div>
          </div>

          {greeting && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "10px 22px",
                borderRadius: "9999px",
                backgroundColor: "#5c4a30",
                border: "2px solid #f5e4b0",
                color: "#f5e4b0",
                fontSize: "22px",
                fontWeight: 800,
              }}
            >
              <span>❄</span>
              <span>{greeting.label}</span>
            </div>
          )}
        </div>

        {/* Center clay card */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "18px",
            padding: "42px 48px",
            borderRadius: "32px",
            backgroundColor: "#faf3e4",
            color: "#2e2010",
            boxShadow: "14px 14px 28px rgba(28, 18, 6, 0.55)",
          }}
        >
          <div style={{ display: "flex", fontSize: "58px", fontWeight: 900, lineHeight: 1.1 }}>
            Tactical Depth. Zero Clutter.
          </div>
          <div style={{ display: "flex", fontSize: "28px", fontWeight: 600, color: "#5c4630" }}>
            Challenge Stockfish bots, pass &amp; play locally, or duel friends online.
          </div>
        </div>

        {/* Bottom accent strip (teal / gold / red during festive season, clay tones otherwise) */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <div
              style={{
                padding: "8px 20px",
                borderRadius: "9999px",
                backgroundColor: festive ? "#b0e5d0" : "#f5e4b0",
                color: "#2e2010",
                fontSize: "20px",
                fontWeight: 800,
              }}
            >
              Bot Arena
            </div>
            <div
              style={{
                padding: "8px 20px",
                borderRadius: "9999px",
                backgroundColor: festive ? "#f5c5c5" : "#f5d4aa",
                color: "#2e2010",
                fontSize: "20px",
                fontWeight: 800,
              }}
            >
              Friend Duels
            </div>
            <div
              style={{
                padding: "8px 20px",
                borderRadius: "9999px",
                backgroundColor: "#e0dafc",
                color: "#250d54",
                fontSize: "20px",
                fontWeight: 800,
              }}
            >
              Game Analysis
            </div>
          </div>
          <div style={{ display: "flex", fontSize: "20px", fontWeight: 700, color: "#b89a72" }}>
            100% Tactile Clay Arena
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
