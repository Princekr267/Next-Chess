"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useState, useEffect, useRef } from "react";
import { parseAvatar } from "@/lib/avatar";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";
import { SlidingSelector } from "@/components/ui/SlidingSelector";
import { NAV_OPTIMISTIC_REVERT_MS } from "@/lib/sliding-indicator";

const navLinks = [
  {
    href: "/modes",
    label: "Play",
    icon: "♟",
    description: "Local, Bot, or Friend Duel",
  },
  {
    href: "/friends",
    label: "Friends",
    icon: "🤝",
    description: "Manage friends & duel challenges",
  },
  {
    href: "/history",
    label: "History",
    icon: "📜",
    description: "Review past games & analysis",
  },
];

export function Nav() {
  const router = useRouter();
  const pathname = usePathname();
  const { data: session, isPending } = authClient.useSession();
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [optimisticNav, setOptimisticNav] = useState<{ href: string; fromPath: string } | null>(null);
  const revertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close expanded panel & clear optimistic timer on route change
  useEffect(() => {
    if (revertTimerRef.current) {
      clearTimeout(revertTimerRef.current);
      revertTimerRef.current = null;
    }
    queueMicrotask(() => setIsOpen(false));
  }, [pathname]);

  useEffect(() => {
    return () => {
      if (revertTimerRef.current) {
        clearTimeout(revertTimerRef.current);
        revertTimerRef.current = null;
      }
    };
  }, []);

  // Scroll-compact: shrinks pill background/opacity when scrolled
  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Click-outside closes the expanded panel
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isOpen]);

  // Escape key closes
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [isOpen]);

  // History and Friends links only for signed-in users
  const visibleNavLinks = navLinks.filter(
    (link) => (link.href !== "/history" && link.href !== "/friends") || !!session
  );

  const isActive = (href: string) =>
    pathname === href ||
    pathname.startsWith(href + "/") ||
    pathname.startsWith(href + "?");

  const routeActiveHref = visibleNavLinks.find((link) => isActive(link.href))?.href ?? null;
  const activeNavValue =
    optimisticNav && optimisticNav.fromPath === pathname
      ? optimisticNav.href
      : routeActiveHref;

  const handleNavPointerDown = (href: string) => {
    if (href === activeNavValue) return;
    if (revertTimerRef.current) {
      clearTimeout(revertTimerRef.current);
    }
    setOptimisticNav({ href, fromPath: pathname });
    revertTimerRef.current = setTimeout(() => {
      revertTimerRef.current = null;
      setOptimisticNav(null);
    }, NAV_OPTIMISTIC_REVERT_MS);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await authClient.signOut({
      fetchOptions: {
        onSuccess: () => {
          setIsOpen(false);
          router.push("/sign-in");
          router.refresh();
        },
      },
    });
    setSigningOut(false);
  };

  // ── Brand Logo ─────────────────────────────────────────────────────────────
  const BrandLogo = () => (
    <Link
      href="/"
      onClick={() => setIsOpen(false)}
      className="flex items-center gap-2 group hover:brightness-105 active:scale-95 transition-[filter,transform] shrink-0"
    >
      <span
        className="w-8 h-8 sm:w-9 sm:h-9 rounded-2xl bg-amber-300 flex items-center justify-center text-amber-950 font-black select-none group-hover:rotate-[-6deg] transition-transform duration-200 shrink-0"
        style={{
          boxShadow:
            "4px 4px 10px rgba(0,0,0,0.25), inset -3px -3px 6px rgba(0,0,0,0.15), inset 3px 3px 6px rgba(255,255,255,0.6)",
        }}
        aria-hidden="true"
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 3a2.75 2.75 0 0 0-2.75 2.75c0 1 .55 1.88 1.36 2.35-.72.42-1.26 1.07-1.45 1.85h5.68c-.19-.78-.73-1.43-1.45-1.85A2.74 2.74 0 0 0 14.75 5.75 2.75 2.75 0 0 0 12 3Zm-2.5 8.5-.9 4.5h6.8l-.9-4.5h-5Zm-2.5 6v2.25A1.25 1.25 0 0 0 8.25 21h7.5A1.25 1.25 0 0 0 17 19.75V17.5H7Z" />
        </svg>
      </span>
      <div className="flex items-baseline gap-0.5 leading-none">
        <span className="text-amber-300 font-black text-base sm:text-lg tracking-tight">
          NEXT-
        </span>
        <span className="text-white font-black text-base sm:text-lg tracking-tight">
          CHESS
        </span>
      </div>
    </Link>
  );

  // ── Desktop (md+): always-visible inline pill ──────────────────────────────
  const renderDesktopNav = () => (
    <div
      data-scrolled={isScrolled ? "true" : "false"}
      className="hidden md:flex items-center gap-3 px-4 py-2.5 rounded-full nav-bar-surface ice-surface snow-cap snow-cap-nav"
      style={{
        boxShadow:
          "8px 8px 24px rgba(0,0,0,0.35), inset -5px -5px 12px rgba(0,0,0,0.25), inset 5px 5px 12px rgba(255,255,255,0.06)",
        transition: "background-color 0.25s ease",
      }}
    >
      <BrandLogo />
      <div className="w-px h-5 bg-slate-700/80 mx-1" />

      {/* Nav Links */}
      <SlidingSelector
        variant="nav"
        ariaLabel="Primary navigation"
        value={activeNavValue}
        className="flex items-center gap-1.5"
        options={visibleNavLinks.map((link) => ({
          value: link.href,
          href: link.href,
          onPointerDown: () => handleNavPointerDown(link.href),
          className:
            "flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-black uppercase tracking-wider transition-colors duration-150",
          activeClassName: "text-amber-950 font-black",
          inactiveClassName: "text-slate-300 hover:text-white hover:bg-white/10",
          activeStyle: {
            background: "linear-gradient(145deg, #fde68a 0%, #fcd34d 100%)",
            boxShadow:
              "3px 3px 8px rgba(0,0,0,0.2), inset -2px -2px 5px rgba(0,0,0,0.1), inset 2px 2px 5px rgba(255,255,255,0.6)",
          },
          label: (
            <>
              <span className="text-sm leading-none">{link.icon}</span>
              {link.label}
            </>
          ),
        }))}
      />

      <div className="w-px h-5 bg-slate-700/80 mx-1" />

      {/* Auth Area */}
      {isPending ? (
        <div className="w-24 h-8 rounded-2xl bg-slate-700/50 animate-pulse" />
      ) : session ? (
        <div className="flex items-center gap-2">
          {(() => {
            const avatar = parseAvatar(session.user.image, session.user.name);
            return (
              <Link
                href="/profile"
                className="flex items-center gap-2 px-2.5 py-1 rounded-full hover:brightness-110 active:scale-95 transition-[filter,transform]"
                style={{
                  background: "linear-gradient(145deg, #334155 0%, #1e293b 100%)",
                  boxShadow:
                    "4px 4px 10px rgba(0,0,0,0.25), inset -3px -3px 7px rgba(0,0,0,0.2), inset 3px 3px 7px rgba(255,255,255,0.05)",
                }}
              >
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-black leading-none select-none shrink-0"
                  style={{
                    backgroundColor: avatar.bg,
                    color: avatar.textColor,
                    boxShadow:
                      "2px 2px 6px rgba(0,0,0,0.2), inset -1px -1px 3px rgba(0,0,0,0.15), inset 1px 1px 3px rgba(255,255,255,0.6)",
                  }}
                >
                  {avatar.piece}
                </span>
                <span className="text-xs font-black text-amber-200 max-w-[90px] truncate">
                  {session.user.name}
                </span>
              </Link>
            );
          })()}
          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="camp-btn camp-btn-slate text-xs py-1.5 px-3.5 font-black disabled:opacity-50"
          >
            {signingOut ? "…" : "Sign Out"}
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Link
            href="/sign-in"
            className="camp-btn camp-btn-white text-xs py-1.5 px-4 font-black"
          >
            Sign In
          </Link>
          <Link
            href="/sign-up"
            className="camp-btn camp-btn-yellow text-xs py-1.5 px-4 font-black"
          >
            Sign Up
          </Link>
        </div>
      )}
    </div>
  );

  // ── Mobile (< md): responsive clay bar with smooth drawer ──────────────────
  const renderMobileNav = () => {
    const avatar = session ? parseAvatar(session.user.image, session.user.name) : null;

    return (
      <div className="md:hidden w-full max-w-md px-3" ref={containerRef}>
        <div
          data-scrolled={isScrolled ? "true" : "false"}
          className={`${isOpen ? "rounded-[22px]" : "rounded-[28px]"} nav-bar-surface nav-bar-mobile ice-surface snow-cap snow-cap-nav`}
          style={{
            boxShadow:
              "8px 8px 24px rgba(0,0,0,0.4), inset -4px -4px 10px rgba(0,0,0,0.25), inset 4px 4px 10px rgba(255,255,255,0.06)",
            overflow: "visible",
            transition: "background-color 0.25s ease, border-radius 0.2s ease-in-out",
          }}
        >
          {/* Top header row */}
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <BrandLogo />

            <div className="flex items-center gap-2">
              {/* Quick profile avatar button on mobile */}
              {session && avatar && !isOpen && (
                <Link
                  href="/profile"
                  onClick={() => setIsOpen(false)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-black leading-none select-none shrink-0 hover:brightness-105 active:scale-95 transition-[filter,transform]"
                  style={{
                    backgroundColor: avatar.bg,
                    color: avatar.textColor,
                    boxShadow:
                      "2px 2px 6px rgba(0,0,0,0.25), inset -1px -1px 3px rgba(0,0,0,0.2), inset 1px 1px 3px rgba(255,255,255,0.6)",
                  }}
                  title="Your Profile"
                >
                  {avatar.piece}
                </Link>
              )}

              {/* Hamburger / Close Toggle button */}
              <button
                type="button"
                onClick={() => setIsOpen((prev) => !prev)}
                aria-label={isOpen ? "Close menu" : "Open menu"}
                aria-expanded={isOpen}
                className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-200 hover:brightness-110 active:scale-95 transition-[filter,transform] duration-150"
                style={{
                  background: isOpen
                    ? "linear-gradient(145deg, #fde68a 0%, #fcd34d 100%)"
                    : "rgba(255,255,255,0.09)",
                  boxShadow: isOpen
                    ? "3px 3px 8px rgba(0,0,0,0.2), inset -2px -2px 5px rgba(0,0,0,0.1), inset 2px 2px 5px rgba(255,255,255,0.5)"
                    : "2px 2px 6px rgba(0,0,0,0.15)",
                  color: isOpen ? "#78350f" : undefined,
                }}
              >
                <svg
                  className={`w-4 h-4 transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.5}
                  viewBox="0 0 24 24"
                >
                  {isOpen ? (
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  ) : (
                    <>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h16M4 17h16" />
                    </>
                  )}
                </svg>
              </button>
            </div>
          </div>

          {/* Expanded mobile panel */}
          <div
            className={`grid transition-[grid-template-rows,opacity,visibility] duration-200 ease-in-out ${
              isOpen ? "grid-rows-[1fr] opacity-100 visible" : "grid-rows-[0fr] opacity-0 invisible"
            }`}
            aria-hidden={!isOpen}
          >
            <div className="overflow-hidden">
                <div className="px-3 pb-3.5 pt-1 flex flex-col gap-2">
                  <div className="h-px bg-slate-700/60 my-1" />

                  {/* Navigation links */}
                  <div className="flex flex-col gap-1.5">
                    {visibleNavLinks.map((link) => (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={() => setIsOpen(false)}
                        className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-150 ${
                          isActive(link.href)
                            ? "text-amber-950 font-black"
                            : "text-slate-200 hover:text-white hover:bg-white/10"
                        }`}
                        style={
                          isActive(link.href)
                            ? {
                                background:
                                  "linear-gradient(145deg, #fde68a 0%, #fcd34d 100%)",
                                boxShadow:
                                  "3px 3px 8px rgba(0,0,0,0.2), inset -2px -2px 5px rgba(0,0,0,0.1), inset 2px 2px 5px rgba(255,255,255,0.6)",
                              }
                            : {
                                background: "rgba(255,255,255,0.04)",
                              }
                        }
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-base leading-none">{link.icon}</span>
                          <div className="flex flex-col text-left">
                            <span>{link.label}</span>
                            <span className="text-[10px] font-normal lowercase tracking-normal opacity-70">
                              {link.description}
                            </span>
                          </div>
                        </div>
                        {isActive(link.href) && (
                          <span className="w-2 h-2 rounded-full bg-amber-950" />
                        )}
                      </Link>
                    ))}

                    {/* Profile link for mobile */}
                    {session && (
                      <Link
                        href="/profile"
                        onClick={() => setIsOpen(false)}
                        className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-150 ${
                          isActive("/profile")
                            ? "text-amber-950 font-black"
                            : "text-slate-200 hover:text-white hover:bg-white/10"
                        }`}
                        style={
                          isActive("/profile")
                            ? {
                                background:
                                  "linear-gradient(145deg, #fde68a 0%, #fcd34d 100%)",
                                boxShadow:
                                  "3px 3px 8px rgba(0,0,0,0.2), inset -2px -2px 5px rgba(0,0,0,0.1), inset 2px 2px 5px rgba(255,255,255,0.6)",
                              }
                            : {
                                background: "rgba(255,255,255,0.04)",
                              }
                        }
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-base leading-none">👤</span>
                          <div className="flex flex-col text-left">
                            <span>My Profile</span>
                            <span className="text-[10px] font-normal lowercase tracking-normal opacity-70">
                              Stats, rating & achievements
                            </span>
                          </div>
                        </div>
                        {isActive("/profile") && (
                          <span className="w-2 h-2 rounded-full bg-amber-950" />
                        )}
                      </Link>
                    )}
                  </div>

                  {/* Divider */}
                  <div className="h-px bg-slate-700/60 my-1" />

                  {/* Mobile Auth Area */}
                  {isPending ? (
                    <div className="w-full h-9 rounded-xl bg-slate-700/50 animate-pulse" />
                  ) : session ? (
                    <div className="flex flex-col gap-2">
                      <div
                        className="flex items-center justify-between px-3 py-2 rounded-xl"
                        style={{
                          background: "rgba(255,255,255,0.05)",
                          border: "1px solid rgba(255,255,255,0.06)",
                        }}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {avatar && (
                            <span
                              className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0"
                              style={{
                                backgroundColor: avatar.bg,
                                color: avatar.textColor,
                                boxShadow:
                                  "2px 2px 5px rgba(0,0,0,0.25), inset 1px 1px 2px rgba(255,255,255,0.5)",
                              }}
                            >
                              {avatar.piece}
                            </span>
                          )}
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-black text-amber-200 truncate">
                              {session.user.name}
                            </span>
                            <span className="text-[10px] text-slate-400 truncate">
                              {session.user.email}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={signingOut}
                        onClick={handleSignOut}
                        className="camp-btn camp-btn-slate w-full py-2.5 text-xs font-black disabled:opacity-50"
                      >
                        {signingOut ? "Signing out…" : "Sign Out"}
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Link
                        href="/sign-in"
                        onClick={() => setIsOpen(false)}
                        className="camp-btn camp-btn-white py-2 text-xs font-black text-center"
                      >
                        Sign In
                      </Link>
                      <Link
                        href="/sign-up"
                        onClick={() => setIsOpen(false)}
                        className="camp-btn camp-btn-yellow py-2 text-xs font-black text-center"
                      >
                        Sign Up
                      </Link>
                    </div>
                  )}
                </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Mobile backdrop overlay */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className={`fixed inset-0 bg-black/60 backdrop-blur-[2px] ${OVERLAY_Z_CLASSES.nav} md:hidden pointer-events-auto animate-in fade-in duration-150 motion-reduce:animate-none`}
        />
      )}

      <header className={`fixed top-0 left-0 right-0 ${OVERLAY_Z_CLASSES.nav} px-3 py-2.5 sm:py-3 flex items-start justify-center pointer-events-none`}>
        <div className="pointer-events-auto w-full flex justify-center">
          {renderDesktopNav()}
          {renderMobileNav()}
        </div>
      </header>
    </>
  );
}