// Gliederung der Einstellungen (Paket „Einstellungen“): Bereiche mit eigener Adresse, wer sie sieht, und wohin alte
// Anker der früher einen langen Seite (/einstellungen#gmail …) führen. Reine Funktionen ohne Next und Datenbank.
// Die Rechte prüft jede Unterseite zusätzlich serverseitig; diese Liste steuert nur Reiter und Weiterleitung.

export interface EinstellungsBereich {
  id: string;
  titel: string;
  href: string;
  /** true: nur ADMIN in der Web-Sitzung (darfVerwalten); sonst alle Rollen der Verwaltung. */
  nurVerwalten: boolean;
}

/** Bereiche in Reiter-Reihenfolge. Ein Bereich je Zeile (AGENTS.md, Projektregeln). */
export const EINSTELLUNGS_BEREICHE = [
  { id: "allgemein", titel: "Allgemein", href: "/einstellungen", nurVerwalten: false },
  { id: "zugang", titel: "Zugang", href: "/einstellungen/zugang", nurVerwalten: true },
  { id: "automatik", titel: "Automatik", href: "/einstellungen/automatik", nurVerwalten: true },
  { id: "mieter-adresse", titel: "Mieter-Adresse", href: "/einstellungen/mieter-adresse", nurVerwalten: true },
  { id: "schnittstellen", titel: "Schnittstellen", href: "/einstellungen/schnittstellen", nurVerwalten: false },
  { id: "erinnerungen", titel: "Erinnerungen", href: "/einstellungen/erinnerungen", nurVerwalten: false },
  { id: "kaufrechner", titel: "Kaufrechner", href: "/einstellungen/kaufrechner", nurVerwalten: true },
  { id: "steuer", titel: "Steuer", href: "/einstellungen/steuer", nurVerwalten: true },
  { id: "audit", titel: "AuditLog", href: "/einstellungen/audit", nurVerwalten: true },
] as const satisfies readonly EinstellungsBereich[];

export type BereichId = (typeof EINSTELLUNGS_BEREICHE)[number]["id"];

/**
 * Abschnitte der früheren Einstellungsseite (Anker) → Bereich und Anker dort. Abschnitte, die auf „Allgemein“
 * geblieben sind (vermieter – seit Paket „eigentuemer“ „Betreiber“, Anker unverändert –, app), stehen mit drin,
 * damit die Weiche sie als bekannt erkennt.
 */
export const ANKER_ZIELE: Record<string, { bereich: BereichId; anker: string }> = {
  vermieter: { bereich: "allgemein", anker: "vermieter" },
  app: { bereich: "allgemein", anker: "app" },
  personen: { bereich: "zugang", anker: "personen" },
  gmail: { bereich: "automatik", anker: "gmail" },
  ki: { bereich: "automatik", anker: "ki" },
  texterkennung: { bereich: "automatik", anker: "texterkennung" },
  "api-keys": { bereich: "schnittstellen", anker: "api-keys" },
  verbinden: { bereich: "schnittstellen", anker: "verbinden" },
  audit: { bereich: "audit", anker: "" },
  auditlog: { bereich: "audit", anker: "" },
};

/** Darf diese Sicht den Bereich sehen? `verwalten` = darfVerwalten(akteur). */
export function darfBereich(id: BereichId, verwalten: boolean): boolean {
  const b = EINSTELLUNGS_BEREICHE.find((x) => x.id === id);
  return Boolean(b) && (verwalten || !b!.nurVerwalten);
}

/** Bereiche, deren Reiter erscheinen. */
export function sichtbareBereiche(verwalten: boolean): (typeof EINSTELLUNGS_BEREICHE)[number][] {
  return EINSTELLUNGS_BEREICHE.filter((b) => verwalten || !b.nurVerwalten);
}

/** Adresse eines Bereichs, optional mit Abfrageteil und Anker. */
export function bereichAdresse(id: BereichId, p: { abfrage?: string; anker?: string } = {}): string {
  const href = EINSTELLUNGS_BEREICHE.find((b) => b.id === id)!.href;
  const abfrage = p.abfrage ? (p.abfrage.startsWith("?") ? p.abfrage : `?${p.abfrage}`) : "";
  return `${href}${abfrage}${p.anker ? `#${p.anker}` : ""}`;
}

/** Aktiver Bereich zu einem Pfad (ohne Abfrageteil); null außerhalb der Einstellungen. */
export function aktiverBereich(pfad: string): BereichId | null {
  const p = pfad.replace(/\/+$/, "") || "/";
  if (p === "/einstellungen") return "allgemein";
  // Längster passender Präfix (Unterseiten wie /einstellungen/audit/… gehören zu ihrem Bereich).
  const treffer = EINSTELLUNGS_BEREICHE.filter((b) => b.id !== "allgemein" && (p === b.href || p.startsWith(`${b.href}/`)));
  return treffer.sort((a, b) => b.href.length - a.href.length)[0]?.id ?? null;
}

/**
 * Weiche für alte Lesezeichen auf der Allgemein-Seite: Anker (mit oder ohne #) → neue Adresse, oder null, wenn der
 * Anker unbekannt ist, auf „Allgemein“ bleibt oder der Bereich für diese Sicht nicht erreichbar ist.
 * Der Abfrageteil (z. B. ?gmail=verbunden) wandert mit.
 */
export function zielFuerAnker(anker: string, verwalten: boolean, abfrage = ""): string | null {
  let name: string;
  try {
    name = decodeURIComponent(anker.replace(/^#/, "")).toLowerCase();
  } catch {
    return null;
  }
  const ziel = Object.hasOwn(ANKER_ZIELE, name) ? ANKER_ZIELE[name] : undefined;
  if (!ziel || ziel.bereich === "allgemein" || !darfBereich(ziel.bereich, verwalten)) return null;
  return bereichAdresse(ziel.bereich, { abfrage, anker: ziel.anker });
}
