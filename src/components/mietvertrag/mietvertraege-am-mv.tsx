// Abschnitt „Mietvertrag“ auf der Seite eines Mietverhältnisses: Entwürfe und erzeugte Verträge, „Mietvertrag erstellen“.

import { KurzListe } from "@/components/ui/kurz-liste";
import { FileSignature, FileText } from "lucide-react";
import { legeMietvertragsentwurfAnAktion } from "@/app/(app)/mietvertraege/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { AktionsKnopf } from "@/components/kaufrechner/aktions-knopf";
import { Karte } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { formatiereZeitpunkt } from "@/lib/datum";
import type { ReactNode } from "react";
import { SchreibenSendenKnopf, VersandVermerke } from "@/components/mail/mail-am-dokument";
import type { MailStand } from "@/server/dienste/mail-listen";
import { ZustandAbzeichen } from "./vertragsdokumente";
import { zeigtVertragsLeerzustand, type VertragsZustand } from "@/lib/mietvertrag/unterschrift";


export interface MietvertragsEintrag {
  id: string;
  status: "ENTWURF" | "ERZEUGT";
  vorlageVersion: string;
  erzeugtAm: Date | null;
  geaendertAm: Date;
  dokument: { id: string; titel: string; mitUnterschriftsbild: boolean } | null;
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

/** Nach „Als Mieter übernehmen“ (Paket „interessenten“): der nächste Schritt mit einem Klick; bleibt, bis es einen Mietvertrag gibt. */
export function VertragAnbieten({ mietverhaeltnisId }: { mietverhaeltnisId: string }) {
  return (
    <Meldung ton="hinweis" className="mb-6">
      <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <span className="min-w-0 flex-1 basis-60">Zu diesem Mietverhältnis gibt es noch keinen Mietvertrag. Der Entwurf wird mit den Mietern samt Geburtsdatum und bisheriger Anschrift, Miete und Konto vorbelegt; ein PDF entsteht erst, wenn Sie ihn geprüft haben.</span>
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
  extern,
  geltend,
  zusatz,
  mail,
}: {
  mietverhaeltnisId: string;
  eintraege: MietvertragsEintrag[];
  schreiben: boolean;
  /** Stellplatz/Garage (Paket „Häuser“): kein Wohnraummietvertrag aus dem Mustertext. */
  stellplatz?: boolean;
  /** Paket „ansicht“: Es gibt einen außerhalb der App erstellten bzw. einen geltenden Vertrag; dann kein großer Leerzustand. */
  extern: boolean;
  geltend: boolean;
  /** Paket „vertrag“: geltender Vertrag und extern erstellter Vertrag unter der Liste */
  zusatz?: ReactNode;
  /** Paket „vertragpdf“: „Per E-Mail senden“ und Versandvermerke der erzeugten PDFs */
  mail: MailStand;
}) {
  const sichtbar = darfSchreiben ? eintraege : eintraege.filter((e) => e.status === "ERZEUGT");
  const schreiben = darfSchreiben && !stellplatz;
  const leer = zeigtVertragsLeerzustand({ eintraege: sichtbar.length, extern, geltend });
  return (
    <section aria-labelledby="mietvertrag-titel" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="mietvertrag-titel" className="text-base font-semibold tracking-tight">
          Mietvertrag
        </h2>
        {schreiben && !leer && <Erstellen mietverhaeltnisId={mietverhaeltnisId} />}
      </div>
      {leer ? (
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
      ) : sichtbar.length > 0 && (
        <Karte>
          <KurzListe>
            {sichtbar.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5 text-sm">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {schreiben ? (
                      <Verweis href={`/mietvertraege/${e.id}`}>{e.status === "ERZEUGT" ? "Mietvertrag" : "Entwurf"}</Verweis>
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
                    {e.dokument?.mitUnterschriftsbild && " · mit Unterschriftsbild des Vermieters"}
                  </p>
                  {e.dokument && <VersandVermerke dokumentId={e.dokument.id} stand={mail} />}
                  {e.exemplar && <div className="mt-2">{e.exemplar}</div>}
                </div>
                {e.dokument ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <Verweis symbol={FileText} href={`/dokumente/${e.dokument.id}`} className="text-sm">
                      PDF
                    </Verweis>
                    <SchreibenSendenKnopf dokumentId={e.dokument.id} stand={mail} />
                  </div>
                ) : (
                  e.status === "ERZEUGT" && <span className="text-xs text-gedaempft">Dokument gelöscht</span>
                )}
              </li>
            ))}
          </KurzListe>
        </Karte>
      )}
      {zusatz}
    </section>
  );
}
