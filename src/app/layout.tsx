import type { Metadata, Viewport } from "next";
import { Rubik, Plus_Jakarta_Sans, Space_Grotesk, Outfit } from "next/font/google";
import { Footer } from "@/components/footer";
import { Nav } from "@/components/nav";
import { ToastProvider } from "@/components/ui/toast";
import { UserChallengeListener } from "@/components/friends/UserChallengeListener";
import { FestiveLayer } from "@/components/festive/FestiveLayer";
import { ReportProblemProvider } from "@/components/report/ReportProblemProvider";
import { MotionProvider } from "@/components/motion/MotionProvider";
import { SummerDecor } from "@/components/themes/SummerDecor";
import { ThemeProvider } from "@/components/themes/ThemeProvider";
import { AudioProvider } from "@/components/audio/AudioProvider";
import { buildThemeInitScript } from "@/lib/themes/init-script";
import "./globals.css";
import "../styles/themes/frost.css";
import "../styles/themes/summer.css";
import "../styles/themes/monsoon.css";

const displayFont = Rubik({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display-base",
  display: "swap",
});

const frostDisplayFont = Space_Grotesk({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-frost-display",
  display: "swap",
});

const summerDisplayFont = Outfit({
  subsets: ["latin"],
  weight: ["300", "400", "600", "700"],
  variable: "--font-summer-display",
  display: "swap",
});
const bodyFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

function resolveMetadataBase(): URL {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000");
  try {
    return new URL(raw);
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: "Next-Chess | Play Chess Online & Local",
  description: "Playful, tactical next-chess. Challenge bots, pass & play locally, or duel friends.",
  openGraph: {
    type: "website",
    siteName: "Next-Chess",
    title: "Next-Chess | Play Chess Online & Local",
    description: "Playful, tactical next-chess. Challenge bots, pass & play locally, or duel friends.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Next-Chess | Play Chess Online & Local",
    description: "Playful, tactical next-chess. Challenge bots, pass & play locally, or duel friends.",
  },
};

export const viewport: Viewport = {
  themeColor: "#43341e",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${displayFont.variable} ${frostDisplayFont.variable} ${summerDisplayFont.variable} ${bodyFont.variable}`}
    >
      <head>
        <script
          id="next-chess-theme-init"
          dangerouslySetInnerHTML={{ __html: buildThemeInitScript() }}
        />
      </head>
      <body className="min-h-screen flex flex-col antialiased">
        <MotionProvider>
          <ThemeProvider>
            <AudioProvider>
              <ToastProvider>
                <ReportProblemProvider>
                  <FestiveLayer />
                  <SummerDecor />
                  <Nav />
                  <UserChallengeListener />
                  <main className="flex-1 pt-20">{children}</main>
                  <Footer />
                </ReportProblemProvider>
              </ToastProvider>
            </AudioProvider>
          </ThemeProvider>
        </MotionProvider>
      </body>
    </html>
  );
}