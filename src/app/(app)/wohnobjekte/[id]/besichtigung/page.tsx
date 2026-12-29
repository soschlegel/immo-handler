// Reiter „Besichtigung“ eines Kaufkandidaten (Paket „kauf3“): Besichtigungen (eine je Termin) mit Stand, „Neue
// Besichtigung“ öffnet die Aufnahme fürs Handy.

import { Footprints } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { legeBesichtigungAnAktion } from "@/app/(app)/kaufkandidaten/besichtigung-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { ObjektBearbeiten } from "@/components/kaufrechner/objekt-bearbeiten";
import { ObjektReiter } from "@/components/kaufrechner/objekt-reiter";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Klapptext } from "@/components/ui/klapptext";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { StatusAbzeichen } from "@/components/ui/status-filter";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { istKandidat } from "@/lib/objekt-status";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { listeBesichtigungen } from "@/server/dienste/besichtigungen";
import { holeWohnobjekt } from "@/server/dienste/wohnobjekte";

export const metadata: Metadata = { title: "Besichtigung" };

export default async function BesichtigungSeite({ params }: PageProps<"/wohnobjekte/[id]/besichtigung">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const [objekt, liste, rechte] = await oder404(
    Promise.all([
      holeWohnobjekt(akteur, id),
      listeBesichtigungen(akteur, { wohnobjektId: id }),
      rechteAmOrt(akteur, { wohnobjektId: id }),
    ]),
  );
  if (!istKandidat(objekt.status) && liste.gesamt === 0) notFound();
  const neu =
    rechte.schreiben && akteur.art === "sitzung" && istKandidat(objekt.status) ? (
      <FormularDialog
        knopf="Neue Besichtigung"
        knopfVariante="primaer"
        icon="plus"
        titel="Neue Besichtigung"
        beschreibung="Danach öffnet sich die Aufnahme fürs Handy: je Bauteil Zustand, Notiz und Fotos, dazu die Fragenliste."
        aktion={legeBesichtigungAnAktion}
        felder={[
          { name: "datum", beschriftung: "Datum", typ: "datum", pflicht: true },
          { name: "teilnehmer", beschriftung: "Teilnehmer", platzhalter: "z. B. Makler Herr X, ich" },
        ]}
        werte={{ datum: datumZuEingabe(heute()) }}
        versteckt={{ wohnobjektId: id }}
        absenden="Anlegen und aufnehmen"
      />
    ) : null;

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Kaufkandidaten", href: "/kaufkandidaten" }, { text: objekt.name, href: `/wohnobjekte/${id}` }, { text: "Besichtigung" }]} />}
        titel={
          <span className="inline-flex flex-wrap items-center gap-2">
            {objekt.name} <StatusAbzeichen status={objekt.status} />
          </span>
        }
        beschreibung={`${objekt.strasse}, ${objekt.plz} ${objekt.ort}`}
        aktionen={
          <>
            {neu}
            {rechte.schreiben && <ObjektBearbeiten wohnobjektId={id} seite="besichtigung" />}
          </>
        }
      />
      <ObjektReiter akteur={akteur} wohnobjektId={id} aktiv="besichtigung" status={objekt.status} />
      {liste.eintraege.length === 0 ? (
        <LeererZustand icon={Footprints} titel="Noch keine Besichtigung" text="Bei der Besichtigung am Handy je Bauteil den Zustand antippen, Fotos machen und die Fragen durchgehen. Beim Abschließen landen die Zustände in „Zustand und Sanierung“." aktion={neu} />
      ) : (
        <div className="flex flex-col gap-4">
          {liste.eintraege.map((b) => {
            const erfasst = b.positionen.filter((p) => p.zustand !== "UNBEKANNT").length;
            const fotos = b.positionen.reduce((a, p) => a + p.fotos.length, 0);
            const beantwortet = b.fragen.filter((f) => f.antwort).length;
            return (
              <Karte key={b.id}>
                <KarteKopf
                  titel={`Besichtigung am ${formatiereDatum(new Date(`${b.datum}T12:00:00`))}`}
                  aktionen={
                    <Link href={`/besichtigungen/${b.id}`} className={buttonKlassen(b.status === "ENTWURF" ? "primaer" : "sekundaer", "klein")}>
                      {b.status === "ENTWURF" ? "Weiter aufnehmen" : "Ansehen"}
                    </Link>
                  }
                />
                <KarteInhalt className="space-y-2 text-sm">
                  <p className="flex flex-wrap items-center gap-2">
                    <Abzeichen ton={b.status === "ENTWURF" ? "warnung" : "erfolg"}>{b.status === "ENTWURF" ? "Entwurf" : "abgeschlossen"}</Abzeichen>
                    <span className="text-gedaempft">
                      {erfasst} Bauteile erfasst · {fotos} Fotos · {beantwortet} von {b.fragen.length} Fragen beantwortet
                      {b.teilnehmer ? ` · ${b.teilnehmer}` : ""}
                    </span>
                  </p>
                  {b.eindruck && <Klapptext text={b.eindruck} />}
                </KarteInhalt>
              </Karte>
            );
          })}
        </div>
      )}
    </>
  );
}
