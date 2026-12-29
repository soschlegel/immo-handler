"use client";

// Zeilen der Dokumentenliste (Paket „dokumente2“; Paket „objektseite“: niedriger, der Hinweis auf einen technischen Titel ist nur
// noch ein Zeichen in der zweiten Zeile, die Vorschläge stehen gesammelt in `titel-sammlung.tsx`).

import { ChevronRight, Download, FileImage, FileText, Mail, TextCursorInput } from "lucide-react";
import { useState, type ReactNode } from "react";
import { EintragMarke } from "@/components/formular/detailfeld";
import { MailSymbolKnopf } from "@/components/mail/mail-symbol-knopf";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { AKTIONS_ZELLE, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenLink } from "@/components/ui/verweis";
import { istRolle, ROLLE_BEZEICHNUNG } from "@/lib/abrechnungs-rolle";
import { cn } from "@/lib/cn";
import { datumZuEingabe, heute } from "@/lib/datum";
import type { OrtArt } from "@/lib/dokument-ort";
import { standVon } from "@/lib/dokumente/eintrag";
import { fassungenText, type Fassungen } from "@/lib/dokumente/fassungen";
import type { ListenDokument } from "@/lib/dokumente/listen-dokument";
import { freigabeBezeichnung } from "@/lib/mieter-freigabe";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { groesseText, KATEGORIE_BEZEICHNUNG, KI_STATUS } from "./felder";

const tag = (datum: string | null) => datum?.split("-").reverse().join(".") ?? "–";
const DATEI_ART: Record<string, string> = { "application/pdf": "PDF", "image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WebP", "image/tiff": "TIFF", "text/plain": "Text" };

/** Die neueste Fassung als Zeile; ältere erscheinen darunter eingerückt, wenn aufgeklappt. */
export function DokumentEintragZeilen({ f, ortArt, schreiben }: { f: Fassungen<ListenDokument>; ortArt: OrtArt; schreiben: boolean }) {
  const [offen, setOffen] = useState(false);
  const { neueste, aeltere } = f;
  const freigegeben = aeltere.filter((d) => d.fuerMieter).length;
  return (
    <>
      <DokumentZeile d={neueste} ortArt={ortArt} schreiben={schreiben}>
        {aeltere.length > 0 && (
          <button
            type="button"
            aria-expanded={offen}
            onClick={() => setOffen(!offen)}
            className="-ml-1 mt-1 inline-flex min-h-8 max-sm:min-h-10 items-center gap-1 rounded-md px-1 text-left text-xs font-medium text-akzent hover:underline"
          >
            <ChevronRight className={cn("size-3.5 shrink-0 transition-transform", offen && "rotate-90")} aria-hidden />
            {fassungenText(aeltere.length)}
            {freigegeben > 0 && ` (${freigegeben} für Mieter freigegeben)`}
          </button>
        )}
      </DokumentZeile>
      {offen && aeltere.map((d) => <DokumentZeile key={d.id} d={d} ortArt={ortArt} schreiben={schreiben} aeltere />)}
    </>
  );
}

function DokumentZeile({ d, ortArt, schreiben, aeltere = false, children }: { d: ListenDokument; ortArt: OrtArt; schreiben: boolean; aeltere?: boolean; children?: ReactNode }) {
  const Icon = d.mimeTyp.startsWith("image/") ? FileImage : FileText;
  const ki = KI_STATUS[d.kiStatus];
  const stand = standVon({ ...d, fuerMieter: false });
  const kategorie = KATEGORIE_BEZEICHNUNG[d.kategorie] ?? d.kategorie;
  return (
    <Zeile data-dokument={d.id} data-fassung={aeltere ? "aeltere" : undefined}>
      <Zelle className={cn("w-full max-w-0", aeltere && "pl-10")}>
        <div className="flex items-start gap-2.5">
          <Icon className="mt-0.5 size-4 shrink-0 text-gedaempft" aria-hidden />
          <div className="min-w-0 flex-1">
            <EintragMarke name={`dokument-zeile:${d.id}`} />
            <ZeilenLink href={`/dokumente/${d.id}`} title={d.titel} className="[overflow-wrap:anywhere]">
              {/* innen gekürzt: Der Link hat in Karten Innenabstand, dort schiene sonst die dritte Zeile durch. */}
              <span className="line-clamp-2">{d.titel}</span>
            </ZeilenLink>
            <span className="block text-xs text-gedaempft" title={d.dateiname}>
              {d.datum && <span className={stattSpalte("dokumente", "datum")}>{tag(d.datum)} · </span>}
              <span className={stattSpalte("dokumente", "kategorie")}>{kategorie}</span>
              {/* Am Handy eine Zeile: Dateityp und Größe stehen auf der Seite des Dokuments. */}
              <span className="hidden @lg:inline">
                <span className={stattSpalte("dokumente", "kategorie")}> · </span>
                {DATEI_ART[d.mimeTyp] ?? "Datei"}, {groesseText(d.groesse)}
              </span>
              {schreiben && d.titelVorschlag && (
                <span title="Titel sieht nach Dateiname aus" data-technischer-titel>
                  {" "}
                  · <TextCursorInput className="inline size-3.5 align-[-0.15em] text-warnung" aria-hidden />
                  <span className="sr-only">Titel sieht nach Dateiname aus</span>
                </span>
              )}
            </span>
            {(istRolle(d.abrechnungsRolle) || d.fuerMieter || stand.length > 0 || d.geschuetzt || d.loeschenAb) && (
              <span className="mt-1 flex flex-wrap gap-1.5">
                {istRolle(d.abrechnungsRolle) && <Abzeichen ton="neutral">{ROLLE_BEZEICHNUNG[d.abrechnungsRolle]}</Abzeichen>}
                {stand.map((s) => (
                  <Abzeichen key={s.text} ton={s.ton}>
                    {s.text}
                  </Abzeichen>
                ))}
                {d.geschuetzt && <Abzeichen ton="neutral">geschützt</Abzeichen>}
                {d.loeschenAb && <Abzeichen ton={d.loeschenAb <= datumZuEingabe(heute()) ? "fehler" : "neutral"}>zu löschen ab {tag(d.loeschenAb)}</Abzeichen>}
                {d.fuerMieter && <Abzeichen ton="akzent">{freigabeBezeichnung(ortArt)}</Abzeichen>}
              </span>
            )}
            {d.anAbrechnung && (
              <span className="block text-xs text-gedaempft">liegt an der Nebenkostenabrechnung {d.anAbrechnung.jahr}</span>
            )}
            {d.versand?.map((v) => (
              <span key={v} className="mt-0.5 flex items-start gap-1.5 text-xs text-gedaempft" data-versandvermerk>
                <Mail className="mt-0.5 size-3 shrink-0" aria-hidden />
                <span className="min-w-0 [overflow-wrap:anywhere]">{v}</span>
              </span>
            ))}
            {d.notiz && <Klapptext text={d.notiz} zeilenumbrueche className="mt-1 text-xs text-gedaempft" />}
            {children}
          </div>
        </div>
      </Zelle>
      <Zelle className={cn(spalte("dokumente", "datum"), "text-gedaempft tabular-nums")}>{tag(d.datum)}</Zelle>
      <Zelle className={cn(spalte("dokumente", "kategorie"), "whitespace-nowrap text-gedaempft")}>{kategorie}</Zelle>
      <Zelle className={spalte("dokumente", "ki")}>{d.kiStatus !== "KEINE" && ki ? <Abzeichen ton={ki.ton}>{ki.text}</Abzeichen> : null}</Zelle>
      <Zelle rechts className={cn(AKTIONS_ZELLE, "w-12 align-middle whitespace-nowrap")}>
        {schreiben && !d.geschuetzt && <MailSymbolKnopf ziel={{ dokumentId: d.id }} name={`${d.titel} per E-Mail senden`} />}
        {(!d.geschuetzt || schreiben) && (
          <a
            href={`/api/dokumente/${d.id}/datei?download=1`}
            aria-label={`${d.titel} herunterladen`}
            className="-my-2 inline-flex size-11 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text"
          >
            <Download className="size-4" aria-hidden />
          </a>
        )}
      </Zelle>
    </Zeile>
  );
}
