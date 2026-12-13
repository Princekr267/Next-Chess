import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Nav } from "@/components/nav";
import { ToastProvider } from "@/components/ui/toast";
import { UserChallengeListener } from "@/components/friends/UserChallengeListener";
import { ReportProblemProvider } from "@/components/report/ReportProblemProvider";
import { MotionProvider } from "@/components/motion/MotionProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Next-Chess | Play Chess Online & Local",
  description: "Playful, tactical next-chess. Challenge bots, pass & play locally, or duel friends.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col antialiased selection:bg-amber-400 selection:text-black">
        <MotionProvider>
          <ToastProvider>
            <ReportProblemProvider>
              <Nav />
              <UserChallengeListener />
              <main className="flex-1 pt-20">{children}</main>
              <Footer />
            </ReportProblemProvider>
          </ToastProvider>
        </MotionProvider>
      </body>
    </html>
  );
}