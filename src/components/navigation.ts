import {
  Banknote,
  Boxes,
  Building2,
  CalendarCheck,
  ClipboardList,
  Database,
  FileSignature,
  Mail,
  ReceiptText,
  Truck,
  type LucideIcon,
} from "lucide-react";

/** A sidebar link; without `href` it is shown disabled with "قريبًا" (not built yet). */
export type NavItem = { title: string; icon: LucideIcon; href?: string };

/**
 * The app's sections, in the old system's order (they used to be the home page cards). The home page itself is
 * التمام اليومي. السلف and المستخلصات are separate links.
 */
export const NAV_ITEMS: NavItem[] = [
  { title: "التمام اليومي", icon: CalendarCheck, href: "/" },
  { title: "موقف المشاريع", icon: Building2 },
  { title: "البيانات", icon: Database, href: "/data/" },
  { title: "العقود/أوامر التوريد", icon: FileSignature, href: "/contracts/" },
  { title: "السلف", icon: Banknote, href: "/advances/" },
  { title: "المستخلصات", icon: ReceiptText, href: "/statements/" },
  { title: "الخامات", icon: Boxes, href: "/materials-hub/" },
  { title: "الجوابات", icon: Mail, href: "/letters/" },
  { title: "تفاويض", icon: Truck, href: "/delegations/" },
  { title: "المحاضر", icon: ClipboardList, href: "/minutes/" },
];

/** Whether a link is the current section ("/" only on the home page; others for their sub-pages too). */
export function isActive(href: string, pathname: string) {
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  return href === "/" ? path === "/" : path.startsWith(href);
}
