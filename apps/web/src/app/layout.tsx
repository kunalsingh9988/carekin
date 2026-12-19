import type { Metadata, Viewport } from "next";
import { DM_Sans, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";
import { AuthModalProvider } from "@/components/auth/AuthModalProvider";
import { AuthModal } from "@/components/auth/AuthModal";
import { Navbar } from "@/components/layout/Navbar";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { SeedInitializer } from "@/components/SeedInitializer";
import { THEME_INIT_SCRIPT } from "@/lib/storage/client";
import { backendEnabled } from "@/lib/backend/config";

// Loaded here so tokens.css's font var references actually resolve to
// registered @font-faces. EverKin brand: DM Sans for all Latin UI text
// (display + body), Noto Sans Devanagari for Hindi — variable fonts.
const dmSans = DM_Sans({ variable: "--next-font-dm-sans", subsets: ["latin"] });
const notoSansDevanagari = Noto_Sans_Devanagari({
  variable: "--next-font-noto-sans-devanagari",
  subsets: ["devanagari"],
});

export const metadata: Metadata = {
  title: { default: "EverKin", template: "%s · EverKin" },
  description: "EverKin elder care and babysitting. Development preview; not open for real care bookings.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${dmSans.variable} ${notoSansDevanagari.variable} h-full antialiased`}
    >
      <head><script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} /></head>
      <body className="flex min-h-full flex-col bg-bg-canvas text-text-primary">
        <SeedInitializer />
        <AuthModalProvider>
          <Navbar />
          {backendEnabled && <aside className="border-b border-border bg-accent-tint px-4 py-2 text-center text-xs text-text-primary">Development preview · accounts and records are saved securely online. Payments, SMS and emergency dispatch are not connected. Use test data only.</aside>}
          {children}
          <SupportFooter />
          <AuthModal />
        </AuthModalProvider>
      </body>
    </html>
  );
}
