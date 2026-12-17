import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/app-state";
import { Header } from "@/components/header";
import { VeilMark } from "@/components/icons";

const display = Space_Grotesk({ variable: "--font-display", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const sans = Inter({ variable: "--font-sans", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "VeilDrop · Private giveaway claim links on BNB Chain",
  description: "Send crypto giveaways without exposing winners' wallets or amounts. Private claim links powered by AnomaPay on BNB Chain.",
  referrer: "no-referrer",
};

export const viewport: Viewport = { themeColor: "#05070B", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={display.variable + " " + sans.variable + " " + mono.variable + " dark h-full antialiased"}>
      <body className="relative flex min-h-full flex-col">
        <div aria-hidden className="vd-canvas" />
        <AppProvider>
          <Header />
          <main className="relative z-[1] flex-1">{children}</main>
          <footer className="relative z-[1] border-t border-white/[0.06]">
            <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-xs text-zinc-500 sm:flex-row sm:px-6">
              <div className="flex items-center gap-2">
                <VeilMark className="h-5 w-5" />
                <span className="font-display font-semibold text-zinc-300">VeilDrop</span>
                <span>· Private giveaways on BNB Chain</span>
              </div>
              <p>Built for the BNB Chain Privacy Hackathon · AnomaPay track · not affiliated with Anoma or BNB Chain</p>
            </div>
          </footer>
        </AppProvider>
      </body>
    </html>
  );
}
