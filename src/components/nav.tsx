"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { parseAvatar } from "@/lib/avatar";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";
import { NAV_OPTIMISTIC_REVERT_MS } from "@/lib/sliding-indicator";
import { AudioControl } from "@/components/audio/AudioControl";
import {
  NavAvatarMedallion,
  NavBoardSwatchIcon,
  NavClockIcon,
  NavFriendsIcon,
  NavMenuIcon,
  NavPlayIcon,
  NavPuzzleIcon,
  NavSignInIcon,
  NavSignOutIcon,
} from "@/components/nav/NavIcons";
import { useThemeOptional } from "@/components/themes/ThemeProvider";
import { SlidingSelector } from "@/components/ui/SlidingSelector";
import { useToast } from "@/components/ui/toast";

const NAV_LINKS = [
  { href: "/play", label: "Play", Icon: NavPlayIcon },
  { href: "/puzzles", label: "Puzzles", Icon: NavPuzzleIcon },
  { href: "/friends", label: "Friends", Icon: NavFriendsIcon },
  { href: "/history", label: "History", Icon: NavClockIcon },
] as const;

export function Nav() {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const theme = useThemeOptional();
  const { data: session, isPending } = authClient.useSession();
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [optimisticNav, setOptimisticNav] = useState<{ href: string; fromPath: string } | null>(null);
  const revertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (revertTimerRef.current) {
      clearTimeout(revertTimerRef.current);
      revertTimerRef.current = null;
    }
    queueMicrotask(() => {
      setIsOpen(false);
      setOptimisticNav(null);
    });
  }, [pathname]);

  useEffect(() => {
    return () => {
      if (revertTimerRef.current) {
        clearTimeout(revertTimerRef.current);
        revertTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  const visibleNavLinks = NAV_LINKS.filter(
    (link) => (link.href !== "/history" && link.href !== "/friends") || Boolean(session),
  );
  const userAvatar = session ? parseAvatar(session.user.image, session.user.name) : null;

  const isActive = (href: string) =>
    pathname === href ||
    pathname.startsWith(`${href}/`) ||
    pathname.startsWith(`${href}?`) ||
    (href === "/play" && (pathname === "/modes" || pathname.startsWith("/modes/")));

  const routeActiveHref =
    pathname === "/"
      ? null
      : (visibleNavLinks.find((link) => isActive(link.href))?.href ?? null);
  const activeNavValue =
    optimisticNav && optimisticNav.fromPath === pathname
      ? optimisticNav.href
      : routeActiveHref;

  const handleNavPointerDown = (href: string) => {
    if (href === activeNavValue) return;
    if (revertTimerRef.current) clearTimeout(revertTimerRef.current);
    setOptimisticNav({ href, fromPath: pathname });
    revertTimerRef.current = setTimeout(() => {
      revertTimerRef.current = null;
      setOptimisticNav(null);
    }, NAV_OPTIMISTIC_REVERT_MS);
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const res = await authClient.signOut({
        fetchOptions: {
          onSuccess: () => {
            setIsOpen(false);
            router.push("/sign-in");
            router.refresh();
          },
          onError: () => {
            toast.error("Sign out failed", { description: "Please try again." });
          },
        },
      });
      if (res && typeof res === "object" && "error" in res && res.error) {
        toast.error("Sign out failed", { description: "Please try again." });
      }
    } catch {
      toast.error("Sign out failed", { description: "Please try again." });
    } finally {
      setSigningOut(false);
    }
  };

  const handleOpenTheme = () => {
    setIsOpen(false);
    theme?.openThemePicker();
  };

  const BrandLogo = () => (
    <Link
      href="/"
      onClick={() => {
        setIsOpen(false);
        setOptimisticNav(null);
      }}
      aria-label="Next-Chess home"
      className="flex items-center gap-2 group hover:brightness-105 active:scale-95 transition-[filter,transform] shrink-0 min-h-[44px] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2 rounded-full"
    >
      <span
        aria-hidden="true"
        className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-[var(--accent-brand)] text-[var(--ink-dark)] flex items-center justify-center shrink-0 group-hover:rotate-[-6deg] transition-transform duration-200 motion-reduce:transform-none"
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 3a2.75 2.75 0 0 0-2.75 2.75c0 1 .55 1.88 1.36 2.35-.72.42-1.26 1.07-1.45 1.85h5.68c-.19-.78-.73-1.43-1.45-1.85A2.74 2.74 0 0 0 14.75 5.75 2.75 2.75 0 0 0 12 3Zm-2.5 8.5-.9 4.5h6.8l-.9-4.5h-5Zm-2.5 6v2.25A1.25 1.25 0 0 0 8.25 21h7.5A1.25 1.25 0 0 0 17 19.75V17.5H7Z" />
        </svg>
      </span>
      <span className="text-base sm:text-lg font-black tracking-tight leading-none text-[var(--ink-light)] whitespace-nowrap md:hidden lg:inline">
        <span className="text-[var(--ink-gold)]">NEXT-</span>CHESS
      </span>
    </Link>
  );

  const ThemeIconButton = () => (
    <button
      type="button"
      onClick={handleOpenTheme}
      aria-label="Choose theme"
      data-tooltip="Theme"
      className="nav-icon-btn"
    >
      <span className="nav-icon-visual" aria-hidden="true">
        <NavBoardSwatchIcon className="w-[18px] h-[18px]" />
      </span>
    </button>
  );

  const renderDesktopNav = () => (
    <div className="hidden md:flex relative items-center">
      <div
        data-scrolled={isScrolled ? "true" : "false"}
        data-nav-bar="desktop"
        className="flex items-center gap-3 px-4 py-2 rounded-full nav-bar-surface ice-surface snow-cap snow-cap-nav border border-[var(--surface-panel-border)]"
        style={{
          boxShadow: "0 8px 22px rgba(var(--shadow-hue), 0.36)",
        }}
      >
        <BrandLogo />
        <div className="w-px h-5 bg-[var(--surface-panel-border)] mx-1" aria-hidden="true" />

        <SlidingSelector
          variant="nav"
          ariaLabel="Primary navigation"
          value={activeNavValue}
          className="flex items-center gap-1.5"
          options={visibleNavLinks.map((link) => {
            const Icon = link.Icon;
            return {
              value: link.href,
              href: link.href,
              onPointerDown: () => handleNavPointerDown(link.href),
              className:
                "flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full text-xs font-black uppercase tracking-wider transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)]",
              activeClassName: "text-[var(--ink-warm-accent)] font-black",
              inactiveClassName: "text-[var(--ink-dark-muted)] hover:text-[var(--ink-light)]",
              activeStyle: {
                background: "var(--slide-pill-nav-bg)",
                boxShadow: "var(--slide-pill-nav-shadow)",
              },
              label: (
                <>
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{link.label}</span>
                </>
              ),
            };
          })}
        />

        <div className="w-px h-5 bg-[var(--surface-panel-border)] mx-1" aria-hidden="true" />

        {/* Right-hand compact icon cluster */}
        <div className="flex items-center gap-0.5" role="group" aria-label="Controls and account">
          <AudioControl variant="desktop" />

          {isPending ? (
            <span className="w-9 h-9 mx-1 rounded-full bg-[var(--surface-panel-dark)] animate-pulse" aria-hidden="true" />
          ) : session && userAvatar ? (
            <>
              <Link
                href="/profile"
                aria-label="Profile"
                data-tooltip="Profile"
                className="nav-icon-btn"
              >
                <span className="nav-icon-visual" data-avatar="true">
                  <NavAvatarMedallion avatar={userAvatar} />
                </span>
              </Link>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                aria-label={signingOut ? "Signing out" : "Sign out"}
                data-tooltip="Sign out"
                className="nav-icon-btn"
              >
                <span className="nav-icon-visual">
                  {signingOut ? (
                    <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <NavSignOutIcon className="w-[18px] h-[18px]" />
                  )}
                </span>
              </button>
            </>
          ) : (
            <Link
              href="/sign-in"
              aria-label="Sign in"
              data-tooltip="Sign in"
              className="nav-icon-btn"
            >
              <span className="nav-icon-visual">
                <NavSignInIcon className="w-[18px] h-[18px]" />
              </span>
            </Link>
          )}
        </div>
      </div>

      {/* Floating Theme button in the right-hand slot outside the pill */}
      <div className="ml-2">
        <ThemeIconButton />
      </div>
    </div>
  );

  const renderMobileNav = () => (
    <div className="md:hidden w-full max-w-md px-3" ref={containerRef}>
      <div
        data-scrolled={isScrolled ? "true" : "false"}
        data-nav-bar="mobile"
        className={`${isOpen ? "rounded-[22px]" : "rounded-[28px]"} nav-bar-surface nav-bar-mobile ice-surface snow-cap snow-cap-nav border border-[var(--surface-panel-border)]`}
        style={{
          boxShadow: "0 8px 22px rgba(var(--shadow-hue), 0.38)",
        }}
      >
        <div className="flex items-center justify-between px-3.5 py-2.5">
          <BrandLogo />

          <div className="flex items-center gap-0.5">
            <ThemeIconButton />
            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              aria-label={isOpen ? "Close menu" : "Open menu"}
              aria-expanded={isOpen}
              data-tooltip="Menu"
              data-active={isOpen ? "true" : "false"}
              className="nav-icon-btn"
            >
              <span className="nav-icon-visual">
                <NavMenuIcon open={isOpen} className="w-4 h-4" />
              </span>
            </button>
          </div>
        </div>

        <div
          className={`grid transition-[grid-template-rows,opacity,visibility] duration-200 ease-in-out ${
            isOpen ? "grid-rows-[1fr] opacity-100 visible" : "grid-rows-[0fr] opacity-0 invisible"
          }`}
          inert={!isOpen || undefined}
        >
          <div className="overflow-hidden">
            <div className="px-3 pb-3 pt-1 flex flex-col gap-1.5 border-t border-[var(--surface-panel-border)]">
              {visibleNavLinks.map((link) => {
                const Icon = link.Icon;
                const active = isActive(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setIsOpen(false)}
                    className={`min-h-[44px] flex items-center gap-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-colors ${
                      active
                        ? "text-[var(--ink-warm-accent)]"
                        : "text-[var(--ink-light)] hover:bg-[var(--clay-bg-raised)]"
                    }`}
                    style={
                      active
                        ? { background: "var(--slide-pill-nav-bg)" }
                        : undefined
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{link.label}</span>
                  </Link>
                );
              })}

              <AudioControl variant="mobile" />

              {isPending ? (
                <div className="h-11 rounded-xl bg-[var(--surface-panel-dark)] animate-pulse" aria-hidden="true" />
              ) : session && userAvatar ? (
                <div className="flex flex-col gap-1.5 pt-1 border-t border-[var(--surface-panel-border)]">
                  <Link
                    href="/profile"
                    onClick={() => setIsOpen(false)}
                    className="min-h-[44px] flex items-center gap-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider text-[var(--ink-light)] hover:bg-[var(--clay-bg-raised)]"
                  >
                    <NavAvatarMedallion avatar={userAvatar} className="w-6 h-6 shrink-0" />
                    <span className="truncate">{session.user.name || "Profile"}</span>
                  </Link>
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    className="min-h-[44px] flex items-center gap-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider text-[var(--ink-light)] hover:bg-[var(--clay-bg-raised)] disabled:opacity-50"
                  >
                    {signingOut ? (
                      <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    ) : (
                      <NavSignOutIcon className="w-4 h-4 shrink-0" />
                    )}
                    <span>{signingOut ? "Signing out…" : "Sign out"}</span>
                  </button>
                </div>
              ) : (
                <Link
                  href="/sign-in"
                  onClick={() => setIsOpen(false)}
                  className="min-h-[44px] flex items-center justify-center gap-2 px-3 rounded-xl text-xs font-black uppercase tracking-wider bg-[var(--accent-brand)] text-[var(--ink-dark)]"
                >
                  <NavSignInIcon className="w-4 h-4 shrink-0" />
                  <span>Sign in</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className={`fixed inset-0 bg-[var(--surface-backdrop)] ${OVERLAY_Z_CLASSES.nav} md:hidden pointer-events-auto`}
          aria-hidden="true"
        />
      )}

      <header
        className={`fixed top-0 left-0 right-0 ${OVERLAY_Z_CLASSES.nav} px-3 py-2.5 sm:py-3 flex items-start justify-center pointer-events-none`}
      >
        <div className="pointer-events-auto w-full flex justify-center">
          {renderDesktopNav()}
          {renderMobileNav()}
        </div>
      </header>
    </>
  );
}
