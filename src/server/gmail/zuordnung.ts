// Automatische Zuordnung einer E-Mail (Entwurf Abschnitt 8). Reine Funktion; Reihenfolge:
// 1. Regel mit ganzer Adresse, 2. Regel mit Domain, 3. Mieter → Mietverhältnis (zum Datum laufend, sonst das
// jüngste), 4. Kontakt → dessen Ort (bei mehreren Wohnobjekten oder einem allgemeinen Kontakt nur der Kontakt), 5. Hausverwaltung (bei genau einem verwalteten Wohnobjekt auch dieses).
// Maßgeblich: bei eingehenden Mails der Absender, bei eigenen (Absender = verbundene Adresse) die Empfänger.

export interface RegelZiel {
  hausverwaltungId: string | null;
  wohnobjektId: string | null;
  wohnungId: string | null;
  mietverhaeltnisId: string | null;
}

export interface ZuordnungsDaten {
  /** verbundene Adresse(n), klein geschrieben */
  eigeneAdressen: string[];
  regeln: ({ muster: string } & RegelZiel)[];
  mieter: { email: string; mietverhaeltnisId: string; beginn: Date; ende: Date | null }[];
  kontakte: { id: string; email: string; wohnobjektIds: string[]; mietverhaeltnisId: string | null }[];
  hausverwaltungen: { id: string; email: string; wohnobjektIds: string[] }[];
}

export interface Zuordnung {
  wohnobjektId: string | null;
  wohnungId: string | null;
  mietverhaeltnisId: string | null;
  hausverwaltungId: string | null;
  kontaktId: string | null;
  /** Stufe, die gegriffen hat (für Tests und Protokoll) */
  stufe: "regel-adresse" | "regel-domain" | "mieter" | "kontakt" | "hausverwaltung" | "keine";
}

export const NICHT_ZUGEORDNET: Zuordnung = {
  wohnobjektId: null,
  wohnungId: null,
  mietverhaeltnisId: null,
  hausverwaltungId: null,
  kontaktId: null,
  stufe: "keine",
};

export interface MailKopf {
  vonAdresse: string;
  an: string[];
  cc: string[];
  datum: Date;
}

/** Adressen, nach denen zugeordnet wird. */
export function massgeblicheAdressen(mail: MailKopf, eigeneAdressen: string[]): string[] {
  const eigene = new Set(eigeneAdressen.map((a) => a.toLowerCase()));
  const von = mail.vonAdresse.toLowerCase();
  if (von && !eigene.has(von)) return [von];
  return [...new Set([...mail.an, ...mail.cc].map((a) => a.toLowerCase()))].filter((a) => !eigene.has(a));
}

function tag(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Tag der Mail in deutscher Zeit (Mietverhältnisse haben Datumswerte ohne Uhrzeit). */
function mailTag(d: Date): number {
  const [j, m, t] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d).split("-").map(Number);
  return Date.UTC(j, m - 1, t);
}

/** Bei mehreren Mietverhältnissen: das zum Datum laufende, sonst das jüngste (spätester Beginn). */
export function waehleMietverhaeltnis(
  kandidaten: { mietverhaeltnisId: string; beginn: Date; ende: Date | null }[],
  datum: Date,
): string | null {
  if (kandidaten.length === 0) return null;
  const t = mailTag(datum);
  const laufend = kandidaten.filter((k) => tag(k.beginn) <= t && (k.ende === null || tag(k.ende) >= t));
  const auswahl = laufend.length > 0 ? laufend : kandidaten;
  return [...auswahl].sort((a, b) => b.beginn.getTime() - a.beginn.getTime())[0].mietverhaeltnisId;
}

function regelZuordnung(r: RegelZiel, daten: ZuordnungsDaten, stufe: Zuordnung["stufe"]): Zuordnung {
  if (r.hausverwaltungId) return hausverwaltungZuordnung(r.hausverwaltungId, daten, stufe);
  return { ...NICHT_ZUGEORDNET, wohnobjektId: r.wohnobjektId, wohnungId: r.wohnungId, mietverhaeltnisId: r.mietverhaeltnisId, stufe };
}

function hausverwaltungZuordnung(id: string, daten: ZuordnungsDaten, stufe: Zuordnung["stufe"]): Zuordnung {
  const hv = daten.hausverwaltungen.find((h) => h.id === id);
  const objekte = hv?.wohnobjektIds ?? [];
  return { ...NICHT_ZUGEORDNET, hausverwaltungId: id, wohnobjektId: objekte.length === 1 ? objekte[0] : null, stufe };
}

export function ordneZu(mail: MailKopf, daten: ZuordnungsDaten): Zuordnung {
  const adressen = massgeblicheAdressen(mail, daten.eigeneAdressen);
  if (adressen.length === 0) return NICHT_ZUGEORDNET;
  const regeln = daten.regeln.map((r) => ({ ...r, muster: r.muster.toLowerCase() }));

  for (const a of adressen) {
    const r = regeln.find((x) => x.muster === a);
    if (r) return regelZuordnung(r, daten, "regel-adresse");
  }
  for (const a of adressen) {
    const domain = a.slice(a.lastIndexOf("@"));
    const r = regeln.find((x) => x.muster.startsWith("@") && x.muster === domain);
    if (r) return regelZuordnung(r, daten, "regel-domain");
  }
  for (const a of adressen) {
    const mvId = waehleMietverhaeltnis(
      daten.mieter.filter((m) => m.email.toLowerCase() === a),
      mail.datum,
    );
    if (mvId) return { ...NICHT_ZUGEORDNET, mietverhaeltnisId: mvId, stufe: "mieter" };
  }
  for (const a of adressen) {
    const k = daten.kontakte.find((x) => x.email.toLowerCase() === a);
    if (k) {
      return {
        ...NICHT_ZUGEORDNET,
        wohnobjektId: k.wohnobjektIds.length === 1 ? k.wohnobjektIds[0]! : null,
        mietverhaeltnisId: k.mietverhaeltnisId,
        kontaktId: k.id,
        stufe: "kontakt",
      };
    }
  }
  for (const a of adressen) {
    const hv = daten.hausverwaltungen.find((h) => h.email.toLowerCase() === a);
    if (hv) return hausverwaltungZuordnung(hv.id, daten, "hausverwaltung");
  }
  return NICHT_ZUGEORDNET;
}
