"use client";

import { useSyncExternalStore } from "react";

/** Whether the sidebar is shown on wide screens (remembered per browser; default: shown). */
export const SIDEBAR_STORAGE_KEY = "technical-office.sidebar";
const SIDEBAR_EVENT = "technical-office:sidebar-change";

function getSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) !== "closed";
  } catch {
    return true;
  }
}

function getServerSnapshot(): boolean {
  return true;
}

function subscribe(callback: () => void) {
  window.addEventListener(SIDEBAR_EVENT, callback);
  return () => window.removeEventListener(SIDEBAR_EVENT, callback);
}

function setSidebarOpen(open: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, open ? "open" : "closed");
  } catch {
    // ignore: the choice just won't be remembered
  }
  window.dispatchEvent(new Event(SIDEBAR_EVENT));
}

/** Wide screens (Tailwind `xl`): the sidebar sits beside the page; below that it is a drawer, so the page keeps the full width. */
const WIDE_QUERY = "(min-width: 1280px)";

function subscribeWide(callback: () => void) {
  const media = window.matchMedia(WIDE_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

/** True on wide screens (the static HTML assumes wide, then the client corrects it). */
export function useIsWideScreen() {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches, () => true);
}

/** The wide-screen sidebar state (open / closed), shared by the toggle button and the sidebar. */
export function useDesktopSidebar() {
  const open = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return { open, toggle: () => setSidebarOpen(!open) };
}
