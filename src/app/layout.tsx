import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/app-state";
import { Header } from "@/components/header";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "VeilDrop · Private giveaway claim links on BNB Chain",
  description: "Send crypto giveaways without exposing winners' wallets or amounts. Private claim links powered by AnomaPay on BNB Chain.",
  referrer: "no-referrer",
};

export const viewport: Viewport = { themeColor: "#06080c", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={geistSans.variable + " " + geistMono.variable + " dark h-full antialiased"}>
      <body className="flex min-h-full flex-col">
        <AppProvider>
          <Header />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-white/5 px-4 py-6 text-center text-xs text-zinc-600">
            VeilDrop · built for the BNB Chain Privacy Hackathon (AnomaPay track) · not affiliated with Anoma or BNB Chain
          </footer>
        </AppProvider>
      </body>
    </html>
  );
}
