"use client";
import { ArrowRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import BrandLogo from "@/components/ui/BrandLogo";

const links = [
  { name: "Photographs", href: "/photos" },
  { name: "Walk", href: "/walk" },
  { name: "Collections", href: "/collections" },
  { name: "Series", href: "/series" },
  { name: "About", href: "/about" },
  { name: "Developers", href: "/developers" },
] as const;
const MOBILE_QUERY = "(max-width: 767px)";
const SCROLL_THRESHOLD = 25;
type HeaderVisualState =
  | "menu-open"
  | "scrolled"
  | "hero-transparent"
  | "default-transparent";
function isActivePath(pathname: string, href: string) {
  return href === "/"
    ? pathname === "/"
    : pathname === href || pathname.startsWith(`${href}/`);
}
function getHeaderVisualState(
  isOpen: boolean,
  isScrolled: boolean,
  pathname: string,
): HeaderVisualState {
  if (isOpen) return "menu-open";
  if (isScrolled) return "scrolled";
  if (pathname === "/") return "hero-transparent";
  return "default-transparent";
}
function getHeaderClasses(state: HeaderVisualState) {
  switch (state) {
    case "menu-open":
      return "border-b border-line bg-paper shadow-xs";
    case "scrolled":
      return "border-b border-line/70 bg-paper/90 backdrop-blur-md shadow-[0_1px_0_0_var(--color-line)]";
    case "hero-transparent":
      return "bg-linear-to-b from-black/60 via-black/20 to-transparent";
    default:
      return "bg-transparent";
  }
}
export default function Navbar() {
  const rawPathname = usePathname();
  const pathname = rawPathname === "/index" ? "/" : rawPathname;
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const isOpen = openedAt === pathname;
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const headerState = getHeaderVisualState(isOpen, isScrolled, pathname);
  const isHeroTransparent = headerState === "hero-transparent";
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > SCROLL_THRESHOLD);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, {
      passive: true,
    });
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);
  useEffect(() => {
    const mediaQuery = window.matchMedia(MOBILE_QUERY);
    const menu = menuRef.current;
    if (!menu) return;
    const syncInert = () => {
      menu.inert = mediaQuery.matches && !isOpen;
    };
    const handleBreakpointChange = (event: MediaQueryListEvent) => {
      if (!event.matches) setOpenedAt(null);
      menu.inert = event.matches && !isOpen;
    };
    syncInert();
    mediaQuery.addEventListener("change", handleBreakpointChange);
    return () => {
      mediaQuery.removeEventListener("change", handleBreakpointChange);
    };
  }, [isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenedAt(null);
      menuButtonRef.current?.focus();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);
  const toggleMenu = () => {
    setOpenedAt((previous) => (previous === pathname ? null : pathname));
  };
  const closeMenu = () => {
    setOpenedAt(null);
  };
  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,box-shadow] duration-300 ease-out motion-reduce:transition-none ${getHeaderClasses(headerState)}`}
    >
      <div className="mx-auto flex h-16 max-w-360 items-center justify-between px-5 sm:px-8 lg:px-12">
        <BrandLogo isHeroTransparent={isHeroTransparent} onClick={closeMenu} />
        <nav aria-label="Main" className="flex items-center">
          <button
            ref={menuButtonRef}
            type="button"
            className={`-mr-2 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full transition-[transform,background-color,color] duration-200 ease-out md:hidden ${
              isHeroTransparent
                ? "text-white hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/50"
                : "text-ink hover:bg-soft"
            }`}
            onClick={toggleMenu}
            aria-expanded={isOpen}
            aria-controls="site-menu"
            aria-label={
              isOpen ? "Close navigation menu" : "Open navigation menu"
            }
          >
            <span
              className="relative flex h-5 w-5 items-center justify-center"
              aria-hidden="true"
            >
              <Menu
                size={20}
                className={`absolute transition-all duration-200 ease-out motion-reduce:transition-none ${
                  isOpen
                    ? "scale-75 opacity-0 rotate-90"
                    : "scale-100 opacity-100 rotate-0"
                }`}
              />
              <X
                size={20}
                className={`absolute transition-all duration-200 ease-out motion-reduce:transition-none ${
                  isOpen
                    ? "scale-100 opacity-100 rotate-0"
                    : "scale-75 opacity-0 -rotate-90"
                }`}
              />
            </span>
          </button>
          <div
            ref={menuRef}
            id="site-menu"
            className={`max-md:fixed max-md:inset-x-0 max-md:top-16 max-md:z-40 max-md:flex max-md:h-[calc(100dvh-4rem)] max-md:flex-col max-md:justify-between max-md:gap-6 max-md:overflow-y-auto max-md:overscroll-contain max-md:bg-paper/97 max-md:px-6 max-md:py-8 max-md:backdrop-blur-2xl max-md:transition-[opacity,transform,visibility] max-md:duration-300 max-md:ease-out max-md:motion-reduce:transition-none sm:max-md:px-8 ${
              isOpen
                ? "max-md:visible max-md:translate-y-0 max-md:opacity-100"
                : "max-md:pointer-events-none max-md:invisible max-md:-translate-y-3 max-md:opacity-0"
            }`}
          >
            <ul className="flex flex-col md:flex-row md:items-center md:gap-7">
              {links.map(({ name, href }, index) => {
                const active = isActivePath(pathname, href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      onClick={closeMenu}
                      style={
                        isOpen
                          ? { transitionDelay: `${index * 40}ms` }
                          : undefined
                      }
                      className={`group relative flex cursor-pointer items-center justify-between py-4 text-base font-medium transition-colors duration-200 motion-reduce:delay-0 motion-reduce:transition-none max-md:border-b max-md:border-line/50 md:inline-flex md:py-1 md:text-[0.6875rem] md:uppercase md:tracking-widest md:duration-150 ${
                        isHeroTransparent
                          ? active
                            ? "text-ink md:text-white"
                            : "text-muted hover:text-ink md:text-white/70 md:hover:text-white"
                          : active
                            ? "text-ink"
                            : "text-muted hover:text-ink"
                      }`}
                    >
                      <span>{name}</span>
                      <span
                        aria-hidden="true"
                        className={`hidden md:block absolute -bottom-1 left-0 h-px rounded-full transition-all duration-200 motion-reduce:transition-none ${
                          isHeroTransparent ? "bg-white/90" : "bg-ink"
                        } ${
                          active
                            ? "w-full opacity-100"
                            : "w-0 opacity-0 group-hover:w-full group-hover:opacity-40"
                        }`}
                      />
                      {active ? (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full bg-ink md:hidden"
                        />
                      ) : (
                        <ArrowRight
                          size={15}
                          aria-hidden="true"
                          className="text-muted/35 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none md:hidden"
                        />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center justify-between border-t border-line/50 pt-5 text-xs font-mono text-faint md:hidden">
              <span>Public Domain Journal</span>
              <a
                href="https://creativecommons.org/publicdomain/zero/1.0/"
                target="_blank"
                rel="noreferrer"
                className="cursor-pointer text-muted transition-colors hover:text-ink"
              >
                CC0 1.0
              </a>
            </div>
          </div>
        </nav>
      </div>
    </header>
  );
}
