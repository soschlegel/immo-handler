import { FileText } from "lucide-react";
import { legeDokumentAnAktion } from "@/app/(app)/dokumente/aktionen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { nachRolleSortiert } from "@/lib/abrechnungs-rolle";
import { ortSchluessel, type Ort } from "@/lib/dokument-ort";
import type { TitelOrt } from "@/lib/dokumente/titel";
import { vermerkText, type MailVermerk } from "@/lib/mail/vermerk";
import type { listeDokumente } from "@/server/dienste/dokumente";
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
  dokumente: Awaited<ReturnType<typeof listeDokumente>>;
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
        <DokumentenAbschnitte
          ortArt={ort.art}
          schreiben={schreiben}
          gegliedert={!anAbrechnung}
          dokumente={liste.map((d) => ({ ...d.eintrag, version: d.version, notiz: d.notiz, kiStatus: d.kiStatus, anAbrechnung: d.anAbrechnung, titelVorschlag: d.titelVorschlag, versand: vermerke?.get(d.id)?.map(vermerkText) }))}
        />
      )}
    </section>
  );
}
