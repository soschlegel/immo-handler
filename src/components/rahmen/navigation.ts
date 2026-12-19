import {
  Building2,
  ClipboardCheck,
  FileSignature,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  Receipt,
  Search,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavEintrag {
  href: string;
  titel: string;
  icon: LucideIcon;
}

/** Einträge der Seitenleiste (Entwurf Abschnitt 6). */
export const NAVIGATION: NavEintrag[][] = [
  [
    { href: "/", titel: "Übersicht", icon: LayoutDashboard },
    { href: "/wohnobjekte", titel: "Wohnobjekte", icon: Building2 },
    { href: "/abrechnungen", titel: "Abrechnungen", icon: Receipt },
    { href: "/finanzen", titel: "Finanzen", icon: Wallet },
    { href: "/aufgaben", titel: "Aufgaben", icon: ClipboardCheck },
    { href: "/vertraege", titel: "Verträge", icon: FileSignature },
    { href: "/hausverwaltungen", titel: "Hausverwaltungen", icon: Users },
    { href: "/postfach", titel: "Postfach", icon: Inbox },
    { href: "/suche", titel: "Suche", icon: Search },
  ],
  [
    { href: "/einstellungen", titel: "Einstellungen", icon: Settings },
    { href: "/hilfe", titel: "Hilfe", icon: LifeBuoy },
  ],
];

export function istAktiv(pfad: string, href: string): boolean {
  return href === "/" ? pfad === "/" : pfad === href || pfad.startsWith(`${href}/`);
}
