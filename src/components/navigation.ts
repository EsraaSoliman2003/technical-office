import {
  Banknote,
  Boxes,
  Briefcase,
  Building2,
  CalendarCheck,
  ClipboardList,
  Factory,
  FileChartColumn,
  FileSignature,
  FlaskConical,
  Landmark,
  Mail,
  Network,
  PackageCheck,
  PackageOpen,
  ReceiptText,
  Truck,
  UserPlus,
  Warehouse,
  type LucideIcon,
} from "lucide-react";

export type NavLinkItem = {
  title: string;
  icon: LucideIcon;
  href: string;
  /** Shown to Admin users only. */
  adminOnly?: boolean;
};
export type NavGroupItem = { title: string; icon: LucideIcon; children: NavLinkItem[] };
export type NavItem = NavLinkItem | NavGroupItem;

const MATERIAL_ITEMS: NavLinkItem[] = [
  { title: "الخامات", icon: Boxes, href: "/data/materials/" },
  { title: "خامات الشركات", icon: PackageCheck, href: "/data/company-materials/" },
  { title: "خامات المشاريع", icon: PackageOpen, href: "/data/project-materials/" },
  { title: "المصانع", icon: Factory, href: "/data/factories/" },
  { title: "محطات الأسمنت", icon: Warehouse, href: "/data/cement-stations/" },
  { title: "الخلاطات", icon: FlaskConical, href: "/data/mixers/" },
  { title: "شركات النقل", icon: Truck, href: "/data/transport-companies/" },
  { title: "تفاويض", icon: FileSignature, href: "/delegations/" },
];

export const NAV_ITEMS: NavItem[] = [
  { title: "الرئيسية", icon: CalendarCheck, href: "/" },
  { title: "الجهات", icon: Landmark, href: "/data/agencies/" },
  { title: "القطاعات", icon: Network, href: "/data/sectors/" },
  { title: "الشركات", icon: Building2, href: "/data/companies/" },
  { title: "المشاريع", icon: Briefcase, href: "/data/projects/" },
  { title: "الخامات", icon: Boxes, children: MATERIAL_ITEMS },
  { title: "العقود / أوامر التوريد", icon: FileSignature, href: "/contracts/" },
  { title: "السلف", icon: Banknote, href: "/advances/" },
  { title: "المستخلصات", icon: ReceiptText, href: "/statements/" },
  { title: "الجوابات", icon: Mail, href: "/letters/" },
  { title: "المحاضر", icon: ClipboardList, href: "/minutes/" },
  { title: "تقارير العقود", icon: FileChartColumn, href: "/data/contract-report/" },
  { title: "تقارير المشاريع", icon: FileChartColumn, href: "/data/projects-reports/" },
  { title: "طلبات التسجيل", icon: UserPlus, href: "/registration-requests/", adminOnly: true },
];

/** Whether a link is the current section ("/" only on the home page; others for their sub-pages too). */
export function isActive(href: string, pathname: string) {
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  return href === "/" ? path === "/" : path.startsWith(href);
}
