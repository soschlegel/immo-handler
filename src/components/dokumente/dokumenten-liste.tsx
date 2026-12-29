import { FileText } from "lucide-react";
import { legeDokumentAnAktion } from "@/app/(app)/dokumente/aktionen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Verweis } from "@/components/ui/verweis";
import { nachRolleSortiert } from "@/lib/abrechnungs-rolle";
import { ortSchluessel, type Ort } from "@/lib/dokument-ort";
import type { TitelOrt } from "@/lib/dokumente/titel";
import { alleDokumenteHref } from "@/lib/dokumente/uebersicht-filter";
import { listenVorschau } from "@/lib/dokumente/kurz";
import { NACHLADEN_AB } from "@/lib/kurzliste";
import type { MailVermerk } from "@/lib/mail/vermerk";
import { alsListenDokumente, listenStand, type GeladeneDokumente } from "@/server/dokumente/listen-dokumente";
import { DokumentenAbschnitte } from "./dokumenten-abschnitte";
import { dokumentFelder } from "./felder";
import { UploadDialog } from "./upload-dialog";

/** Dokumente eines Orts mit Upload-Dialog (für alle Orte gleich): Abschnitte und Filter, an einer Abrechnung nach Rolle. */
export function DokumentenListe({
  dokumente,
  ort,
  titelOrt,
  schreiben,
  standardKategorie,
  ueberschrift,
  vermerke,
}: {
  dokumente: GeladeneDokumente;
  ort: Ort;
  /** Name des Orts für den Titelvorschlag beim Hochladen */
  titelOrt: Omit<TitelOrt, "art">;
  schreiben: boolean;
  standardKategorie?: string;
  /** Überschrift über der Liste (ohne: nur der Knopf). */
  ueberschrift?: string;
  /** Paket „mailversand“: Versandvermerke je Dokument */
  vermerke?: ReadonlyMap<string, MailVermerk[]>;
}) {
  // An einer Abrechnung: Rolle beim Hochladen wählbar, Liste nach Rolle sortiert.
  const anAbrechnung = ort.art === "abrechnung";
  const upload = schreiben ? (
    <UploadDialog aktion={legeDokumentAnAktion} felder={dokumentFelder(standardKategorie, anAbrechnung, { ort: { art: ort.art, ...titelOrt } })} ort={ortSchluessel(ort)} />
  ) : null;
  const liste = alsListenDokumente(anAbrechnung ? nachRolleSortiert(dokumente) : dokumente, vermerke);
  const ganz = anAbrechnung || liste.length <= NACHLADEN_AB;

  return (
    <section aria-label={ueberschrift ?? "Dokumente"} className="@container min-w-0">
      {(ueberschrift || (upload && dokumente.length > 0)) && (
        <div className="mb-3 flex items-center justify-between gap-4">
          <div className="flex min-w-0 flex-wrap items-center gap-x-4">
            {ueberschrift && <h2 className="text-base font-semibold tracking-tight">{ueberschrift}</h2>}
            {/* Mit allem darunter (Einheiten, Mieter, Abrechnungen); dort lässt sich der Ort wegnehmen. */}
            {!anAbrechnung && <Verweis href={alleDokumenteHref(ort)} className="inline-flex min-h-10 items-center text-sm">Alle Dokumente</Verweis>}
          </div>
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
        <DokumentenAbschnitte
          ort={ort}
          schreiben={schreiben}
          gegliedert={!anAbrechnung}
          // Lange Listen: nur die Vorschau mitschicken, der Rest lädt beim Ausklappen, Suchen oder Filtern nach.
          dokumente={ganz ? liste : null}
          vorschau={listenVorschau(liste, ganz ? 0 : undefined)}
          stand={listenStand(liste)}
        />
      )}
    </section>
  );
}
