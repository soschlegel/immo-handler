import {
  BookOpen,
  ChartColumn,
  Building2,
  Calculator,
  ClipboardCheck,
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
import { VERTRAEGE_TITEL } from "@/lib/vertraege";
import { leistenSeite } from "@/lib/einheit-leiste";
import { zeigt, type Ansicht, type AnsichtBereich } from "@/lib/ansicht/bereiche";
import { THEMA_KURZ, type Thema } from "@/lib/auswertungen/wahl";

// Hauptnavigation (Paket „navigation“, Entscheidung des Eigentümers): elf Menüpunkte in vier Gruppen, verwandte Seiten
// als Reiter eines Menüpunkts. Die Adressen der Seiten bleiben unverändert; ein Reiter ist eine bestehende Adresse
// (Pfad, bei Seiten mit mehreren Reitern ein Suchparameter). Reine Funktionen, damit Tests prüfen können, wer was sieht
// und welcher Punkt für welche Adresse aktiv ist.

/** Rechte, die einzelne Reiter brauchen (alles andere sieht jede Rolle der Verwaltung). */
export interface NavRechte {
  /** Eingang: ab EDITOR in der Web-Sitzung (`darfEingang`). */
  eingang: boolean;
}

export interface NavReiter {
  id: string;
  titel: string;
  pfad: string;
  /** Reiter innerhalb einer Seite: Suchparameter mit Wert (`/finanzen?reiter=darlehen`). */
  abfrage?: { name: string; wert: string };
  /** Gilt auch, wenn der Parameter fehlt oder keinem anderen Reiter derselben Seite gehört (Vorgabe der Seite). */
  standard?: boolean;
  recht?: keyof NavRechte;
  /** Paket „ansicht“: fehlt im Menü, wenn der Bereich in der Ansicht der Person ausgeblendet ist (die Adresse bleibt erreichbar). */
  bereich?: AnsichtBereich;
  /** Unterseiten gehören zu einem anderen Menüpunkt (/dokumente/[id] zum Objekt, an dem das Dokument liegt). */
  nurSeite?: boolean;
  /** Suchparameter, die beim Wechsel zu einem Reiter derselben Seite erhalten bleiben (z. B. Eigentümer-Filter). */
  behalte?: string[];
}

export interface NavPunkt {
  id: string;
  titel: string;
  icon: LucideIcon;
  reiter: NavReiter[];
  /** Weitere Pfade (mit Unterseiten), bei denen der Punkt aktiv ist, ohne eigenen Reiter (z. B. /mietverhaeltnisse). */
  auch?: string[];
  /** Zähler am Menüpunkt (Eingang). */
  zaehler?: "eingang";
  /** Reiterleiste am Handy mit engeren Abständen, weil sonst nicht alle Reiter ohne Wischen passen */
  dicht?: true;
}

export interface NavGruppe {
  /** Dezente Zwischenüberschrift; ohne Titel keine Überschrift. */
  titel?: string;
  punkte: NavPunkt[];
  /** Gruppe am unteren Ende (Einstellungen, Wissen, Hilfe). */
  unten?: boolean;
}

const einfach = (id: string, titel: string, pfad: string, bereich?: AnsichtBereich): NavReiter => ({ id, titel, pfad, bereich });
const FINANZ_BEHALTE = ["eigentuemer", "kandidaten"];
const finanzReiter = (id: string, titel: string, standard = false): NavReiter => ({
  id,
  titel,
  pfad: "/finanzen",
  abfrage: { name: "reiter", wert: id },
  standard,
  behalte: FINANZ_BEHALTE,
});

const auswertungsReiter = (id: Thema, standard = false, bereich?: AnsichtBereich): NavReiter => ({
  id,
  titel: THEMA_KURZ[id],
  pfad: "/auswertungen",
  abfrage: { name: "reiter", wert: id },
  standard,
  bereich,
  behalte: ["von", "bis", "ort", "eigentuemer", "kandidaten"],
});

export const SUCHE: NavPunkt = { id: "suche", titel: "Suche", icon: Search, reiter: [einfach("suche", "Suche", "/suche")] };

export const NAVIGATION: NavGruppe[] = [
  {
    punkte: [
      { id: "uebersicht", titel: "Übersicht", icon: LayoutDashboard, reiter: [einfach("uebersicht", "Übersicht", "/")], auch: ["/was-steht-an", "/einrichten"] },
    ],
  },
  {
    titel: "Bestand",
    punkte: [
      {
        id: "objekte",
        titel: "Objekte",
        icon: Building2,
        reiter: [einfach("wohnobjekte", "Wohnobjekte", "/wohnobjekte"), einfach("einheiten", "Einheiten", "/wohnungen")],
        // Alles rund um eine Einheit (Paket „kopfzeile“); dazu /interessenten/[id], siehe `punkteFuer`.
        auch: ["/dokumente", "/mietverhaeltnisse", "/mietvertraege", "/aufhebungsvertraege", "/uebergaben", "/neuvermietungen"],
      },
      {
        id: "mieter",
        titel: "Mieter",
        icon: UserRound,
        reiter: [
          einfach("mieter", "Mieter", "/mieter", "mietverhaeltnisse"),
          einfach("interessenten", "Interessenten", "/interessenten", "interessenten"),
          einfach("einladungslinks", "Offene Links", "/interessenten/links", "interessenten"),
        ],
      },
      {
        id: "kontakte",
        titel: "Kontakte",
        icon: Users,
        reiter: [einfach("adressbuch", "Adressbuch", "/kontakte"), einfach("hausverwaltungen", "Hausverwaltungen", "/hausverwaltungen"), einfach("eigentuemer", "Eigentümer", "/eigentuemer")],
      },
    ],
  },
  {
    titel: "Geld",
    punkte: [
      {
        id: "buchungen",
        titel: "Buchungen",
        icon: Wallet,
        reiter: [
          finanzReiter("buchungen", "Buchungen", true),
          finanzReiter("darlehen", "Darlehen"),
          finanzReiter("grundsteuer", "Grundsteuer"),
          einfach("kontoabgleich", "Kontoabgleich", "/kontoabgleich"),
        ],
      },
      {
        id: "abrechnungen",
        // Ansicht „Eigenheim“: Ohne Nebenkosten bleiben nur Hausgeld-Abrechnungen; „Alle“ wäre dann dasselbe.
        titel: "Abrechnungen",
        icon: Receipt,
        reiter: [
          { id: "alle", titel: "Alle", pfad: "/abrechnungen", abfrage: { name: "art", wert: "" }, standard: true, bereich: "nebenkosten" },
          { id: "nebenkosten", titel: "Nebenkosten", pfad: "/abrechnungen", abfrage: { name: "art", wert: "NEBENKOSTEN" }, bereich: "nebenkosten" },
          { id: "hausgeld", titel: "Hausgeld", pfad: "/abrechnungen", abfrage: { name: "art", wert: "HAUSGELD" } },
        ],
      },
      {
        id: "auswertungen",
        titel: "Auswertungen",
        icon: ChartColumn,
        reiter: [
          // Selbst genutzte Zeiten zählen in den ersten drei nicht mit; in der Ansicht „Eigenheim“ bleiben Darlehen und Vermögen.
          auswertungsReiter("ueberschuss", true, "steuerVermietung"),
          auswertungsReiter("ausgaben", false, "steuerVermietung"),
          auswertungsReiter("steuer", false, "steuerVermietung"),
          auswertungsReiter("darlehen"),
        ],
      },
      {
        id: "steuer",
        titel: "Steuer",
        icon: Landmark,
        reiter: [finanzReiter("report", "Steuer-Report"), einfach("jahresmappe", "Jahresmappe", "/belege")],
      },
    ],
  },
  {
    titel: "Vorgänge",
    punkte: [
      {
        id: "aufgaben",
        titel: "Aufgaben",
        icon: ClipboardCheck,
        reiter: [einfach("aufgaben", "Aufgaben", "/aufgaben"), einfach("schaeden", "Schäden", "/schaeden"), einfach("vertraege", VERTRAEGE_TITEL, "/vertraege")],
      },
      {
        id: "post",
        titel: "Post & Dokumente",
        icon: Inbox,
        reiter: [einfach("postfach", "Postfach", "/postfach"), einfach("gesendet", "Gesendet", "/postfach/gesendet"), { ...einfach("eingang", "Eingang", "/eingang"), recht: "eingang" }, { ...einfach("dokumente", "Dokumente", "/dokumente"), nurSeite: true }],
        zaehler: "eingang",
        dicht: true,
      },
    ],
  },
  {
    titel: "Kauf",
    punkte: [
      { id: "kauf", titel: "Kaufkandidaten", icon: Calculator, reiter: [einfach("kaufkandidaten", "Kaufkandidaten", "/kaufkandidaten")], auch: ["/besichtigungen"] },
    ],
  },
  {
    unten: true,
    punkte: [
      { id: "einstellungen", titel: "Einstellungen", icon: Settings, reiter: [einfach("einstellungen", "Einstellungen", "/einstellungen")], auch: ["/konto"] },
      { id: "wissen", titel: "Wissen", icon: BookOpen, reiter: [einfach("wissen", "Wissen", "/wissen", "wissen")] },
      { id: "hilfe", titel: "Hilfe", icon: LifeBuoy, reiter: [einfach("hilfe", "Hilfe", "/hilfe")] },
    ],
  },
];

const ALLE_PUNKTE: NavPunkt[] = [SUCHE, ...NAVIGATION.flatMap((g) => g.punkte)];
const ALLE_REITER: NavReiter[] = ALLE_PUNKTE.flatMap((p) => p.reiter);

/** Suchparameter als `URLSearchParams` oder als Objekt wie `searchParams` einer Seite. */
export type NavSuche = URLSearchParams | Record<string, string | string[] | undefined>;

function parameter(suche: NavSuche, name: string): string | null {
  if (suche instanceof URLSearchParams) return suche.get(name);
  const w = suche[name];
  return (Array.isArray(w) ? w[0] : w) ?? null;
}

/** Adresse eines Reiters: Vorgabe-Reiter ohne Parameter, sonst mit. */
export function reiterHref(r: NavReiter): string {
  return r.abfrage && !r.standard && r.abfrage.wert ? `${r.pfad}?${r.abfrage.name}=${encodeURIComponent(r.abfrage.wert)}` : r.pfad;
}

function pfadPasst(pfad: string, basis: string, exakt: boolean): boolean {
  if (basis === "/") return pfad === "/";
  return pfad === basis || (!exakt && pfad.startsWith(`${basis}/`));
}

/** Gehört die Adresse zu diesem Reiter? `exakt`: nur die Seite selbst, keine Unterseiten. */
export function passtReiter(r: NavReiter, pfad: string, suche: NavSuche, exakt = false): boolean {
  if (!pfadPasst(pfad, r.pfad, exakt || !!r.nurSeite)) return false;
  if (!r.abfrage) return true;
  // Auf Unterseiten zählt der Parameter der Liste nicht (z. B. /abrechnungen/x → „Alle“).
  if (pfad !== r.pfad) return !!r.standard;
  const wert = parameter(suche, r.abfrage.name) ?? "";
  if (wert === r.abfrage.wert) return true;
  if (!r.standard) return false;
  const name = r.abfrage.name;
  return !ALLE_REITER.some((x) => x !== r && x.pfad === r.pfad && x.abfrage?.name === name && x.abfrage.wert === wert);
}

/** Alle Menüpunkte, zu denen die Adresse gehört (soll genau einer sein; der Test prüft jede Seite). */
export function punkteFuer(pfad: string, suche: NavSuche = {}): NavPunkt[] {
  // Seiten mit der Kopfzeile je Wohnung haben alle denselben Menüpunkt wie die Einheit; die Listen der Mieter und Interessenten bleiben unter „Mieter“.
  if (leistenSeite(pfad)) return ALLE_PUNKTE.filter((p) => p.id === "objekte");
  // Eine Seite, die selbst ein Reiter ist, gehört nur zu dessen Punkt (/dokumente zur Post, /dokumente/[id] zu den Objekten).
  const eigene = ALLE_PUNKTE.filter((p) => p.reiter.some((r) => passtReiter(r, pfad, suche, true)));
  if (eigene.length > 0) return eigene;
  return ALLE_PUNKTE.filter((p) => p.reiter.some((r) => passtReiter(r, pfad, suche)) || (p.auch ?? []).some((a) => pfadPasst(pfad, a, false)));
}

/** Id des aktiven Menüpunkts oder null. */
export function aktiverPunkt(pfad: string, suche: NavSuche = {}): string | null {
  return punkteFuer(pfad, suche)[0]?.id ?? null;
}

/** Reiter eines Punkts, die die Person sehen darf und in ihrer Ansicht sehen will. */
export function sichtbareReiter(p: NavPunkt, rechte: NavRechte, ansicht: Ansicht): NavReiter[] {
  return p.reiter.filter((r) => (!r.recht || rechte[r.recht]) && (!r.bereich || zeigt(ansicht, r.bereich)));
}

export interface SichtbarerPunkt extends NavPunkt {
  /** Ziel des Menüpunkts: der erste erlaubte Reiter. */
  href: string;
}

export interface SichtbareGruppe extends Omit<NavGruppe, "punkte"> {
  punkte: SichtbarerPunkt[];
}

/** Navigation für eine Person: gesperrte und in ihrer Ansicht ausgeblendete Reiter fallen weg, Punkte ohne Reiter ebenso. */
export function sichtbareNavigation(rechte: NavRechte, ansicht: Ansicht = "BEIDES"): SichtbareGruppe[] {
  return NAVIGATION.map((g) => ({
    ...g,
    punkte: g.punkte.flatMap((p) => {
      const r = sichtbareReiter(p, rechte, ansicht);
      return r.length ? [{ ...p, reiter: r, href: reiterHref(r[0]) }] : [];
    }),
  })).filter((g) => g.punkte.length > 0);
}

export interface Reiterleiste {
  punkt: NavPunkt;
  reiter: { id: string; titel: string; href: string; zaehler?: "eingang" }[];
  aktiv: string;
}

/**
 * Reiterleiste über einer Seite: nur auf der Seite eines Reiters selbst (nicht auf Unterseiten) und nur, wenn der
 * Punkt für die Person mehr als einen Reiter hat. Parameter aus `behalte` bleiben beim Wechsel auf derselben Seite.
 */
export function reiterleisteFuer(pfad: string, suche: NavSuche, rechte: NavRechte, ansicht: Ansicht = "BEIDES"): Reiterleiste | null {
  for (const p of ALLE_PUNKTE) {
    const aktiv = p.reiter.find((r) => passtReiter(r, pfad, suche, true));
    if (!aktiv) continue;
    const reiter = sichtbareReiter(p, rechte, ansicht);
    if (reiter.length < 2 || !reiter.includes(aktiv)) return null;
    return {
      punkt: p,
      aktiv: aktiv.id,
      reiter: reiter.map((r) => {
        let href = reiterHref(r);
        if (r.pfad === pfad && r.behalte) {
          const extra = r.behalte.flatMap((n) => {
            const w = parameter(suche, n);
            return w ? [`${n}=${encodeURIComponent(w)}`] : [];
          });
          if (extra.length) href += `${href.includes("?") ? "&" : "?"}${extra.join("&")}`;
        }
        return { id: r.id, titel: r.titel, href, ...(r.recht === "eingang" ? { zaehler: "eingang" as const } : {}) };
      }),
    };
  }
  return null;
}

/** Aktiv-Prüfung einfacher Pfade (Einstellungs-Bereiche). */
export function istAktiv(pfad: string, href: string): boolean {
  return href === "/" ? pfad === "/" : pfad === href || pfad.startsWith(`${href}/`);
}
