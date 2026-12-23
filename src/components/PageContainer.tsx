import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** The page width and side spaces shared by every page and the breadcrumbs: narrow side spaces until large screens. */
export const PAGE_CONTAINER = "mx-auto w-full max-w-7xl px-3 sm:px-4 2xl:px-6";

export default function PageContainer({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn(PAGE_CONTAINER, "py-5 2xl:py-8", className)}>{children}</div>;
}
