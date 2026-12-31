// Angaben eines Dokuments für die Tabelle „Alle Dokumente“ im Browser (`UebersichtTabelle`): nur, was die Zeile zeigt. Was nur der Dialog
// „Dokument bearbeiten“ vorbelegt (z. B. die Notiz), geht nur mit, wenn die Person das Dokument ändern darf. Leeres fehlt ganz, damit die
// Seite klein bleibt.

import { abrechnungTitel } from "@/components/abrechnungen/felder";
import { imBrowserAnzeigbar } from "@/lib/dateitypen";
import { ortPfad, ortSchluessel, ortVon, type OrtArt } from "@/lib/dokument-ort";
import type { VorgangAngabe } from "@/lib/vorgang/vorgang";
import type { UebersichtZeile } from "@/server/dienste/dokument-uebersicht";

export interface TabellenDokument {
  id: string;
  titel: string;
  kategorie: string;
  datum: Date | null;
  /** Tag des Hochladens, nur ohne Belegdatum */
  hochgeladen?: Date;
  bild?: true;
  /** wie sich die Datei öffnen lässt; fehlt, wenn die Person sie nicht öffnen darf */
  datei?: "anzeigen" | "laden";
  /** Text und Seite des Orts */
  ort?: { text: string; href: string };
  ortArt?: OrtArt;
  geschuetzt?: true;
  fuerMieter?: true;
  beleg?: true;
  ausEmail?: true;
  vorgang?: Pick<VorgangAngabe, "art" | "titel" | "href">;
  /** nur mit Schreibrecht am Ort: Vorbelegung des Dialogs */
  bearbeiten?: { version: number; ort: string; notiz: string | null; abrechnungsRolle: string | null; loeschenAb: Date | null };
}

/** „Lindenhof · WE 1 · Erika Mustermann“, „Lindenhof“; ohne Ort die E-Mail, an der es hängt. */
function ortVerweis(d: UebersichtZeile): TabellenDokument["ort"] {
  const ort = ortVon(d);
  if (!ort) return d.emailId ? { text: "Anhang einer E-Mail ohne Ort", href: `/postfach/${d.emailId}` } : undefined;
  const w = d.wohnung ?? d.mietverhaeltnis?.wohnung ?? d.abrechnung?.wohnung;
  const teile = [
    d.wohnobjekt?.name ?? w?.wohnobjekt.name,
    w?.bezeichnung,
    d.mietverhaeltnis && (d.mietverhaeltnis.mieter.map((m) => m.name).join(", ") || "Mietverhältnis"),
    d.abrechnung && abrechnungTitel(d.abrechnung),
  ];
  return { text: teile.filter(Boolean).join(" · "), href: ortPfad(ort) };
}

export function tabellenDokument(d: UebersichtZeile): TabellenDokument {
  const eigener = ortVon(d);
  const ort = ortVerweis(d);
  return {
    id: d.id,
    titel: d.titel,
    kategorie: d.kategorie,
    datum: d.datum,
    ...(!d.datum && { hochgeladen: d.erstelltAm }),
    ...(d.mimeTyp.startsWith("image/") && { bild: true as const }),
    ...((!d.geschuetzt || d.bearbeitbar) && { datei: imBrowserAnzeigbar(d.mimeTyp) ? ("anzeigen" as const) : ("laden" as const) }),
    ...(ort && { ort }),
    ...(eigener && { ortArt: eigener.art }),
    ...(d.geschuetzt && { geschuetzt: true as const }),
    ...(d.fuerMieter && { fuerMieter: true as const }),
    ...(d.beleg && { beleg: true as const }),
    ...(d.emailId && eigener && { ausEmail: true as const }),
    ...(d.zuVorgang && { vorgang: { art: d.zuVorgang.art, titel: d.zuVorgang.titel, href: d.zuVorgang.href } }),
    ...(d.bearbeitbar && {
      bearbeiten: { version: d.version, ort: eigener ? ortSchluessel(eigener) : "", notiz: d.notiz, abrechnungsRolle: d.abrechnungsRolle, loeschenAb: d.loeschenAb },
    }),
  };
}
