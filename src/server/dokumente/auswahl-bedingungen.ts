// Welche Dokumente ein Dialog überhaupt anbieten darf (Paket „dokumente2“) – je Quelle eine Bedingung, die der Dienst des
// Dialogs und die Suche der Dokumentauswahl gemeinsam nutzen. Dieselben Regeln prüfen die Dienste beim Speichern. Was davon
// zuerst erscheint, steht in `src/lib/dokumente/passend.ts`; Rechte und Bereich setzt der Dienst dazu.

import type { Prisma } from "@/generated/prisma/client";
import { OHNE_VORGANG } from "@/lib/vorgang/vorgang";
import type { KATEGORIEN } from "@/server/dienste/dokument-schemata";

type Mv = { id: string; wohnungId: string };
type Wo = Prisma.DokumentWhereInput;

const amMvOderEinheit = (mv: Mv): Wo => ({ OR: [{ mietverhaeltnisId: mv.id }, { wohnungId: mv.wohnungId }] });

/** Unterschriebenes Exemplar, Nachtrag, Anlage: ohne erzeugte Vertrags-PDFs und ohne schon verknüpfte. */
export const vertragsDokumentWahl = (mv: Mv): Wo => ({
  ...amMvOderEinheit(mv),
  mietvertragsentwuerfe: { none: {} },
  aufhebungsvertraege: { none: {} },
  vertragsunterschrift: { is: null },
});

/** Kündigungsschreiben: von der App erzeugte Schreiben und Verträge sind nie die Kündigung. */
export const kuendigungsDokumentWahl = (mv: Mv): Wo => ({
  ...amMvOderEinheit(mv),
  kategorie: { in: ["KORRESPONDENZ", "SONSTIGES", "MIETVERTRAG"] satisfies (typeof KATEGORIEN)[number][] },
  kuendigungsBestaetigungen: { none: {} },
  mahnschreiben: { none: {} },
  mieterhoehungen: { none: {} },
  mietvertragsentwuerfe: { none: {} },
  aufhebungsvertraege: { none: {} },
});

/** Dokumente, die zum Haus eines Schadens gehören: am Objekt und an der Einheit bzw. allen Einheiten samt Mietverhältnissen. */
export const dokumentAmHaus = (z: { wohnobjektId: string; wohnungId: string | null }): Wo => {
  const einheit = z.wohnungId ? { id: z.wohnungId } : { wohnobjektId: z.wohnobjektId };
  return { OR: [{ wohnobjektId: z.wohnobjektId }, { wohnung: einheit }, { mietverhaeltnis: { wohnung: einheit } }] };
};

/** Dokumente des Hauses, die noch zu keinem Vorgang gehören (höchstens einer je Dokument, Paket „vorgang“). */
export const schadenDokumentWahl = (z: Parameters<typeof dokumentAmHaus>[0]): Wo => ({ AND: [OHNE_VORGANG, dokumentAmHaus(z)] });

/** Dokumente am Kaufobjekt und darunter, ohne Fotos. */
export const unterlagenDokumentWahl = (wohnobjektId: string): Wo => {
  const w = { wohnobjektId };
  return { kategorie: { not: "FOTO" }, OR: [w, { wohnung: w }, { mietverhaeltnis: { wohnung: w } }, { abrechnung: { wohnung: w } }] };
};

/**
 * Anhang einer ausgehenden E-Mail (Paket „mailversand“): am Schreiben an die Mieter nur, was zu ihrem Mietverhältnis gehört; an einer Antwort
 * und an der E-Mail zu einem Dokument (Paket „pdfversand“) alles mit einem Ort. Ein Auftrag trägt nur Fotos des Schadens, eine E-Mail an
 * einen Interessenten nur sein Schreiben (null). Geschützte Dokumente nie.
 */
export function mailDokumentWahl(m: { art: string; mietverhaeltnisId: string | null }): Wo | null {
  if (m.art === "SCHREIBEN" && m.mietverhaeltnisId) return { geschuetzt: false, OR: [{ mietverhaeltnisId: m.mietverhaeltnisId }, { abrechnung: { mietverhaeltnisId: m.mietverhaeltnisId } }] };
  return m.art === "ANTWORT" || m.art === "DOKUMENT" ? { AND: [{ geschuetzt: false }, MIT_ORT] } : null;
}

/** Irgendein Ort (Anhänge ohne Zuordnung sind keine Belege). */
export const MIT_ORT: Wo = { OR: [{ wohnobjektId: { not: null } }, { wohnungId: { not: null } }, { mietverhaeltnisId: { not: null } }, { abrechnungId: { not: null } }] };
