"use client";

import { useCallback, useState, type ReactNode } from "react";
import { useDesktopSidebar, useIsWideScreen } from "@/lib/sidebar";
import Breadcrumbs from "./Breadcrumbs";
import Sidebar from "./Sidebar";
import TechnicalOfficeNavbar from "./TechnicalOfficeNavbar";

export default function TechnicalOfficeShell({ children }: { children: ReactNode }) {
  const desktop = useDesktopSidebar();
  const wide = useIsWideScreen();
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeMobile = useCallback(() => setMobileOpen(false), []);

  // One button: hides / shows the sidebar on wide screens, opens / closes the drawer on small ones.
  const sidebarOpen = wide ? desktop.open : mobileOpen;
  const toggleSidebar = () => (wide ? desktop.toggle() : setMobileOpen((open) => !open));

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <TechnicalOfficeNavbar sidebarOpen={sidebarOpen} onToggleSidebar={toggleSidebar} />
      <div className="flex flex-1">
        <Sidebar desktopOpen={desktop.open} mobileOpen={!wide && mobileOpen} onMobileClose={closeMobile} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Breadcrumbs />
          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>
    </div>
  );
}
