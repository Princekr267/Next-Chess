import { ImageResponse } from "next/og";
import { isWinterSeason } from "@/lib/festive";

export const dynamic = "force-dynamic";
export const alt = "Next-Chess — Play Chess Online & Local";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Dynamic Open Graph / Twitter share card (1200x630 PNG) using Satori-compatible
 * flexbox + literal palette colors (no CSS grid or CSS variables).
 * Automatically renders a winter frosted-border variant during Dec 1 .. Jan 7.
 */
export default function OpenGraphImage() {
  const now = new Date();
  const winter = isWinterSeason(now);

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

          {winter && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                padding: "10px 22px",
                borderRadius: "9999px",
                backgroundColor: "#2F3A42",
                border: "2px solid #DCE8F0",
                color: "#F2F7FA",
                fontSize: "22px",
                fontWeight: 800,
              }}
            >
              <span>Winter Season</span>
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

        {/* Bottom accent strip */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <div
              style={{
                padding: "8px 20px",
                borderRadius: "9999px",
                backgroundColor: winter ? "#B8CDD9" : "#f5e4b0",
                color: "#19120D",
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
                backgroundColor: winter ? "#DCE8F0" : "#f5d4aa",
                color: "#19120D",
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
