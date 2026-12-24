import { Download, FileImage, FileText } from "lucide-react";
import Link from "next/link";
import { legeDokumentAnAktion } from "@/app/(app)/dokumente/aktionen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { EintragMarke } from "@/components/formular/detailfeld";
import { AKTIONS_ZELLE, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { cn } from "@/lib/cn";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { istRolle, nachRolleSortiert, ROLLE_BEZEICHNUNG } from "@/lib/abrechnungs-rolle";
import { formatiereDatum } from "@/lib/datum";
import { ortSchluessel, type Ort } from "@/lib/dokument-ort";
import { freigabeBezeichnung } from "@/lib/mieter-freigabe";
import { dokumentFelder, groesseText, KATEGORIE_BEZEICHNUNG, KI_STATUS } from "./felder";
import { UploadDialog } from "./upload-dialog";

export interface DokumentZeile {
  id: string;
  titel: string;
  kategorie: string;
  datum: Date | null;
  dateiname: string;
  mimeTyp: string;
  groesse: number;
  kiStatus: string;
  fuerMieter?: boolean;
  abrechnungsRolle?: string | null;
  notiz?: string | null;
  erstelltAm: Date;
  /** Paket „steuer“: Schreiben einer Nebenkostenabrechnung in der Liste des Mietverhältnisses (liegt an der Abrechnung) */
  anAbrechnung?: { id: string; jahr: number } | null;
}

/** Dokumente eines Orts mit Upload-Dialog (für alle Orte gleich). */
export function DokumentenListe({
  dokumente,
  ort,
  schreiben,
  standardKategorie,
  ueberschrift,
}: {
  dokumente: DokumentZeile[];
  ort: Ort;
  schreiben: boolean;
  standardKategorie?: string;
  /** Überschrift über der Liste (ohne: nur der Knopf). */
  ueberschrift?: string;
}) {
  // An einer Abrechnung: Rolle beim Hochladen wählbar, Liste nach Rolle sortiert.
  const anAbrechnung = ort.art === "abrechnung";
  const upload = schreiben ? (
    <UploadDialog aktion={legeDokumentAnAktion} felder={dokumentFelder(standardKategorie, anAbrechnung)} ort={ortSchluessel(ort)} />
  ) : null;
  const liste = anAbrechnung ? nachRolleSortiert(dokumente) : dokumente;

  return (
    <section aria-label={ueberschrift ?? "Dokumente"} className="@container min-w-0">
      {(ueberschrift || (upload && dokumente.length > 0)) && (
        <div className="mb-3 flex items-center justify-between gap-4">
          {ueberschrift ? <h2 className="text-base font-semibold tracking-tight">{ueberschrift}</h2> : <span />}
          {dokumente.length > 0 && upload}
        </div>
      )}
      {dokumente.length === 0 ? (
        <LeererZustand
          icon={FileText}
          titel="Noch keine Dokumente"
          text={schreiben ? "Verträge, Schreiben und Abrechnungen als PDF oder Bild hochladen." : undefined}
          aktion={upload}
          className="py-10"
        />
      ) : (
        <Tabelle karten>
          <TabellenKopf>
            <tr>
              <KopfZelle>Dokument</KopfZelle>
              <KopfZelle className={spalte("dokumente", "kategorie")}>Kategorie</KopfZelle>
              <KopfZelle className={spalte("dokumente", "datum")}>Datum</KopfZelle>
              <KopfZelle className={spalte("dokumente", "ki")}>KI</KopfZelle>
              <KopfZelle rechts>
                <span className="sr-only">Herunterladen</span>
              </KopfZelle>
            </tr>
          </TabellenKopf>
          <TabellenRumpf>
            {liste.map((d) => {
              const Icon = d.mimeTyp.startsWith("image/") ? FileImage : FileText;
              const ki = KI_STATUS[d.kiStatus];
              return (
                <Zeile key={d.id}>
                  <Zelle className="w-full max-w-0">
                    <div className="flex items-start gap-2.5">
                      <Icon className="mt-0.5 size-4 shrink-0 text-gedaempft" aria-hidden />
                      <div className="min-w-0">
                        <EintragMarke name={`dokument-zeile:${d.id}`} />
                        <Link
                          href={`/dokumente/${d.id}`}
                          className="block truncate font-medium underline-offset-4 hover:text-akzent hover:underline"
                        >
                          {d.titel}
                        </Link>
                        <span className="block truncate text-xs text-gedaempft">
                          <span className={stattSpalte("dokumente", "kategorie")}>{KATEGORIE_BEZEICHNUNG[d.kategorie]} · </span>
                          {d.dateiname} · {groesseText(d.groesse)}
                        </span>
                        {(istRolle(d.abrechnungsRolle) || d.fuerMieter) && (
                          <span className="mt-1 flex flex-wrap gap-1.5">
                            {istRolle(d.abrechnungsRolle) && <Abzeichen ton="neutral">{ROLLE_BEZEICHNUNG[d.abrechnungsRolle]}</Abzeichen>}
                            {d.fuerMieter && <Abzeichen ton="akzent">{freigabeBezeichnung(ort.art)}</Abzeichen>}
                          </span>
                        )}
                        {d.anAbrechnung && (
                          <Link href={`/abrechnungen/${d.anAbrechnung.id}`} className="block text-xs text-akzent underline-offset-4 hover:underline">
                            liegt an der Nebenkostenabrechnung {d.anAbrechnung.jahr}
                          </Link>
                        )}
                        {d.notiz && <Klapptext text={d.notiz} zeilenumbrueche className="mt-1 text-xs text-gedaempft" />}
                      </div>
                    </div>
                  </Zelle>
                  <Zelle className={cn(spalte("dokumente", "kategorie"), "whitespace-nowrap text-gedaempft")}>{KATEGORIE_BEZEICHNUNG[d.kategorie]}</Zelle>
                  <Zelle className={cn(spalte("dokumente", "datum"), "text-gedaempft tabular-nums")}>
                    {formatiereDatum(d.datum) || "–"}
                  </Zelle>
                  <Zelle className={spalte("dokumente", "ki")}>
                    {d.kiStatus !== "KEINE" && ki ? <Abzeichen ton={ki.ton}>{ki.text}</Abzeichen> : null}
                  </Zelle>
                  <Zelle rechts className={cn(AKTIONS_ZELLE, "w-12 align-middle")}>
                    <a
                      href={`/api/dokumente/${d.id}/datei?download=1`}
                      aria-label={`${d.titel} herunterladen`}
                      className="-my-2 inline-flex size-11 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text"
                    >
                      <Download className="size-4" aria-hidden />
                    </a>
                  </Zelle>
                </Zeile>
              );
            })}
          </TabellenRumpf>
        </Tabelle>
      )}
    </section>
  );
}
