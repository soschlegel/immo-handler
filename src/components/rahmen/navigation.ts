import {
  ArrowLeftRight,
  Building2,
  Calculator,
  ClipboardCheck,
  DoorOpen,
  FileSignature,
  FolderArchive,
  FolderInput,
  Inbox,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  Receipt,
  Search,
  Settings,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavEintrag {
  href: string;
  titel: string;
  icon: LucideIcon;
}

export interface NavGruppe {
  /** Dezente Zwischenüberschrift; ohne Titel keine Überschrift. */
  titel?: string;
  eintraege: NavEintrag[];
  /** Gruppe am unteren Ende (Einstellungen, Hilfe), mit etwas mehr Abstand. */
  unten?: boolean;
}

/**
 * Einträge der Seitenleiste in Gruppen (Entwurf Abschnitt 6). Adressen bleiben unverändert. Paket „schnell“: Die Suche
 * steht fest oben (`SUCHE`), die Gruppe `unten` (Einstellungen, Hilfe) fest unten; nur die Gruppen dazwischen scrollen.
 */
export const SUCHE: NavEintrag = { href: "/suche", titel: "Suche", icon: Search };

export const NAVIGATION: NavGruppe[] = [
  { eintraege: [{ href: "/", titel: "Übersicht", icon: LayoutDashboard }] },
  {
    titel: "Bestand",
    eintraege: [
      { href: "/wohnobjekte", titel: "Wohnobjekte", icon: Building2 },
      { href: "/wohnungen", titel: "Einheiten", icon: DoorOpen },
      { href: "/mieter", titel: "Mieter", icon: UserRound },
      { href: "/hausverwaltungen", titel: "Hausverwaltungen", icon: Users },
      { href: "/eigentuemer", titel: "Eigentümer", icon: Landmark },
    ],
  },
  {
    titel: "Kauf",
    eintraege: [{ href: "/kaufkandidaten", titel: "Kaufkandidaten", icon: Calculator }],
  },
  {
    titel: "Vorgänge",
    eintraege: [
      { href: "/aufgaben", titel: "Aufgaben", icon: ClipboardCheck },
      { href: "/vertraege", titel: "Verträge", icon: FileSignature },
    ],
  },
  {
    titel: "Geld",
    eintraege: [
      { href: "/abrechnungen", titel: "Abrechnungen", icon: Receipt },
      { href: "/finanzen", titel: "Finanzen", icon: Wallet },
      { href: "/kontoabgleich", titel: "Kontoabgleich", icon: ArrowLeftRight },
      { href: "/belege", titel: "Belege", icon: FolderArchive },
    ],
  },
  {
    titel: "Ablage",
    eintraege: [
      { href: "/postfach", titel: "Postfach", icon: Inbox },
    ],
  },
  {
    unten: true,
    eintraege: [
      { href: "/einstellungen", titel: "Einstellungen", icon: Settings },
      { href: "/hilfe", titel: "Hilfe", icon: LifeBuoy },
    ],
  },
];

/** Eingang (Paket „App-Installation“): nur ab EDITOR; seit Paket „schnell“ immer, mit Zähler nur bei Inhalt. */
export const EINGANG: NavEintrag = { href: "/eingang", titel: "Eingang", icon: FolderInput };

/** Navigation mit dem Eingang hinter dem Postfach. `eingang` = Anzahl eigener Einträge, null = kein Eingang. */
export function navigationMitEingang(eingang: number | null): NavGruppe[] {
  if (eingang === null) return NAVIGATION;
  return NAVIGATION.map((gruppe) => ({
    ...gruppe,
    eintraege: gruppe.eintraege.flatMap((e) => (e.href === "/postfach" ? [e, EINGANG] : [e])),
  }));
}

export function istAktiv(pfad: string, href: string): boolean {
  return href === "/" ? pfad === "/" : pfad === href || pfad.startsWith(`${href}/`);
}
