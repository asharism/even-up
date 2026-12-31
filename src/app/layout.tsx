import type { Metadata } from "next";
import Link from "next/link";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { ThemeProvider } from "next-themes";
import { Notice } from "@/components/notice";
import { SignOutButton } from "@/components/sign-in";
import { ThemeMenu } from "@/components/theme-menu";
import { Tour, TourButton } from "@/components/tour";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Even Up", template: "%s · Even Up" },
  description: "Split shared costs and see who owes whom.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${GeistMono.variable} antialiased`}
      suppressHydrationWarning
    >
      <body>
        <ThemeProvider attribute="class" disableTransitionOnChange>
          <header className="border-b">
            <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
              <Link
                href="/"
                className="flex items-center gap-2 rounded-md font-semibold pointer-coarse:min-h-11 tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6">
                  <rect width="24" height="24" rx="6" className="fill-primary" />
                  <path
                    d="M6 9h8M10 15h8"
                    className="stroke-primary-foreground"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
                Even Up
              </Link>
              <div className="flex items-center gap-1">
                <SignOutButton />
                <TourButton />
                <ThemeMenu />
              </div>
            </div>
          </header>
          <main className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8">{children}</main>
          <Notice />
          <Tour />
        </ThemeProvider>
      </body>
    </html>
  );
}
