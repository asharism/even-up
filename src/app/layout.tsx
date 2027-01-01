import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { ThemeProvider } from "next-themes";
import { GroupsProvider } from "@/components/use-groups";
import { Notice } from "@/components/notice";
import { Tour } from "@/components/tour";
import { RESTORING_SCRIPT } from "@/lib/google/kept-token";
import { RAIL_SCRIPT } from "@/lib/rail";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Even Up", template: "%s · Even Up" },
  description: "Split shared costs and see who owes whom.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} antialiased`}
      suppressHydrationWarning
    >
      <body>
        <script dangerouslySetInnerHTML={{ __html: `${RAIL_SCRIPT};${RESTORING_SCRIPT}` }} />
        <ThemeProvider attribute="class" disableTransitionOnChange>
          <GroupsProvider>
            {children}
          </GroupsProvider>
          <Notice />
          <Tour />
        </ThemeProvider>
      </body>
    </html>
  );
}