"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, Moon, Search, Sun, X } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { SpotlightSearch } from "@/components/SpotlightSearch";
import { JoinClubModal } from "@/components/JoinClubModal";

const navItems = [
  { href: "/nabiz", label: "Nabız", code: "01" },
  { href: "/atolye", label: "Atölye", code: "02" },
  { href: "/dizin", label: "Dizin", code: "03" },
  { href: "/kulup", label: "Kulüp", code: "04" },
];

export function Header() {
  const pathname = usePathname();
  const { theme, toggleTheme, mounted } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [joinModalOpen, setJoinModalOpen] = useState(false);

  const handleJoinClick = () => {
    setMobileMenuOpen(false);
    const target = document.getElementById("haftalik-z-raporu");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      window.dispatchEvent(new CustomEvent("superzeka:focus-newsletter"));
    } else {
      setJoinModalOpen(true);
    }
  };

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSpotlightOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--grid-line)] bg-[var(--bg-canvas)]/92 backdrop-blur-md transition-colors duration-200">
        <div className="mx-auto flex h-15 max-w-7xl items-stretch justify-between border-x border-[var(--grid-line)]">
          {/* Sol: Minimal Swiss Tipografik Logo */}
          <Link
            href="/"
            className="group flex items-center gap-3 border-r border-[var(--grid-line)] px-4 sm:px-6 focus:outline-none hover:bg-[var(--bg-hover)] transition-colors"
            onClick={() => setMobileMenuOpen(false)}
          >
            <span className="h-2.5 w-2.5 bg-[var(--accent)] transition-transform duration-200 group-hover:rotate-45" />
            <span className="font-display text-[17px] font-bold tracking-[-0.04em] text-[var(--text-primary)]">
              SüperZeka
              <span className="font-mono text-[13px] font-semibold tracking-normal text-[var(--accent)]">
                .club
              </span>
            </span>
          </Link>

          {/* Orta: 4 Ana Sütun (Mimari Çizgilerle Ayrılmış) */}
          <nav
            className="hidden md:flex items-stretch divide-x divide-[var(--grid-line)] border-r border-[var(--grid-line)]"
            aria-label="Ana gezinme"
          >
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative flex items-center gap-2 px-5 lg:px-7 text-xs font-semibold uppercase tracking-[0.12em] transition-colors ${
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {item.code}
                  </span>
                  <span>{item.label}</span>
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Sağ: Ctrl+K Spotlight + Tema + Kulübe Katıl */}
          <div className="flex items-stretch divide-x divide-[var(--grid-line)]">
            {/* Spotlight Trigger */}
            <button
              type="button"
              onClick={() => setSpotlightOpen(true)}
              className="flex items-center gap-2.5 px-3.5 sm:px-4 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              aria-label="Hızlı arama (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span className="hidden lg:inline font-mono text-[11px]">Ara</span>
              <kbd className="hidden sm:inline-flex items-center border border-[var(--grid-line)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                Ctrl+K
              </kbd>
            </button>

            {/* Tema Anahtarı */}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex w-12 items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              aria-label={
                theme === "dark" ? "Aydınlık arşiv kağıdı moduna geç" : "Obsidian koyu moda geç"
              }
              title={theme === "dark" ? "Arşiv Kağıdı (Aydınlık)" : "Saf Obsidian (Koyu)"}
            >
              {mounted ? (
                theme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )
              ) : (
                <Moon className="h-4 w-4 opacity-50" />
              )}
            </button>

            {/* Kulübe Katıl */}
            <button
              type="button"
              onClick={handleJoinClick}
              className="hidden sm:flex items-center bg-[var(--text-primary)] px-5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--bg-canvas)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
            >
              Kulübe Katıl
            </button>

            {/* Mobil Menü */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="flex w-12 items-center justify-center text-[var(--text-primary)] md:hidden cursor-pointer"
              aria-label="Menüyü aç/kapat"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobil Çekmece */}
        {mobileMenuOpen && (
          <div className="border-t border-[var(--grid-line)] bg-[var(--bg-canvas)] md:hidden animate-content-fade">
            <nav className="divide-y divide-[var(--grid-line)]">
              {navItems.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between px-5 py-3.5 text-sm font-semibold ${
                      active
                        ? "bg-[var(--bg-surface)] text-[var(--accent)]"
                        : "text-[var(--text-primary)]"
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      {item.code}
                    </span>
                  </Link>
                );
              })}
            </nav>
            <div className="grid grid-cols-2 divide-x divide-[var(--grid-line)] border-t border-[var(--grid-line)]">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSpotlightOpen(true);
                }}
                className="flex items-center justify-center gap-2 py-3 font-mono text-xs uppercase text-[var(--text-primary)] cursor-pointer"
              >
                <Search className="h-3.5 w-3.5 text-[var(--accent)]" />
                Ara
              </button>
              <button
                type="button"
                onClick={handleJoinClick}
                className="bg-[var(--text-primary)] py-3 font-mono text-xs font-semibold uppercase text-[var(--bg-canvas)] cursor-pointer"
              >
                Kulübe Katıl
              </button>
            </div>
          </div>
        )}
      </header>

      <SpotlightSearch open={spotlightOpen} onClose={() => setSpotlightOpen(false)} />
      <JoinClubModal open={joinModalOpen} onClose={() => setJoinModalOpen(false)} />
    </>
  );
}
