"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { cn } from "@/lib/cn";
import { LOOKUPS } from "@/lib/lookups";
import { PAGE_CONTAINER } from "./PageContainer";

/** Arabic labels for route segments (static, so there is no flicker). Lookup labels come from `LOOKUPS`. */
const SEGMENT_LABELS: Record<string, string> = {
  ...Object.fromEntries(LOOKUPS.map((lookup) => [lookup.resource, lookup.title])),
  companies: "الشركات",
  projects: "المشاريع",
  "company-materials": "خامات الشركات",
  "project-materials": "خامات المشاريع",
  contracts: "العقود",
  letters: "الجوابات",
  delegations: "تفاويض",
  minutes: "المحاضر",
  advances: "السلف",
  statements: "المستخلصات",
  "registration-requests": "طلبات التسجيل",
  "materials-hub": "الخامات",
  // UI drafts (not connected to the backend yet)
  "contract-report": "تقارير العقود",
  "projects-reports": "تقارير المشاريع",
  quotations: "المقايسات",
};

type Crumb = { label: string; href: string };

/** Segments without a label (e.g. `data`, which has no page of its own) get no crumb. */
function buildCrumbs(pathname: string): Crumb[] {
  const segments = pathname.split("/").filter(Boolean);
  const crumbs: Crumb[] = [{ label: "الرئيسية", href: "/" }];
  let href = "";
  for (const segment of segments) {
    href += `/${segment}`;
    const label = SEGMENT_LABELS[segment];
    if (label) crumbs.push({ label, href: `${href}/` });
  }
  return crumbs;
}

/** Breadcrumb row for inner pages (hidden on the home page). */
export default function Breadcrumbs() {
  const pathname = usePathname() ?? "/";
  const crumbs = buildCrumbs(pathname);
  if (crumbs.length < 2) return null;

  return (
    <nav aria-label="مسار التنقل" className="border-b border-border bg-surface-muted/60">
      <ol className={cn(PAGE_CONTAINER, "flex flex-wrap items-center gap-2 py-2.5 text-sm")}>
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;
          return (
            <Fragment key={crumb.href}>
              {index > 0 && (
                <li aria-hidden="true" className="text-muted-foreground/60">
                  /
                </li>
              )}
              <li>
                {isLast ? (
                  <span aria-current="page" className="font-semibold text-foreground">
                    {crumb.label}
                  </span>
                ) : (
                  <Link href={crumb.href} className="rounded text-muted-foreground hover:text-primary-text">
                    {crumb.label}
                  </Link>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
