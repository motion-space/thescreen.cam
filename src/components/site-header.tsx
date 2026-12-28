"use client";

import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  localeLabels,
  localePreferenceCookieName,
  localizedPath,
  supportedLocales,
} from "../lib/i18n";
import type { Locale } from "../lib/i18n";
import type { HeaderCopy } from "../lib/translations";
import { applyTheme, getDocumentTheme, themeStorageKey } from "../lib/theme";
import { ViewfinderCursor } from "./site-effects";
import { BetaTag, storeUrl, usePlatform } from "./store-buttons";
import { getStoreCopy } from "../lib/store-copy";

type SiteHeaderProps = {
  copy: HeaderCopy;
  currentPath?: string;
  languagePath?: string;
  languageLabel: string;
  locale: Locale;
};

type MobilePanel = "main" | "language";

export function SiteHeader({
  copy,
  currentPath = "/",
  languagePath = currentPath,
  languageLabel,
  locale,
}: SiteHeaderProps) {
  const navRef = useRef<HTMLElement>(null);
  const openRafRef = useRef(0);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMobileMenuPresent, setIsMobileMenuPresent] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>("main");
  const navLinks = [
    { label: copy.nav.docs, href: localizedPath(locale, "/docs"), path: "/docs" },
    { label: copy.nav.cursors, href: localizedPath(locale, "/cursors"), path: "/cursors" },
    { label: copy.nav.changelog, href: localizedPath(locale, "/changelog"), path: "/changelog" },
    { label: copy.nav.support, href: localizedPath(locale, "/support"), path: "/support" },
  ];
  const currentLanguageLabel = localeLabels[locale];
  const platform = usePlatform();
  const storeCopy = getStoreCopy(locale);
  const [isOverMedia, setIsOverMedia] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const handleOverMedia = (event: Event) =>
      setIsOverMedia(Boolean((event as CustomEvent<boolean>).detail));
    setIsOverMedia(Boolean((window as Window & { __scOverMedia?: boolean }).__scOverMedia));
    window.addEventListener("sc:over-media", handleOverMedia);
    return () => window.removeEventListener("sc:over-media", handleOverMedia);
  }, []);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    let scrolled = window.scrollY > 8;
    nav.classList.toggle("is-scrolled", scrolled);

    // Pre-compile the compositor's backdrop-filter pipeline during initial mount
    // before scrolling starts, avoiding a first-scroll GPU render-pass stall.
    let warmRaf1 = 0;
    let warmRaf2 = 0;
    if (!scrolled) {
      nav.dataset.backdropWarm = "true";
      warmRaf1 = requestAnimationFrame(() => {
        warmRaf2 = requestAnimationFrame(() => {
          delete nav.dataset.backdropWarm;
        });
      });
    }

    const handleScroll = () => {
      const next = window.scrollY > 8;
      if (next !== scrolled) {
        scrolled = next;
        delete nav.dataset.backdropWarm;
        nav.classList.toggle("is-scrolled", next);
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      cancelAnimationFrame(warmRaf1);
      cancelAnimationFrame(warmRaf2);
      delete nav.dataset.backdropWarm;
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  useEffect(() => {
    if (!isMobileMenuPresent || isMobileMenuOpen) return;
    const timeout = window.setTimeout(
      () => setIsMobileMenuPresent(false),
      reducedMotion ? 100 : 340,
    );
    return () => window.clearTimeout(timeout);
  }, [isMobileMenuOpen, isMobileMenuPresent, reducedMotion]);

  useEffect(() => {
    return () => cancelAnimationFrame(openRafRef.current);
  }, []);

  useEffect(() => {
    if (!isMobileMenuPresent) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMobileMenuOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileMenuPresent]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setIsMobileMenuOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const toggleMobileMenu = () => {
    cancelAnimationFrame(openRafRef.current);
    if (isMobileMenuOpen) {
      setIsMobileMenuOpen(false);
      return;
    }

    setMobilePanel("main");
    setIsMobileMenuPresent(true);
    openRafRef.current = requestAnimationFrame(() => {
      setIsMobileMenuOpen(true);
    });
  };

  const closeMobileMenu = () => {
    cancelAnimationFrame(openRafRef.current);
    setIsMobileMenuOpen(false);
  };

  const showLanguageMenu = () => {
    setMobilePanel("language");
  };

  const showMainMenu = () => {
    setMobilePanel("main");
  };

  const rememberLocale = (nextLocale: Locale) => {
    try {
      window.localStorage.setItem("screenCamLocale", nextLocale);
    } catch {
      // Continue navigation when storage is unavailable.
    }

    const maxAge = 60 * 60 * 24 * 365;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${localePreferenceCookieName}=${encodeURIComponent(nextLocale)}; Max-Age=${maxAge}; Path=/; SameSite=Lax${secure}`;
  };

  const easeOutExpo = "cubic-bezier(0.16, 1, 0.3, 1)";

  return (
    <>
      <ViewfinderCursor />

      <nav
        ref={navRef}
        className={`site-bar ${isMobileMenuPresent ? "is-menu-open" : ""} ${isOverMedia && !isMobileMenuPresent ? "theme-dark over-media" : ""}`}
        aria-label={copy.primaryNavigationAria}
      >
        <div className="site-bar-inner">
          <div className="flex items-center gap-5">
            <a
              href={localizedPath(locale, "/")}
              className="flex cursor-pointer items-center gap-2.5 transition-transform duration-150 active:scale-[0.97]"
              aria-label={copy.homeAria}
            >
              <img
                src="/icon-192.png"
                alt={copy.logoAlt}
                className="h-8 w-8 rounded-[8px] shadow-[0_2px_10px_rgba(0,0,0,0.2)]"
              />
              <span className="hidden text-[15px] font-semibold tracking-[-0.02em] text-foreground sm:inline">ScreenCam</span>
            </a>
          </div>

          <div className="absolute left-1/2 hidden -translate-x-1/2 items-center md:flex">
            {navLinks.map((item) => {
              const isActive = currentPath === item.path;

              return (
                <a
                  key={item.label}
                  href={item.href}
                  className="site-nav-link"
                  aria-current={isActive ? "page" : undefined}
                >
                  {item.label}
                </a>
              );
            })}

            <label className="sr-only" htmlFor="site-language">
              {languageLabel}
            </label>
            <div className="site-nav-link relative inline-flex w-fit items-center gap-1 focus-within:text-foreground">
              <span aria-hidden="true" className="text-current">
                {currentLanguageLabel}
              </span>
              <ChevronDown className="pointer-events-none h-3.5 w-3.5 opacity-70" aria-hidden="true" />
              <select
                id="site-language"
                aria-label={languageLabel}
                value={localizedPath(locale, languagePath)}
                onChange={(event) => {
                  const nextLocale = event.currentTarget.selectedOptions[0]?.dataset.locale;
                  if (nextLocale && supportedLocales.includes(nextLocale as Locale)) {
                    rememberLocale(nextLocale as Locale);
                  }
                  window.location.href = event.currentTarget.value;
                }}
                className="absolute inset-0 h-full w-full cursor-pointer appearance-none border-0 bg-transparent p-0 text-sm opacity-0 outline-none"
              >
                {supportedLocales.map((language) => (
                  <option key={language} value={localizedPath(language, languagePath)} data-locale={language}>
                    {localeLabels[language]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle label={copy.themeToggleAria} />

            <a
              href={storeUrl(platform)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary store-beta-host group relative hidden !h-9 !px-4 md:inline-flex"
            >
              {platform === "windows" ? storeCopy.microsoftStore : copy.appStore}
              {platform === "windows" && <BetaTag locale={locale} align="end" />}
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </a>

            <button
              type="button"
              className="icon-button text-foreground transition-transform duration-150 active:scale-[0.94] md:hidden"
              aria-label={isMobileMenuOpen ? copy.closeMenuAria : copy.menuAria}
              aria-expanded={isMobileMenuOpen}
              aria-controls="site-mobile-menu"
              title={isMobileMenuOpen ? copy.closeMenuAria : copy.menuAria}
              onClick={toggleMobileMenu}
            >
              <span className="relative h-4 w-5" aria-hidden="true">
                <span
                  className="absolute left-0 top-0 h-px w-5 bg-current"
                  style={{
                    transform: isMobileMenuOpen ? "translateY(7.5px) rotate(45deg)" : "translateY(0) rotate(0deg)",
                    transition: reducedMotion ? "none" : `transform 240ms ${easeOutExpo}`,
                  }}
                />
                <span
                  className="absolute left-0 top-1/2 h-px w-5 -translate-y-1/2 bg-current"
                  style={{
                    opacity: isMobileMenuOpen ? 0 : 1,
                    transform: `scaleX(${isMobileMenuOpen ? 0.35 : 1})`,
                    transition: reducedMotion ? "none" : `opacity 180ms ${easeOutExpo}, transform 180ms ${easeOutExpo}`,
                  }}
                />
                <span
                  className="absolute bottom-0 left-0 h-px w-5 bg-current"
                  style={{
                    transform: isMobileMenuOpen ? "translateY(-7.5px) rotate(-45deg)" : "translateY(0) rotate(0deg)",
                    transition: reducedMotion ? "none" : `transform 240ms ${easeOutExpo}`,
                  }}
                />
              </span>
            </button>
          </div>
        </div>
      </nav>

      {isMobileMenuPresent && (
        <div
          className="site-mobile-overlay fixed inset-0 z-[70] md:hidden"
          style={{
            opacity: isMobileMenuOpen ? 1 : 0,
            pointerEvents: isMobileMenuOpen ? "auto" : "none",
            transition: `opacity ${reducedMotion ? 100 : 220}ms ease`,
          }}
        >
          <button
            type="button"
            className="absolute inset-0 bg-[var(--overlay)] backdrop-blur-sm"
            aria-label={copy.closeMenuAria}
            onClick={closeMobileMenu}
          />

          <div
            className="site-mobile-menu absolute inset-x-0 top-16 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-b border-rule bg-background"
            id="site-mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label={copy.primaryNavigationAria}
            style={{
              opacity: isMobileMenuOpen ? 1 : 0,
              transform: reducedMotion
                ? "none"
                : `translate3d(0, ${isMobileMenuOpen ? 0 : -16}px, 0)`,
              transition: reducedMotion
                ? "opacity 100ms ease"
                : `opacity 340ms ${easeOutExpo}, transform 340ms ${easeOutExpo}`,
            }}
          >
            <div className="mx-auto w-full max-w-7xl px-5 pb-5 pt-1">
              <div
                className="relative overflow-hidden"
                style={{
                  height: (mobilePanel === "main" ? navLinks.length + 2 : supportedLocales.length + 1) * 56,
                  transition: reducedMotion ? "none" : `height 320ms ${easeOutExpo}`,
                }}
              >
                <div
                  className="absolute inset-x-0 top-0"
                  aria-hidden={mobilePanel !== "main"}
                  style={{
                    opacity: mobilePanel === "main" ? 1 : 0,
                    pointerEvents: mobilePanel === "main" ? "auto" : "none",
                    transform: reducedMotion
                      ? "none"
                      : `translate3d(${mobilePanel === "main" ? "0%" : "-100%"}, 0, 0)`,
                    transition: reducedMotion
                      ? "opacity 100ms ease"
                      : `transform 320ms ${easeOutExpo}, opacity 320ms ${easeOutExpo}`,
                  }}
                >
                  {navLinks.map((item) => (
                    <a
                      key={item.label}
                      href={item.href}
                      tabIndex={mobilePanel === "main" ? undefined : -1}
                      onClick={closeMobileMenu}
                      className="flex h-14 items-center justify-between border-t border-border first:border-t-0 py-4 text-base font-medium text-foreground"
                    >
                      <span>{item.label}</span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    </a>
                  ))}

                  <button
                    type="button"
                    tabIndex={mobilePanel === "main" ? undefined : -1}
                    onClick={showLanguageMenu}
                    className="flex h-14 w-full items-center justify-between border-t border-border first:border-t-0 py-4 text-left text-base font-medium text-foreground"
                  >
                    <span>{languageLabel}</span>
                    <span className="flex items-center gap-2 text-sm font-normal text-muted-foreground">
                      {localeLabels[locale]}
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </button>

                  <a
                    href={storeUrl(platform)}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={mobilePanel === "main" ? undefined : -1}
                    onClick={closeMobileMenu}
                    className="flex h-14 items-center justify-between border-t border-border first:border-t-0 py-4 text-base font-medium text-foreground"
                  >
                    <span className="flex items-center gap-2">
                      {platform === "windows" ? storeCopy.microsoftStore : copy.appStore}
                      {platform === "windows" && <span className="store-beta">{storeCopy.beta}</span>}
                    </span>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  </a>
                </div>

                <div
                  className="absolute inset-x-0 top-0"
                  aria-hidden={mobilePanel !== "language"}
                  style={{
                    opacity: mobilePanel === "language" ? 1 : 0,
                    pointerEvents: mobilePanel === "language" ? "auto" : "none",
                    transform: reducedMotion
                      ? "none"
                      : `translate3d(${mobilePanel === "language" ? "0%" : "100%"}, 0, 0)`,
                    transition: reducedMotion
                      ? "opacity 100ms ease"
                      : `transform 320ms ${easeOutExpo}, opacity 320ms ${easeOutExpo}`,
                  }}
                >
                  <button
                    type="button"
                    tabIndex={mobilePanel === "language" ? undefined : -1}
                    onClick={showMainMenu}
                    className="flex h-14 w-full items-center gap-3 border-t border-border first:border-t-0 py-4 text-left text-base font-medium text-foreground"
                    aria-label={copy.backToMenuAria}
                  >
                    <ChevronLeft className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    {languageLabel}
                  </button>

                  {supportedLocales.map((language) => (
                    <a
                      key={language}
                      href={localizedPath(language, currentPath)}
                      aria-current={language === locale ? "page" : undefined}
                      tabIndex={mobilePanel === "language" ? undefined : -1}
                      onClick={() => {
                        rememberLocale(language);
                        closeMobileMenu();
                      }}
                      className={`flex h-14 items-center justify-between border-t border-border first:border-t-0 py-4 text-base font-medium transition-colors ${
                        language === locale ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span>{localeLabels[language]}</span>
                      {language === locale && (
                        <Check className="h-4 w-4 text-foreground" aria-hidden="true" />
                      )}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ThemeToggle({ label }: { label: string }) {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (event: MediaQueryListEvent) => {
      let stored: string | null = null;
      try {
        stored = window.localStorage.getItem(themeStorageKey);
      } catch {
        stored = null;
      }
      if (stored === "light" || stored === "dark") return;
      document.documentElement.classList.toggle("dark", event.matches);
      document.documentElement.style.colorScheme = event.matches ? "dark" : "light";
    };
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  return (
    <button
      type="button"
      className="icon-button theme-toggle"
      aria-label={label}
      title={label}
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        applyTheme(getDocumentTheme() === "dark" ? "light" : "dark", {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        });
      }}
    >
      <Moon className="theme-icon-moon h-[17px] w-[17px]" strokeWidth={1.8} aria-hidden="true" />
      <Sun className="theme-icon-sun h-[17px] w-[17px]" strokeWidth={1.8} aria-hidden="true" />
    </button>
  );
}
