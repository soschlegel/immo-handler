// Zeilen der Liste „Alle Dokumente“ (Paket „dokumente“). Der Titel führt zur Seite des Dokuments, der Ort zu dessen Reiter „Dokumente &
// Post“; Knöpfe öffnen die Datei und den vorhandenen Dialog „Dokument bearbeiten“ (Titel, Art, Ort, Freigabe). Gelöscht wird auf der Seite des
// Dokuments: Nur sie nennt vorher, welche Buchungen ihren Beleg verlieren.

import { Download, ExternalLink, FileImage, FileText } from "lucide-react";
import { aendereDokumentAktion } from "@/app/(app)/dokumente/aktionen";
import { abrechnungTitel } from "@/components/abrechnungen/felder";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { AKTIONS_ZELLE, KARTE_UNTEN, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { ZeilenAktionen } from "@/components/ui/zeilen-aktionen";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { imBrowserAnzeigbar } from "@/lib/dateitypen";
import { ortPfad, ortSchluessel, ortVon } from "@/lib/dokument-ort";
import { formularName } from "@/lib/formular/adresse";
import { freigabeBezeichnung } from "@/lib/mieter-freigabe";
import type { OrtsOption } from "@/lib/orts-optionen";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import type { UebersichtZeile } from "@/server/dienste/dokument-uebersicht";
import { VorgangVerweis } from "@/components/vorgang/vorgang-verweis";
import { dokumentBearbeitenFelder, dokumentWerte, KATEGORIE_BEZEICHNUNG } from "./felder";

/** „Lindenhof · WE 1 · Erika Mustermann“, „Lindenhof“; ohne Ort die E-Mail, an der es hängt. */
function ortVerweis(d: UebersichtZeile): { text: string; href: string } | null {
  const ort = ortVon(d);
  if (!ort) return d.emailId ? { text: "Anhang einer E-Mail ohne Ort", href: `/postfach/${d.emailId}` } : null;
  const w = d.wohnung ?? d.mietverhaeltnis?.wohnung ?? d.abrechnung?.wohnung;
  const teile = [
    d.wohnobjekt?.name ?? w?.wohnobjekt.name,
    w?.bezeichnung,
    d.mietverhaeltnis && (d.mietverhaeltnis.mieter.map((m) => m.name).join(", ") || "Mietverhältnis"),
    d.abrechnung && abrechnungTitel(d.abrechnung),
  ];
  return { text: teile.filter(Boolean).join(" · "), href: ortPfad(ort) };
}

/** Datum des Dokuments; fehlt es, der Tag des Hochladens, als solcher benannt. */
function Tag({ d }: { d: UebersichtZeile }) {
  return d.datum ? formatiereDatum(d.datum) : <span title="Ohne Belegdatum">hochgeladen {formatiereDatum(d.erstelltAm)}</span>;
}

export function UebersichtListe({ dokumente, orte }: { dokumente: UebersichtZeile[]; /** Ziele zum Umhängen */ orte: OrtsOption[] }) {
  // Je Fall einmal gebaut: Alle Zeilen teilen sich dieselbe Liste der Orte.
  const felder = { gewoehnlich: dokumentBearbeitenFelder(orte), abrechnung: dokumentBearbeitenFelder(orte, true), geschuetzt: dokumentBearbeitenFelder(orte, false, true) };
  return (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          <KopfZelle>Dokument</KopfZelle>
          <KopfZelle>Ort</KopfZelle>
          <KopfZelle className={spalte("alleDokumente", "art")}>Art</KopfZelle>
          <KopfZelle className={spalte("alleDokumente", "datum")}>Datum</KopfZelle>
          <KopfZelle rechts>
            <span className="sr-only">Aktionen</span>
          </KopfZelle>
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {dokumente.map((d) => {
          const Icon = d.mimeTyp.startsWith("image/") ? FileImage : FileText;
          const ort = ortVerweis(d);
          const eigener = ortVon(d);
          const art = KATEGORIE_BEZEICHNUNG[d.kategorie] ?? d.kategorie;
          return (
            <Zeile key={d.id} data-dokument={d.id}>
              <Zelle className="w-full max-w-0 align-top">
                <div className="flex items-start gap-2.5">
                  <Icon className="mt-0.5 size-4 shrink-0 text-gedaempft" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <ZeilenLink href={`/dokumente/${d.id}`} title={d.titel} className="[overflow-wrap:anywhere]">
                      <span className="line-clamp-2">{d.titel}</span>
                    </ZeilenLink>
                    <span className={cn(stattSpalte("alleDokumente", "datum"), "block text-xs text-gedaempft")}>
                      {art} · <Tag d={d} />
                    </span>
                    <span className="mt-1 flex flex-wrap gap-1.5 empty:hidden">
                      {d.geschuetzt && <Abzeichen>geschützt</Abzeichen>}
                      {d.fuerMieter && <Abzeichen ton="akzent">{freigabeBezeichnung(eigener?.art ?? null)}</Abzeichen>}
                      {d.beleg && <Abzeichen>Beleg einer Buchung</Abzeichen>}
                      {d.emailId && eigener && <Abzeichen>aus einer E-Mail</Abzeichen>}
                    </span>
                    {d.zuVorgang && <VorgangVerweis v={d.zuVorgang} />}
                  </div>
                </div>
              </Zelle>
              <Zelle className={cn(KARTE_UNTEN, "align-top @lg:max-w-0 @lg:min-w-56 @4xl:min-w-72 @7xl:min-w-96")}>
                {ort ? (
                  <Verweis href={ort.href} className="inline-flex max-w-full items-center text-xs max-sm:min-h-10 @lg:inline @lg:text-sm">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{ort.text}</span>
                  </Verweis>
                ) : (
                  <span className="text-gedaempft">ohne Ort</span>
                )}
              </Zelle>
              <Zelle className={cn(spalte("alleDokumente", "art"), "align-top whitespace-nowrap text-gedaempft")}>{art}</Zelle>
              <Zelle className={cn(spalte("alleDokumente", "datum"), "align-top whitespace-nowrap text-gedaempft tabular-nums")}>
                <Tag d={d} />
              </Zelle>
              <Zelle rechts className={cn(AKTIONS_ZELLE, "whitespace-nowrap")}>
                <div className="flex items-center justify-end">
                  {(!d.geschuetzt || d.bearbeitbar) && !imBrowserAnzeigbar(d.mimeTyp) && (
                    <a
                      href={`/api/dokumente/${d.id}/datei?download=1`}
                      aria-label={`${d.titel} herunterladen`}
                      title="Herunterladen (der Browser zeigt diesen Dateityp nicht an)"
                      className="-my-2.5 inline-flex size-11 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text"
                    >
                      <Download className="size-4" aria-hidden />
                    </a>
                  )}
                  {(!d.geschuetzt || d.bearbeitbar) && imBrowserAnzeigbar(d.mimeTyp) && (
                    <DateiVerweis
                      art="schlicht"
                      href={`/api/dokumente/${d.id}/datei`}
                      aria-label={`${d.titel} öffnen`}
                      title="Öffnen"
                      className="-my-2.5 inline-flex size-11 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text"
                    >
                      <ExternalLink className="size-4" aria-hidden />
                    </DateiVerweis>
                  )}
                  {d.bearbeitbar && (
                    <ZeilenAktionen name={d.titel}>
                      <FormularDialog
                        adresse={formularName("dokument", d.id)}
                        knopf={`${d.titel} bearbeiten`}
                        knopfVariante="geist"
                        icon="stift"
                        nurIcon
                        titel="Dokument bearbeiten"
                        beschreibung={d.geschuetzt ? undefined : "Über „Gehört zu“ lässt sich das Dokument umhängen."}
                        aktion={aendereDokumentAktion}
                        felder={d.geschuetzt ? felder.geschuetzt : eigener?.art === "abrechnung" ? felder.abrechnung : felder.gewoehnlich}
                        werte={dokumentWerte(d, eigener ? ortSchluessel(eigener) : "")}
                        versteckt={{ id: d.id, baseVersion: String(d.version) }}
                      />
                    </ZeilenAktionen>
                  )}
                </div>
              </Zelle>
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
