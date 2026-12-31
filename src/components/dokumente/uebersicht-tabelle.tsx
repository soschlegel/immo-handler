"use client";

// Zeilen der Liste „Alle Dokumente“ (Paket „dokumente“). Der Titel führt zur Seite des Dokuments, der Ort zu dessen Reiter „Dokumente &
// Post“; Knöpfe öffnen die Datei und den vorhandenen Dialog „Dokument bearbeiten“ (Titel, Art, Ort, Freigabe). Gelöscht wird auf der Seite des
// Dokuments: Nur sie nennt vorher, welche Buchungen ihren Beleg verlieren.
//
// Im Browser gebaut aus schlanken Angaben (Paket „listen“, Muster `BuchungsTabelle`), damit nicht jede Zeile doppelt in der Seite steht.

import { Download, ExternalLink, FileImage, FileText } from "lucide-react";
import { aendereDokumentAktion } from "@/app/(app)/dokumente/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { AKTIONS_ZELLE, KARTE_UNTEN, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { ZeilenAktionen } from "@/components/ui/zeilen-aktionen";
import { VorgangVerweis } from "@/components/vorgang/vorgang-verweis";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { formularName } from "@/lib/formular/adresse";
import { freigabeBezeichnung } from "@/lib/mieter-freigabe";
import type { OrtsOption } from "@/lib/orts-optionen";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { dokumentBearbeitenFelder, dokumentWerte, KATEGORIE_BEZEICHNUNG } from "./felder";
import type { TabellenDokument } from "./uebersicht-zeile";

const DATEI_KNOPF = "-my-2.5 inline-flex size-11 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text";

/** Datum des Dokuments; fehlt es, der Tag des Hochladens, als solcher benannt. */
function Tag({ d }: { d: TabellenDokument }) {
  return d.datum ? formatiereDatum(d.datum) : <span title="Ohne Belegdatum">hochgeladen {formatiereDatum(d.hochgeladen)}</span>;
}

type Felder = Record<"gewoehnlich" | "abrechnung" | "geschuetzt", FeldDefinition[]>;

function DokumentZeile({ d, felder }: { d: TabellenDokument; felder: Felder }) {
  const Icon = d.bild ? FileImage : FileText;
  const art = KATEGORIE_BEZEICHNUNG[d.kategorie] ?? d.kategorie;
  return (
    <Zeile data-dokument={d.id}>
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
              {d.fuerMieter && <Abzeichen ton="akzent">{freigabeBezeichnung(d.ortArt ?? null)}</Abzeichen>}
              {d.beleg && <Abzeichen>Beleg einer Buchung</Abzeichen>}
              {d.ausEmail && <Abzeichen>aus einer E-Mail</Abzeichen>}
            </span>
            {d.vorgang && <VorgangVerweis v={d.vorgang} />}
          </div>
        </div>
      </Zelle>
      <Zelle className={cn(KARTE_UNTEN, "align-top @lg:max-w-0 @lg:min-w-56 @4xl:min-w-72 @7xl:min-w-96")}>
        {d.ort ? (
          <Verweis href={d.ort.href} className="inline-flex max-w-full items-center text-xs max-sm:min-h-10 @lg:inline @lg:text-sm">
            <span className="min-w-0 [overflow-wrap:anywhere]">{d.ort.text}</span>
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
          {d.datei === "laden" && (
            <a href={`/api/dokumente/${d.id}/datei?download=1`} aria-label={`${d.titel} herunterladen`} title="Herunterladen (der Browser zeigt diesen Dateityp nicht an)" className={DATEI_KNOPF}>
              <Download className="size-4" aria-hidden />
            </a>
          )}
          {d.datei === "anzeigen" && (
            <DateiVerweis art="schlicht" href={`/api/dokumente/${d.id}/datei`} aria-label={`${d.titel} öffnen`} title="Öffnen" className={DATEI_KNOPF}>
              <ExternalLink className="size-4" aria-hidden />
            </DateiVerweis>
          )}
          {d.bearbeiten && (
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
                felder={d.geschuetzt ? felder.geschuetzt : d.ortArt === "abrechnung" ? felder.abrechnung : felder.gewoehnlich}
                werte={dokumentWerte({ ...d, ...d.bearbeiten, fuerMieter: d.fuerMieter ?? false }, d.bearbeiten.ort)}
                versteckt={{ id: d.id, baseVersion: String(d.bearbeiten.version) }}
              />
            </ZeilenAktionen>
          )}
        </div>
      </Zelle>
    </Zeile>
  );
}

export function UebersichtTabelle({ dokumente, orte }: { dokumente: TabellenDokument[]; /** Ziele zum Umhängen */ orte: OrtsOption[] }) {
  // Je Fall einmal gebaut: Alle Zeilen teilen sich dieselbe Liste der Orte.
  const felder = { gewoehnlich: dokumentBearbeitenFelder(orte), abrechnung: dokumentBearbeitenFelder(orte, true), geschuetzt: dokumentBearbeitenFelder(orte, false, true) };
  return (
    <Tabelle karten className="karten-spaet">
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
        {dokumente.map((d) => (
          <DokumentZeile key={d.id} d={d} felder={felder} />
        ))}
      </TabellenRumpf>
    </Tabelle>
  );
}
