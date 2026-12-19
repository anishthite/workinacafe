import type { Metadata, Viewport } from "next";
import { Figtree, Young_Serif } from "next/font/google";
import { ThemeProvider } from "next-themes";

import { Toaster } from "@/components/ui/sonner";
import { siteUrl } from "@/lib/site";

import "./globals.css";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });
const youngSerif = Young_Serif({ variable: "--font-young-serif", subsets: ["latin"], weight: "400" });

const title = "workina.cafe: San Francisco cafés to work from";
const description = "Nearly every café in San Francisco on one map, with opening hours, Wi-Fi, outlets and what it’s like to work there.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: title, template: "%s · workina.cafe" },
  description,
  applicationName: "workina.cafe",
  // Images come from opengraph-image.tsx and twitter-image.tsx.
  openGraph: { title, description, url: "/", siteName: "workina.cafe", locale: "en_US", type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf4e9" },
    { media: "(prefers-color-scheme: dark)", color: "#1d1310" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html className={`${figtree.variable} ${youngSerif.variable}`} lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="light" disableTransitionOnChange enableSystem>
          {children}
          <Toaster position="bottom-center" />
        </ThemeProvider>
      </body>
    </html>
  );
}
