"use client";

import Image from "next/image";
import Link from "next/link";
import { PanelRightClose, PanelRightOpen } from "lucide-react";
import { SIDEBAR_ID } from "./Sidebar";
import UserMenu from "./UserMenu";

type TechnicalOfficeNavbarProps = {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
};

export default function TechnicalOfficeNavbar({ sidebarOpen, onToggleSidebar }: TechnicalOfficeNavbarProps) {
  const ToggleIcon = sidebarOpen ? PanelRightClose : PanelRightOpen;
  const toggleLabel = sidebarOpen ? "إغلاق القائمة الجانبية" : "فتح القائمة الجانبية";

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur supports-[backdrop-filter]:bg-surface/75">
      <div className="flex h-16 items-center justify-between gap-4 px-4 md:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-controls={SIDEBAR_ID}
            aria-expanded={sidebarOpen}
            aria-label={toggleLabel}
            title={toggleLabel}
            className="shrink-0 rounded-lg p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          >
            <ToggleIcon size={22} aria-hidden="true" />
          </button>
          <Link href="/" className="flex min-w-0 items-center gap-3 rounded-lg">
            <Image src="/logo.png" alt="" width={40} height={40} className="shrink-0 rounded-full" priority />
            <span className="truncate text-base font-bold text-foreground sm:text-lg">منظومة المكتب الفني</span>
          </Link>
        </div>

        <UserMenu />
      </div>
      <div className="h-0.5 bg-gradient-to-l from-primary via-accent to-primary" aria-hidden="true" />
    </header>
  );
}
