// Angaben eines Mietvertrags aus dem Bestand: Vermieter, Konto, Mietsache und Umlagevorgabe der Einheit, dazu Miete und Mieter vom Aufrufer.
// Einzige Stelle für Vertragsentwurf am Interessenten, echten Vertragsentwurf und Vertragsbedingungen der Neuvermietung (Paket „bedingungen“,
// vorher in src/server/dienste/mietvertraege.ts). Rechte prüfen die Dienste vorher; die Sicht entscheidet nur, welche Angaben des Vermieters
// diese Person bekommt.

import type { Prisma } from "@/generated/prisma/client";
import { formatiereIban } from "@/lib/iban";
import { leseUmlage } from "@/lib/mietvertrag/umlage";
import { vorbelegung, type VorbelegungsModell } from "@/lib/mietvertrag/vorbelegung";
import { leseSchluesselliste } from "@/lib/schluessel";
import { geltendeBank } from "@/lib/schreiben/bankverbindung";
import { mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { RegelFehler } from "@/server/access/fehler";
import { handeltFuer, type Sicht } from "@/server/access/sicht";
import type { db, Tx } from "@/server/db";
import { vermieterDerEinheit, type VermieterDerEinheit } from "@/server/eigentum/wirksam";
import { ladeOrtsBank } from "@/server/schreiben/bank";

type Client = Tx | typeof db;

export const WOHNUNG_AUSWAHL = {
  id: true,
  art: true,
  bezeichnung: true,
  lage: true,
  wohnflaecheQm: true,
  zimmer: true,
  grundstuecksflaecheQm: true,
  wegNummer: true,
  miteigentumsanteil: true,
  anschriftStrasse: true,
  anschriftZusatz: true,
  schluessel: true,
  wohnobjekt: { select: { id: true, name: true, strasse: true, plz: true, ort: true, umlageVorgabe: true } },
} as const satisfies Prisma.WohnungSelect;
export type VertragsWohnung = Prisma.WohnungGetPayload<{ select: typeof WOHNUNG_AUSWAHL }>;

/**
 * Eingeschränkte Sicht (Paket „sicher“): Von Eigentümern, für die die Person nicht handelt, übernimmt die Vorbelegung
 * nur Name und Anschrift (der Vertragskopf braucht sie); Vertreter, E-Mail, Telefon und Bankverbindung bleiben leer.
 * Uneingeschränkt und beim Betreiber unverändert (wie die Konten zur Wahl in `holeMietvertragsentwurf`).
 */
function nurErlaubteVermieterAngaben<T extends { id: string; name: string; anschrift: string }>(sicht: Sicht, quelle: string, vermieter: T[]): T[] {
  if (quelle !== "eigentuemer") return vermieter;
  return vermieter.map((v) =>
    handeltFuer(sicht, v.id)
      ? v
      : { ...v, vertretenDurch: null, email: null, telefon: null, iban: null, kontoinhaber: null, bank: null },
  );
}

/** Anschrift der Mietsache wie in allen Schreiben (Paket „nacharbeit3“): Straße und Zusatz der Einheit, PLZ und Ort vom Wohnobjekt. */
export function mietsacheVon(w: VertragsWohnung) {
  const a = mietsacheAnschrift(w, w.wohnobjekt);
  return { ...a, strasse: a.strasse.slice(0, 200) };
}

export interface Kontowahl {
  /** Konto für die Miete laut `geltendeBank`; null = keins hinterlegt oder nicht sichtbar */
  gilt: { herkunft: string; iban: string; inhaber: string; bank: string } | null;
  /** Es gilt ein Konto, das diese Person nicht sehen darf. */
  verborgen: boolean;
}

/**
 * Konto für die Miete (Paket „nacharbeit3“): dieselbe Regel wie in allen Schreiben (`geltendeBank`: Einheit → Wohnobjekt →
 * Vermieter; der Betreiber nur, wenn kein Eigentümer zugeordnet ist). Sicht wie an der Karte „Konto für Mietzahlungen“ bzw.
 * am Eigentümer. Fehlt am Ort der Kontoinhaber, bleibt er leer (Pflichtfeld im Vertrag) – die App rät ihn nicht.
 */
export async function kontoFuer(client: Client, sicht: Sicht, w: { id: string; bezeichnung: string; wohnobjekt: { name: string } }, v: VermieterDerEinheit): Promise<Kontowahl> {
  const g = geltendeBank(await ladeOrtsBank(client, w.id), v.vermieter);
  if (!g) return { gilt: null, verborgen: false };
  const angaben = { iban: g.iban, bank: g.bank ?? "" };
  if (g.quelle === "vermieter") {
    const geber = v.vermieter.find((x) => x.iban)!;
    if (v.quelle === "eigentuemer" && !handeltFuer(sicht, geber.id)) return { gilt: null, verborgen: true };
    return { gilt: { ...angaben, herkunft: geber.name, inhaber: g.kontoinhaber ?? geber.name }, verborgen: false };
  }
  if (sicht.bereich && !v.vermieter.some((x) => x.id && handeltFuer(sicht, x.id))) return { gilt: null, verborgen: true };
  const herkunft = g.quelle === "einheit" ? `Einheit ${w.bezeichnung}` : `Wohnobjekt ${w.wohnobjekt.name}`;
  return { gilt: { ...angaben, herkunft, inhaber: g.kontoinhaber ?? "" }, verborgen: false };
}

/** Paket „Häuser“: Der Mustertext ist ein Wohnraummietvertrag. */
export const MELDUNG_STELLPLATZ =
  "Der Mustertext der App ist ein Wohnraummietvertrag und passt nicht für einen Stellplatz oder eine Garage. Bitte einen eigenen Vertrag als Dokument ablegen.";

/** Angaben eines Vertrags aus dem Bestand: Vermieter, Konto und Mietsache der Einheit, dazu Miete und Mieter vom Aufrufer (Rechte prüft er vorher). */
export async function bestandsAngaben(
  client: Client,
  sicht: Sicht,
  w: VertragsWohnung,
  miete: VorbelegungsModell["mietverhaeltnis"],
  mieter: VorbelegungsModell["mieter"],
) {
  if (w.art === "STELLPLATZ") throw new RegelFehler(MELDUNG_STELLPLATZ);
  const v = await vermieterDerEinheit(client, w.id);
  const konto = await kontoFuer(client, sicht, w, v);
  const angaben = vorbelegung({
    vermieter: nurErlaubteVermieterAngaben(sicht, v.quelle, v.vermieter),
    mietsache: mietsacheVon(w),
    konto: konto.gilt ?? { iban: "", inhaber: konto.verborgen ? "" : (v.vermieter[0]?.name ?? ""), bank: "" },
    wohnung: {
      art: w.art,
      bezeichnung: w.bezeichnung,
      lage: w.lage,
      wohnflaecheQm: w.wohnflaecheQm?.toString() ?? null,
      zimmer: w.zimmer?.toString() ?? null,
      grundstuecksflaecheQm: w.grundstuecksflaecheQm?.toString() ?? null,
      wegNummer: w.wegNummer,
      miteigentumsanteil: w.miteigentumsanteil,
      schluessel: leseSchluesselliste(w.schluessel),
    },
    mietverhaeltnis: miete,
    mieter,
    umlage: leseUmlage(w.wohnobjekt.umlageVorgabe),
  });
  return { angaben, v, konto };
}

/** Konten zur Wahl im Formular: zuerst das geltende (Einheit, Wohnobjekt oder Vermieter), dann die übrigen Vermieter mit IBAN, für die die Person handelt. */
export function kontenZurWahl(sicht: Sicht, v: VermieterDerEinheit, gilt: Kontowahl["gilt"]) {
  return [
    ...(gilt ? [{ name: gilt.herkunft, iban: formatiereIban(gilt.iban), inhaber: gilt.inhaber, bank: gilt.bank, gilt: true }] : []),
    ...v.vermieter
      .filter((x) => x.iban && x.iban !== gilt?.iban && (v.quelle !== "eigentuemer" || handeltFuer(sicht, x.id)))
      .map((x) => ({ name: x.name, iban: formatiereIban(x.iban as string), inhaber: x.kontoinhaber ?? x.name, bank: x.bank ?? "", gilt: false })),
  ];
}
