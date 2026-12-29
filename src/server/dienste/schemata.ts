// Zod-Schemata der Stammdaten. Eingaben kommen als Texte (Formular), Ausgaben sind fertig für Prisma:
// leere Texte → null, Euro → Cent, Datum → Date (00:00 UTC), Dezimalzahlen → Text mit Punkt.

import { pruefeRundgangUrl } from "@/lib/expose";
import { BUNDESLAND_KUERZEL } from "@/lib/kaufrechner/grunderwerbsteuer";
import { OBJEKT_STATUS } from "@/lib/objekt-status";
import { z } from "zod";
import { FERNABLESBAR_ANTWORTEN } from "@/lib/nebenkosten/fernablesung";
import { leseDatum } from "@/lib/datum";
import { leseKilometer } from "@/lib/fahrten/anfahrt";
import { leseEuro } from "@/lib/geld";
import { istEmailForm, MELDUNG_EMAIL } from "@/lib/email-form";
import { leseIban } from "@/lib/iban";
import { EINHEIT_ARTEN } from "@/lib/nutzung";
import { BEGRUENDUNGEN, type Begruendung } from "@/lib/mieterhoehung/arten";
import { MIETER_ANREDEN } from "@/lib/schreiben/anrede";
import { pruefeSchluessel } from "@/lib/schluessel";
import { endeVorBeginn } from "@/lib/zeitraum";

// ---------------------------------------------------------------------------
// Bausteine
// ---------------------------------------------------------------------------

const MELDUNG_BETRAG = "Bitte einen Betrag wie 850 oder 1.234,56 angeben.";
const MELDUNG_DATUM = "Bitte ein gültiges Datum angeben.";

export function pflichtText(meldung: string, max = 200) {
  return z
    .string({ error: meldung })
    .trim()
    .min(1, meldung)
    .max(max, `Höchstens ${max} Zeichen.`);
}

export function optText(max = 200) {
  return z
    .string()
    .trim()
    .max(max, `Höchstens ${max} Zeichen.`)
    .nullish()
    .transform((s) => (s ? s : null));
}

/** IBAN mit geprüfter Prüfziffer, ohne Leerzeichen (Eigentümer, Betreiber, Bankverbindung je Ort); leer = null. */
export function ibanOpt() {
  return optText(50).transform((s, ctx) => {
    if (s === null) return null;
    const g = leseIban(s);
    if (!g.ok) {
      ctx.addIssue({ code: "custom", message: g.meldung });
      return z.NEVER;
    }
    return g.iban;
  });
}

export function optEmail() {
  return optText(200).refine(
    (s) => s === null || istEmailForm(s),
    MELDUNG_EMAIL,
  );
}

export function euroPflicht(meldung: string) {
  return pflichtText(meldung, 30).transform((s, ctx) => {
    const cent = leseEuro(s);
    if (cent === null) {
      ctx.addIssue({ code: "custom", message: MELDUNG_BETRAG });
      return z.NEVER;
    }
    return cent;
  });
}

export function euroOpt() {
  return optText(30).transform((s, ctx) => {
    if (s === null) return null;
    const cent = leseEuro(s);
    if (cent === null) {
      ctx.addIssue({ code: "custom", message: MELDUNG_BETRAG });
      return z.NEVER;
    }
    return cent;
  });
}

export const MELDUNG_SALDO = "Bitte einen Betrag wie 120 oder −50,00 angeben.";

/** Betrag mit Vorzeichen (Anfangsstand des Mietkontos): positiv = Rückstand, „−“ = Guthaben; leer = 0. */
export function saldoOpt() {
  return z
    .string()
    .trim()
    .max(30)
    .nullish()
    .transform((s, ctx) => {
      if (!s) return 0;
      const negativ = /^[-−]/.test(s);
      const cent = leseEuro(s.replace(/^[-−+]\s*/, ""));
      if (cent === null) {
        ctx.addIssue({ code: "custom", message: MELDUNG_SALDO });
        return z.NEVER;
      }
      return negativ ? -cent : cent;
    });
}

export function datumPflicht(meldung: string) {
  return pflichtText(meldung, 20).transform((s, ctx) => {
    const d = leseDatum(s);
    if (!d) {
      ctx.addIssue({ code: "custom", message: MELDUNG_DATUM });
      return z.NEVER;
    }
    return d;
  });
}

export function datumOpt() {
  return optText(20).transform((s, ctx) => {
    if (s === null) return null;
    const d = leseDatum(s);
    if (!d) {
      ctx.addIssue({ code: "custom", message: MELDUNG_DATUM });
      return z.NEVER;
    }
    return d;
  });
}

/** Nicht negative Dezimalzahl mit Komma oder Punkt, höchstens `nachkomma` Stellen; Ausgabe „65.5“. */
export function dezimalOpt(nachkomma: number, max: number) {
  const muster = new RegExp(`^\\d+(?:[.,]\\d{1,${nachkomma}})?$`);
  return optText(20).transform((s, ctx) => {
    if (s === null) return null;
    const text = s.replace(",", ".");
    if (!muster.test(s) || Number(text) > max) {
      const beispiel = nachkomma === 1 ? "3,5" : "65,25";
      ctx.addIssue({ code: "custom", message: `Bitte eine Zahl wie ${beispiel} angeben.` });
      return z.NEVER;
    }
    return text;
  });
}

export function ganzzahlOpt(min: number, max: number, meldung: string) {
  return optText(10).transform((s, ctx) => {
    if (s === null) return null;
    const n = Number(s);
    if (!/^\d+$/.test(s) || n < min || n > max) {
      ctx.addIssue({ code: "custom", message: meldung });
      return z.NEVER;
    }
    return n;
  });
}

/** Ja/nein aus Formular („ja“, „nein“, „on“) oder JSON (true/false); fehlt = undefined. */
export function jaNeinOpt() {
  return z
    .union([z.boolean(), z.string()], { error: "Bitte ja oder nein angeben." })
    .nullish()
    .transform((w) =>
      w === undefined || w === null || w === "" ? undefined : w === true || ["on", "true", "ja", "1"].includes(String(w).toLowerCase()),
    );
}

// ---------------------------------------------------------------------------
// Fachobjekte
// ---------------------------------------------------------------------------

export const hausverwaltungSchema = z.object({
  name: pflichtText("Bitte einen Namen angeben."),
  ansprechpartner: optText(),
  email: optEmail(),
  telefon: optText(50),
  anschrift: optText(500),
  notiz: optText(2000),
});

export const wohnobjektSchema = z.object({
  name: pflichtText("Bitte einen Namen angeben."),
  strasse: pflichtText("Bitte Straße und Hausnummer angeben."),
  plz: pflichtText("Bitte die Postleitzahl angeben.", 10).regex(/^\d{5}$/, "Bitte eine fünfstellige Postleitzahl angeben."),
  ort: pflichtText("Bitte den Ort angeben."),
  baujahr: ganzzahlOpt(1000, 2100, "Bitte ein Jahr wie 1998 angeben."),
  hausverwaltungId: optText(50),
  /** Gibt es eine WEG? Fehlt die Angabe, bleibt der gespeicherte Wert (Anlegen: ja). */
  weg: jaNeinOpt(),
  notiz: optText(2000),
  ...kandidatFelder(),
  ...vergleichsmieteFelder(),
  /** Paket „kauf2“: Mietpreisbremse gilt hier, abgesenkte Kappungsgrenze 15 %; fehlt = bleibt */
  mietpreisbremse: jaNeinOpt(),
  kappungsgrenze15: jaNeinOpt(),
  ...kappungsgrenzeFelder(),
  /** Paket „interessenten“: Onlinedienst der Meldebehörde für die Wohnungsgeberbestätigung; nur https, fehlt = bleibt, leer = keiner */
  meldebehoerdeUrl: meldebehoerdeUrlOpt().optional(),
  /** Paket „steuer2“: einfache Entfernung in km („23“, „23,4“) → Zehntel-Kilometer; fehlt = bleibt, leer = keine */
  entfernung: entfernungOpt().optional(),
  ...fernablesungFelder(),
});

/** Paket „stichtage“: Prüfpunkt „Verbrauchserfassung fernablesbar?“; je Feld fehlt = bleibt, leer = keine Angabe. */
export function fernablesungFelder() {
  return {
    fernablesbar: z
      .union([z.enum(FERNABLESBAR_ANTWORTEN), z.literal("")], { error: `Bitte eine Antwort angeben: ${FERNABLESBAR_ANTWORTEN.join(", ")}.` })
      .nullish()
      .transform((w) => (w === undefined ? undefined : w || null)),
    fernablesbarAm: datumOpt().optional(),
    fernablesbarQuelle: optText(200).optional(),
    fernablesbarNotiz: optText(2000).optional(),
    verbrauchsinfo: z
      .union([z.boolean(), z.enum(["ja", "nein", ""])], { error: "Bitte ja oder nein angeben." })
      .nullish()
      .transform((w) => (w === undefined ? undefined : w === null || w === "" ? null : w === true || w === "ja")),
    verbrauchsinfoVon: optText(200).optional(),
  };
}

function meldebehoerdeUrlOpt() {
  return optText(500).transform((s, ctx) => {
    if (s === null) return null;
    const r = pruefeRundgangUrl(s);
    if (r.ok) return r.url;
    ctx.addIssue({ code: "custom", message: "Bitte eine vollständige https-Adresse angeben." });
    return z.NEVER;
  });
}

export const MELDUNG_ENTFERNUNG = "Bitte eine Entfernung in Kilometern wie 23 oder 23,4 angeben (größer 0, höchstens 2.000).";

/** Einfache Entfernung in Kilometern → Zehntel-Kilometer; leer = null. */
export function entfernungOpt() {
  return optText(20).transform((s, ctx) => {
    if (s === null) return null;
    const z10 = leseKilometer(s);
    if (z10 === null) {
      ctx.addIssue({ code: "custom", message: MELDUNG_ENTFERNUNG });
      return z.NEVER;
    }
    return z10;
  });
}

/**
 * Felder des Kaufrechners am Wohnobjekt (Paket „kaufrechner“). Fehlt eine Angabe (`undefined`), bleibt der
 * gespeicherte Wert; leer setzt sie zurück. Den Statuswechsel prüft der Dienst (`statusWechselErlaubt`).
 */
function kandidatFelder() {
  const behalten = <T>(f: (s: string, ctx: z.RefinementCtx) => T) =>
    z
      .string()
      .trim()
      .max(500, "Höchstens 500 Zeichen.")
      .nullish()
      .transform((s, ctx) => (s === undefined ? undefined : s ? f(s, ctx) : null));
  return {
    status: z.enum(OBJEKT_STATUS, { error: "Bitte einen gültigen Status wählen." }).optional(),
    bundesland: behalten((s, ctx) => {
      if (BUNDESLAND_KUERZEL.includes(s)) return s;
      ctx.addIssue({ code: "custom", message: "Bitte ein Bundesland wählen (Kürzel wie BY, NW)." });
      return z.NEVER;
    }),
    angebotspreis: behalten((s, ctx) => {
      const cent = leseEuro(s);
      if (cent !== null) return cent;
      ctx.addIssue({ code: "custom", message: MELDUNG_BETRAG });
      return z.NEVER;
    }),
    anzeigeUrl: behalten((s, ctx) => {
      const r = pruefeRundgangUrl(s);
      if (r.ok) return r.url;
      ctx.addIssue({ code: "custom", message: "Bitte eine vollständige https-Adresse angeben, z. B. https://www.example.com/expose/123." });
      return z.NEVER;
    }),
  };
}

/**
 * Ortsübliche Vergleichsmiete je m² (Paket „kauf2“) am Wohnobjekt bzw. an der Einheit. Fehlt eine Angabe
 * (`undefined`), bleibt der gespeicherte Wert; leer setzt sie zurück. Die Spanne als Ganzes (von ≤ bis, Mittelwert
 * darin) prüft der Dienst mit den gespeicherten Werten (`pruefeVergleichsmiete`).
 */
export function vergleichsmieteFelder() {
  const behalten = <T>(max: number, f: (s: string, ctx: z.RefinementCtx) => T) =>
    z
      .string()
      .trim()
      .max(max, `Höchstens ${max} Zeichen.`)
      .nullish()
      .transform((s, ctx) => (s === undefined ? undefined : s ? f(s, ctx) : null));
  const euro = () =>
    behalten(30, (s, ctx) => {
      const cent = leseEuro(s);
      if (cent !== null && cent <= 100_000) return cent;
      ctx.addIssue({ code: "custom", message: "Bitte einen Betrag je m² wie 9,50 angeben." });
      return z.NEVER;
    });
  return {
    vergleichsmieteVon: euro(),
    vergleichsmieteBis: euro(),
    vergleichsmieteMittel: euro(),
    vergleichsmieteQuelle: behalten(300, (s) => s),
    vergleichsmieteStand: behalten(20, (s, ctx) => {
      const d = leseDatum(s);
      if (d) return d;
      ctx.addIssue({ code: "custom", message: MELDUNG_DATUM });
      return z.NEVER;
    }),
    vergleichsmieteDokumentId: behalten(50, (s) => s),
    // Paket „mieterhoehung“: womit die Vergleichsmiete begründet wird (§ 558a Abs. 2 BGB)
    vergleichsmieteBegruendung: behalten(50, (s, ctx) => {
      if ((BEGRUENDUNGEN as readonly string[]).includes(s)) return s as Begruendung;
      ctx.addIssue({ code: "custom", message: "Bitte eine Art der Begründung wählen." });
      return z.NEVER;
    }),
  };
}

/** Paket „mieterhoehung“: Quelle und Ende der abgesenkten Kappungsgrenze am Wohnobjekt; fehlt = bleibt, leer = keine Angabe. */
export function kappungsgrenzeFelder() {
  return { kappungsgrenzeQuelle: optText(300).optional(), kappungsgrenzeBis: datumOpt().optional() };
}

/** Paket „schluessel“: Liste aus Art und Anzahl (Prüfung: src/lib/schluessel.ts); fehlt = bleibt, leer oder null = keine Schlüssel */
const schluesselListe = () =>
  z
    .unknown()
    .transform((wert, ctx) => {
      if (wert === undefined) return undefined;
      const { liste, fehler } = pruefeSchluessel(wert);
      for (const f of fehler) ctx.addIssue({ code: "custom", path: f.pfad, message: f.text });
      return fehler.length > 0 ? z.NEVER : liste;
    })
    .optional();

export const wohnungSchema = z.object({
  art: z.enum(EINHEIT_ARTEN, { error: "Bitte Wohnung, Haus oder Stellplatz wählen." }).optional(),
  bezeichnung: pflichtText("Bitte eine Bezeichnung angeben, z. B. „WE 3“.", 100),
  lage: optText(),
  wegNummer: optText(50),
  miteigentumsanteil: optText(50),
  wohnflaecheQm: dezimalOpt(2, 100_000),
  zimmer: dezimalOpt(1, 100),
  grundstuecksflaecheQm: dezimalOpt(2, 10_000_000),
  kaufdatum: datumOpt(),
  kaufpreis: euroOpt(),
  notar: optText(),
  grundbuch: optText(500),
  notiz: optText(2000),
  /** Paket „schreiben2“: Straße und Hausnummer, wenn sie von der des Wohnobjekts abweicht, und Zusatz („App. 3“); fehlt = bleibt */
  anschriftStrasse: optText(200).optional(),
  anschriftZusatz: optText(100).optional(),
  schluessel: schluesselListe(),
  ...vergleichsmieteFelder(),
});

/** Ändern einer Wohnung: nur die übergebenen Felder (Stammdaten oder Kauf). */
export const wohnungAendernSchema = wohnungSchema.partial().extend({
  // Paket „hinweise“: nur beim Ändern (REST/MCP `update_wohnung`); fehlt es, bleibt der Wert.
  ohneAbschreibung: jaNeinOpt(),
  ohneAbschreibungGrund: optText(200).optional(),
});

export const mieterSchema = z
  .object({
    /** Id eines vorhandenen Mieters (beim Ändern); leer = neuer Mieter. */
    id: optText(50),
    name: pflichtText("Bitte den Namen angeben."),
    email: optEmail(),
    telefon: optText(50),
    // Paket „schreiben2“: Anrede in Schreiben (Regeln in src/lib/schreiben/anrede.ts); fehlt = bleibt, leer = keine Angabe
    anrede: z
      .union([z.enum(MIETER_ANREDEN), z.literal("")], { error: "Bitte Herr, Frau, eigene Anredezeile oder keine Angabe wählen." })
      .nullish()
      .transform((w) => (w === undefined ? undefined : w || null)),
    anredeNachname: optText(100).optional(),
    anredeFrei: optText(200).optional(),
    // Paket „interessenten“: Vertragsdaten für den Mietvertrag; fehlt = bleibt, leer = keine Angabe
    geburtsdatum: datumOpt().optional(),
    bisherigeAnschrift: optText(500).optional(),
  })
  .superRefine((m, ctx) => {
    if (m.anrede === "FREI" && !m.anredeFrei) ctx.addIssue({ code: "custom", path: ["anredeFrei"], message: "Bitte die Anredezeile angeben, z. B. „Sehr geehrte Familie Muster“." });
  });

const mietverhaeltnisFelder = z.object({
  beginn: datumPflicht("Bitte den Beginn angeben."),
  ende: datumOpt(),
  kaltmiete: euroPflicht("Bitte die Kaltmiete angeben."),
  nebenkostenVorauszahlung: euroOpt(),
  kaution: euroOpt(),
  notiz: optText(2000),
  /** Paket „nebenkosten“: Zahl der Bewohner (1–99) für den Schlüssel „Personen“; fehlt = bleibt, leer = keine Angabe */
  personen: z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((w, ctx) => {
      if (w === undefined) return undefined;
      if (w === null || (typeof w === "string" && !w.trim())) return null;
      const n = typeof w === "number" ? w : Number(w.trim());
      if (!Number.isInteger(n) || n < 1 || n > 99) {
        ctx.addIssue({ code: "custom", message: "Bitte eine Personenzahl von 1 bis 99 angeben." });
        return z.NEVER;
      }
      return n;
    }),
  /** Paket „schreiben“: Anschrift nach Auszug; fehlt = bleibt, leer = keine Angabe */
  anschriftNachAuszugStrasse: optText(200).optional(),
  anschriftNachAuszugPlz: optText(10).optional(),
  anschriftNachAuszugOrt: optText(100).optional(),
  /** Paket „einstieg2“: „Konto geführt ab“ (Regeln in src/lib/mietkonto/konto-ab.ts); fehlt = bleibt, leer = ab Mietbeginn */
  kontoAb: datumOpt().optional(),
  /** Paket „einstieg2“: Anfangsstand zum Startpunkt (positiv = Rückstand, negativ = Guthaben); fehlt = bleibt, leer = 0 */
  kontoAnfangssaldo: saldoOpt().optional(),
  /** Paket „kaution2“: Rückfrage bei geänderter Mietzeit und versendeter Abrechnung bestätigt; wird nicht gespeichert */
  mietzeitBestaetigt: jaNeinOpt(),
  mieter: z.array(mieterSchema, { error: "Mindestens ein Mieter ist nötig." }).min(1, "Mindestens ein Mieter ist nötig."),
});

export const MELDUNG_ANSCHRIFT_UNVOLLSTAENDIG = "Für die Anschrift nach Auszug bitte Straße und Ort angeben (oder alle Felder leer lassen).";

export const mietverhaeltnisSchema = mietverhaeltnisFelder.superRefine((w, ctx) => {
  if (endeVorBeginn(w)) {
    ctx.addIssue({ code: "custom", path: ["ende"], message: "Das Ende darf nicht vor dem Beginn liegen." });
  }
  // Paket „schreiben“: Anschrift nach Auszug ganz oder gar nicht (nur geprüft, wenn mitgegeben).
  const teile = [w.anschriftNachAuszugStrasse, w.anschriftNachAuszugPlz, w.anschriftNachAuszugOrt];
  if (teile.some((t) => typeof t === "string" && t)) {
    if (!w.anschriftNachAuszugStrasse) ctx.addIssue({ code: "custom", path: ["anschriftNachAuszugStrasse"], message: MELDUNG_ANSCHRIFT_UNVOLLSTAENDIG });
    if (!w.anschriftNachAuszugOrt) ctx.addIssue({ code: "custom", path: ["anschriftNachAuszugOrt"], message: MELDUNG_ANSCHRIFT_UNVOLLSTAENDIG });
  }
});

/** Zeitraum der Selbstnutzung einer Einheit (Paket „Häuser“). */
export const selbstnutzungSchema = z
  .object({
    beginn: datumPflicht("Bitte den Beginn angeben."),
    ende: datumOpt(),
    notiz: optText(2000),
  })
  .superRefine((w, ctx) => {
    if (endeVorBeginn(w)) {
      ctx.addIssue({ code: "custom", path: ["ende"], message: "Das Ende darf nicht vor dem Beginn liegen." });
    }
  });

/** Selbstständiges Haus in einem Schritt: Wohnobjekt ohne WEG mit genau einer Einheit der Art Haus. */
export const hausSchema = z.object({
  name: pflichtText("Bitte einen Namen angeben."),
  strasse: pflichtText("Bitte Straße und Hausnummer angeben."),
  plz: pflichtText("Bitte die Postleitzahl angeben.", 10).regex(/^\d{5}$/, "Bitte eine fünfstellige Postleitzahl angeben."),
  ort: pflichtText("Bitte den Ort angeben."),
  baujahr: ganzzahlOpt(1000, 2100, "Bitte ein Jahr wie 1998 angeben."),
  wohnflaecheQm: dezimalOpt(2, 100_000),
  zimmer: dezimalOpt(1, 100),
  grundstuecksflaecheQm: dezimalOpt(2, 10_000_000),
  /** optional: selbst genutzt ab diesem Tag (legt eine Selbstnutzung ohne Ende an) */
  selbstGenutztAb: datumOpt(),
  notiz: optText(2000),
});

export const beendenSchema = z.object({ ende: datumPflicht("Bitte das Enddatum angeben."), mietzeitBestaetigt: jaNeinOpt() });

/** Paket „interessenten“: Aufgabe „Wohnungsgeberbestätigung ausstellen“ mit anlegen (nur aus dem Formular). */
export const einzugAufgabeSchema = z.object({ wgbAufgabe: jaNeinOpt() });

export type HausverwaltungDaten = z.output<typeof hausverwaltungSchema>;
export type WohnobjektDaten = z.output<typeof wohnobjektSchema>;
export type WohnungDaten = z.output<typeof wohnungSchema>;
export type MietverhaeltnisDaten = z.output<typeof mietverhaeltnisSchema>;
export type SelbstnutzungDaten = z.output<typeof selbstnutzungSchema>;

// ---------------------------------------------------------------------------
// Auswertung
// ---------------------------------------------------------------------------

/** Erste Meldung je Feld; Schlüssel ist der Pfad mit Punkten („mieter.0.name“). */
export function feldFehlerAus(fehler: z.ZodError): Record<string, string> {
  const ergebnis: Record<string, string> = {};
  for (const issue of fehler.issues) {
    const schluessel = issue.path.map(String).join(".") || "_";
    ergebnis[schluessel] ??= issue.message;
  }
  return ergebnis;
}
