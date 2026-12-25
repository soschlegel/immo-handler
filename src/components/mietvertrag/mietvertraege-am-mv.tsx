// Abschnitt „Mietvertrag“ auf der Seite eines Mietverhältnisses: Entwürfe und erzeugte Verträge, „Mietvertrag erstellen“.

import { FileSignature, FileText } from "lucide-react";
import Link from "next/link";
import { legeMietvertragsentwurfAnAktion } from "@/app/(app)/mietvertraege/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { AktionsKnopf } from "@/components/kaufrechner/aktions-knopf";
import { Karte } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { formatiereZeitpunkt } from "@/lib/datum";
import type { ReactNode } from "react";
import { ZustandAbzeichen } from "./vertragsdokumente";
import type { VertragsZustand } from "@/lib/mietvertrag/unterschrift";


export interface MietvertragsEintrag {
  id: string;
  status: "ENTWURF" | "ERZEUGT";
  vorlageVersion: string;
  erzeugtAm: Date | null;
  geaendertAm: Date;
  dokument: { id: string; titel: string } | null;
  /** Paket „vertrag“: Zustand mit unterschriebenem Exemplar und Anzeige bzw. Knöpfe dazu */
  zustand?: VertragsZustand;
  exemplar?: ReactNode;
}

function Erstellen({ mietverhaeltnisId, primaer }: { mietverhaeltnisId: string; primaer?: boolean }) {
  return (
    <FormularDialog
      knopf="Mietvertrag erstellen"
      knopfVariante={primaer ? "primaer" : "sekundaer"}
      icon="plus"
      titel="Mietvertrag erstellen"
      aktion={legeMietvertragsentwurfAnAktion}
      felder={[]}
      versteckt={{ mietverhaeltnisId }}
      absenden="Entwurf anlegen"
      vorspann={
        <div className="space-y-2 text-sm text-gedaempft">
          <p>
            Ein neuer Entwurf wird mit Vermieter, Einheit, Mietern, Miete, Vorauszahlung, Kaution und Beginn vorbelegt.
            Alles Weitere wählen Sie im Formular; erzeugt wird ein PDF, das hier als Dokument abgelegt wird.
          </p>
          <p className="font-medium text-text">
            Der Vertragstext ist ein Muster der App, nicht anwaltlich geprüft. Die App leistet keine Rechtsberatung.
          </p>
        </div>
      }
    />
  );
}

/** Nach „Als Mieter übernehmen“ (Paket „interessenten“): der nächste Schritt mit einem Klick. */
export function VertragAnbieten({ mietverhaeltnisId }: { mietverhaeltnisId: string }) {
  return (
    <Meldung ton="hinweis" className="mb-6">
      <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <span className="min-w-0 flex-1 basis-60">Das Mietverhältnis ist angelegt. Der Entwurf für den Mietvertrag wird mit den Mietern samt Geburtsdatum und bisheriger Anschrift, Miete und Konto vorbelegt; ein PDF entsteht erst, wenn Sie ihn geprüft haben.</span>
        <AktionsKnopf aktion={legeMietvertragsentwurfAnAktion} versteckt={{ mietverhaeltnisId }} text="Mietvertrag als Entwurf anlegen" laeuftText="Wird angelegt …" />
      </span>
    </Meldung>
  );
}

export function MietvertraegeAmMv({
  mietverhaeltnisId,
  eintraege,
  schreiben: darfSchreiben,
  stellplatz = false,
  zusatz,
}: {
  mietverhaeltnisId: string;
  eintraege: MietvertragsEintrag[];
  schreiben: boolean;
  /** Stellplatz/Garage (Paket „Häuser“): kein Wohnraummietvertrag aus dem Mustertext. */
  stellplatz?: boolean;
  /** Paket „vertrag“: geltender Vertrag und extern erstellter Vertrag unter der Liste */
  zusatz?: ReactNode;
}) {
  const sichtbar = darfSchreiben ? eintraege : eintraege.filter((e) => e.status === "ERZEUGT");
  const schreiben = darfSchreiben && !stellplatz;
  return (
    <section aria-labelledby="mietvertrag-titel" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="mietvertrag-titel" className="text-base font-semibold tracking-tight">
          Mietvertrag
        </h2>
        {schreiben && sichtbar.length > 0 && <Erstellen mietverhaeltnisId={mietverhaeltnisId} />}
      </div>
      {sichtbar.length === 0 ? (
        <LeererZustand
          icon={FileSignature}
          titel="Noch kein Mietvertrag erstellt"
          text={
            stellplatz
              ? "Der Mustertext der App ist ein Wohnraummietvertrag und passt nicht für einen Stellplatz oder eine Garage. Einen eigenen Vertrag legen Sie als Dokument (Kategorie Mietvertrag) ab."
              : schreiben
                ? "Aus den Angaben dieses Mietverhältnisses einen Wohnraummietvertrag als PDF erstellen."
                : undefined
          }
          aktion={schreiben ? <Erstellen mietverhaeltnisId={mietverhaeltnisId} primaer /> : undefined}
          className="py-10"
        />
      ) : (
        <Karte>
          <ul className="divide-y divide-rand">
            {sichtbar.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5 text-sm">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {schreiben ? (
                      <Link href={`/mietvertraege/${e.id}`} className="font-medium hover:text-akzent hover:underline">
                        {e.status === "ERZEUGT" ? "Mietvertrag" : "Entwurf"}
                      </Link>
                    ) : (
                      <span className="font-medium">Mietvertrag</span>
                    )}
                    <Abzeichen ton={e.status === "ERZEUGT" ? "erfolg" : "warnung"}>
                      {e.status === "ERZEUGT" ? "erzeugt" : "Entwurf"}
                    </Abzeichen>
                    {e.zustand && <ZustandAbzeichen zustand={e.zustand} />}
                  </div>
                  <p className="mt-0.5 text-xs text-gedaempft">
                    {e.status === "ERZEUGT" && e.erzeugtAm ? `erzeugt ${formatiereZeitpunkt(e.erzeugtAm)}` : `zuletzt geändert ${formatiereZeitpunkt(e.geaendertAm)}`}
                    {` · Vorlage ${e.vorlageVersion}`}
                  </p>
                  {e.exemplar && <div className="mt-2">{e.exemplar}</div>}
                </div>
                {e.dokument ? (
                  <Link
                    href={`/dokumente/${e.dokument.id}`}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-akzent underline-offset-4 hover:underline"
                  >
                    <FileText className="size-4" aria-hidden />
                    PDF
                  </Link>
                ) : (
                  e.status === "ERZEUGT" && <span className="text-xs text-gedaempft">Dokument gelöscht</span>
                )}
              </li>
            ))}
          </ul>
        </Karte>
      )}
      {zusatz}
    </section>
  );
}
