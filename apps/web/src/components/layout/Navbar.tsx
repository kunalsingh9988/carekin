"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, X } from "lucide-react";
import { isDemoUser, logout, useCurrentUser } from "@/lib/auth";
import type { CurrentUser } from "@/lib/storage/types";
import { useAuthModal } from "@/components/auth/AuthModalProvider";
import { LanguageToggle } from "./LanguageToggle";
import { NotificationBell } from "./NotificationBell";
import { ThemeToggle } from "./ThemeToggle";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { AccountAvatar } from "@/components/ui/AccountAvatar";

// The service catalogue is public — always shown, not gated behind login.
const PUBLIC_LINKS = [
  { href: "/services", label: "Find care" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/cities", label: "Cities" },
  { href: "/get-started", label: "Get started" },
  { href: "/help", label: "Help" },
];

const ROLE_LINKS: Record<CurrentUser["role"], { href: string; label: string }[]> = {
  family: [
    { href: "/family", label: "Dashboard" },
    { href: "/family/bookings", label: "My bookings" },
    { href: "/family/plans", label: "Care plans" },
    { href: "/family/referrals", label: "Referrals" },
    { href: "/family/settings", label: "Settings" },
  ],
  provider: [
    { href: "/provider", label: "Dashboard" },
    { href: "/provider/offers", label: "Offers" },
    { href: "/provider/bookings", label: "Bookings" },
    { href: "/provider/availability", label: "Availability" },
    { href: "/provider/verification-status", label: "Verification" },
    { href: "/provider/payouts", label: "Payouts" },
    { href: "/provider/settings", label: "Settings" },
  ],
  admin: [
    { href: "/admin", label: "Dashboard" },
    { href: "/admin/verification-queue", label: "Verification" },
    { href: "/admin/requests", label: "Requests" },
    { href: "/admin/bookings", label: "Bookings" },
    { href: "/admin/users", label: "People" },
    { href: "/admin/safety", label: "Safety" },
    { href: "/admin/support", label: "Support" },
    { href: "/admin/disputes", label: "Disputes" },
    { href: "/admin/payouts", label: "Payouts" },
    { href: "/admin/settings", label: "Settings" },
  ],
};

export function Navbar() {
  const { open } = useAuthModal();
  const user = useCurrentUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [authError, setAuthError] = useState("");

  async function handleLogout() {
    if (signingOut) return;
    setMenuOpen(false);
    setSigningOut(true); setAuthError("");
    try {
      await logout();
      // A full navigation discards protected client state only after sign-out.
      window.location.assign("/");
    } catch {
      setAuthError("We couldn’t log you out. Please check your connection and try again.");
      setSigningOut(false);
    }
  }

  const links = !user ? PUBLIC_LINKS : user.role === "family" ? [PUBLIC_LINKS[0], ...ROLE_LINKS.family] : ROLE_LINKS[user.role];

  return (
    <header className="site-header sticky top-0 z-30 border-b border-border/80 bg-surface/95 px-4 py-3 backdrop-blur sm:px-6">
      <div className="mx-auto flex max-w-6xl items-center justify-between">
        <div className="flex min-w-0 items-center gap-6">
          <Link href="/" aria-label="EverKin home" className="inline-flex min-h-tap shrink-0 items-center">
            <BrandLogo priority />
          </Link>
          <nav className="hidden items-center gap-4 xl:flex">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className="text-sm font-medium text-text-secondary">
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className={user ? "hidden min-[400px]:block" : ""}><ThemeToggle /></div>
          <div className="hidden sm:block"><LanguageToggle /></div>
          {user ? (
            <>
              {isDemoUser(user) && (
                <span className="hidden rounded-full bg-surface-secondary px-2.5 py-1 text-xs font-medium text-text-secondary sm:inline-flex">
                  Demo
                </span>
              )}
              <NotificationBell userId={user.id} />
              <Link href="/account" aria-label="Your profile" title="Your profile" onClick={() => setMenuOpen(false)} className="inline-flex min-h-tap min-w-tap items-center justify-center rounded-full">
                <AccountAvatar name={user.display_name} email={user.email} src={user.avatar_url} />
              </Link>
              <button disabled={signingOut} onClick={handleLogout} className="min-h-tap hidden rounded-md px-3 text-sm font-medium text-text-secondary md:block">
                {signingOut ? "Logging out…" : "Log out"}
              </button>
            </>
          ) : (
            <button onClick={() => open()} className="min-h-tap shrink-0 whitespace-nowrap rounded-lg border border-border px-3 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-secondary sm:px-4">
              Log in
            </button>
          )}
          {!user && <Link href="/services" className="hidden min-h-tap items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-hover sm:inline-flex">Find care <ArrowRight className="h-4 w-4" /></Link>}
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="flex min-h-tap min-w-tap items-center justify-center xl:hidden"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="site-navigation"
          >
            {menuOpen ? <X className="h-5 w-5 text-text-primary" /> : <Menu className="h-5 w-5 text-text-primary" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="site-navigation" className="mt-3 flex max-h-[calc(100dvh-6rem)] flex-col gap-1 overflow-y-auto overscroll-contain border-t border-border pt-3 xl:hidden">
          {user && <div className="min-[400px]:hidden"><ThemeToggle /></div>}
          <div className="sm:hidden"><LanguageToggle /></div>
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className="min-h-tap flex items-center rounded-md px-2 text-sm font-medium text-text-primary"
            >
              {link.label}
            </Link>
          ))}
          {user && (
            <Link href="/account" onClick={() => setMenuOpen(false)} className="min-h-tap flex items-center rounded-md px-2 text-sm font-medium text-text-primary">Your profile</Link>
          )}
          {user && (
            <button disabled={signingOut} onClick={handleLogout} className="min-h-tap flex items-center rounded-md px-2 text-left text-sm font-medium text-text-secondary">
              {signingOut ? "Logging out…" : "Log out"}
            </button>
          )}
        </nav>
      )}
      {authError && <p role="alert" className="mx-auto max-w-6xl pt-2 text-sm text-danger">{authError}</p>}
    </header>
  );
}
