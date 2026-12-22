"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useAppSelector } from "@/rtk/hooks";
import { isActive, NAV_ITEMS } from "./navigation";

type SidebarProps = {
  /** Wide screens: shown beside the page, or hidden completely. */
  desktopOpen: boolean;
  /** Small screens: a drawer over the page. */
  mobileOpen: boolean;
  onMobileClose: () => void;
};

export const SIDEBAR_ID = "app-sidebar";

/** The app's navigation (on the start side, i.e. the right in RTL). */
export default function Sidebar({ desktopOpen, mobileOpen, onMobileClose }: SidebarProps) {
  const pathname = usePathname() ?? "/";
  const isAdmin = useAppSelector((state) => state.auth.role === "Admin");
  const [materialsOpen, setMaterialsOpen] = useState(false);

  const materialsGroup = NAV_ITEMS.find((item) => "children" in item);
  const materialsActive =
    materialsGroup && "children" in materialsGroup
      ? materialsGroup.children.some((item) => isActive(item.href, pathname))
      : false;

  useEffect(() => {
    if (materialsActive) setMaterialsOpen(true);
  }, [materialsActive]);

  // Esc closes the drawer.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onMobileClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen, onMobileClose]);

  return (
    <>
      {/* Small screens: the backdrop behind the drawer. */}
      {mobileOpen && (
        <div aria-hidden="true" className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={onMobileClose} />
      )}

      <aside
        id={SIDEBAR_ID}
        aria-label="القائمة الرئيسية"
        className={cn(
          "fixed inset-y-0 start-0 z-50 flex w-72 flex-col border-e border-border bg-surface shadow-xl transition-transform duration-200",
          "lg:sticky lg:top-[calc(4rem+2px)] lg:z-20 lg:h-[calc(100vh-4rem-2px)] lg:w-64 lg:shrink-0 lg:shadow-none",
          mobileOpen ? "visible translate-x-0" : "invisible translate-x-full lg:visible lg:translate-x-0",
          desktopOpen ? "lg:flex" : "lg:hidden"
        )}
      >
        {/* Small screens: the drawer's own header with a close button. */}
        <div className="flex h-16 items-center justify-between border-b border-border px-4 lg:hidden">
          <span className="font-bold text-foreground">القائمة</span>
          <button
            type="button"
            onClick={onMobileClose}
            aria-label="إغلاق القائمة"
            className="rounded-lg p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <nav className="scrollbar-hide flex-1 overflow-y-auto p-3">
          <ul className="space-y-1">
            {NAV_ITEMS.filter((item) => isAdmin || !("adminOnly" in item && item.adminOnly)).map((item) => {
              const Icon = item.icon;
              if ("children" in item) {
                return (
                  <li key={item.title}>
                    <button
                      type="button"
                      aria-expanded={materialsOpen}
                      aria-controls="materials-submenu"
                      onClick={() => setMaterialsOpen((open) => !open)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors justify-between",
                        materialsActive
                          ? "bg-primary/10 text-primary-text"
                          : "text-foreground hover:bg-surface-muted hover:text-primary-text"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                        <span className="flex-1">{item.title}</span>
                      </div>
                      <ChevronDown
                        size={16}
                        aria-hidden="true"
                        className={cn("transition-transform", materialsOpen && "rotate-180")}
                      />
                    </button>
                    <ul
                      id="materials-submenu"
                      hidden={!materialsOpen}
                      className="ms-5 mt-1 space-y-1 border-s border-border ps-3"
                    >
                      {item.children.map((child) => {
                        const ChildIcon = child.icon;
                        const childActive = isActive(child.href, pathname);
                        return (
                          <li key={child.href}>
                            <Link
                              href={child.href}
                              onClick={onMobileClose}
                              aria-current={childActive ? "page" : undefined}
                              className={cn(
                                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors",
                                childActive
                                  ? "bg-primary text-white shadow-sm"
                                  : "text-foreground hover:bg-surface-muted hover:text-primary-text"
                              )}
                            >
                              <ChildIcon size={18} strokeWidth={1.75} aria-hidden="true" />
                              {child.title}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              }
              const active = isActive(item.href, pathname);
              return (
                <li key={item.title}>
                  <Link
                    href={item.href}
                    onClick={onMobileClose}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors",
                      active
                        ? "bg-primary text-white shadow-sm"
                        : "text-foreground hover:bg-surface-muted hover:text-primary-text"
                    )}
                  >
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                    {item.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>
    </>
  );
}
