import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ISIMA SBHub",
  description:
    "Internal officer management and archiving platform for IEEE ISIMA Student Branch.",
  icons: {
    icon: "/isima-sbhub-logo.png",
    shortcut: "/isima-sbhub-logo.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="dark h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
