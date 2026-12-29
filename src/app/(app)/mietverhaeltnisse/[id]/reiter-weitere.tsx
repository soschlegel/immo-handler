// Abschnitt „Abrechnungen“ (Reiter „Geld“) und Reiter „Dokumente & Post“ und „Vorgänge“ des Mietverhältnisses (Paket „mietreiter“).

import { Receipt } from "lucide-react";
import Link from "next/link";
import { AbrechnungsTabelle } from "@/components/abrechnungen/abrechnungs-tabelle";
import { AufgabenAmOrt } from "@/components/aufgaben/aufgaben-am-ort";
import { DokumentenListe } from "@/components/dokumente/dokumenten-liste";
import { EmailListe } from "@/components/emails/email-liste";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { MailListe } from "@/components/mail/mail-liste";
import { SchaedenAmOrt } from "@/components/schaeden/schaeden-am-ort";
import { Abschnitt } from "@/components/ui/abschnitt";
import { buttonKlassen } from "@/components/ui/button";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Verweis } from "@/components/ui/verweis";
import { abrechnungsjahrVorschlag } from "@/lib/abrechnung";
import { datumZuEingabe } from "@/lib/datum";
import { nebenkostenKnopf } from "@/lib/fristen-buendel";
import { SICHTBAR, SICHTBAR_HAUPTLISTE } from "@/lib/kurzliste";
import { listeAbrechnungen } from "@/server/dienste/abrechnungen";
import { listeDokumente } from "@/server/dienste/dokumente";
import { listeEmails } from "@/server/dienste/emails";
import { listeMails, versandVermerke } from "@/server/dienste/mail-listen";
import { erstelleNebenkostenAktion } from "../../abrechnungen/nebenkosten-aktionen";
import { AnDerWohnung } from "./an-der-wohnung";
import type { MvAngaben } from "./mietverhaeltnis";

export async function Abrechnungen({ akteur, mv, rechte, heute }: MvAngaben) {
  const abrechnungen = await listeAbrechnungen(akteur, { mietverhaeltnisId: mv.id });
  // Paket „navigation“: ein Knopf – „erstellen“ bzw. „weiter“, wenn für das vorgeschlagene Jahr ein Entwurf besteht (Regel
  // `nebenkostenKnopf`); von Hand anlegen geht an der Einheit im Reiter „Geld“ und unter Abrechnungen.
  const jahr = abrechnungsjahrVorschlag(mv, heute);
  const knopf = nebenkostenKnopf(abrechnungen.find((a) => a.art === "NEBENKOSTEN" && a.jahr === jahr && a.status === "ENTWURF")?.id ?? null);
  const aktion = !rechte.schreiben ? null : knopf.art === "weiter" ? (
    <Link href={knopf.href} className={buttonKlassen("sekundaer", "klein")}>
      Nebenkostenabrechnung {jahr} weiter
    </Link>
  ) : (
    <FormularDialog
      knopf="Nebenkostenabrechnung erstellen"
      icon="plus"
      titel="Nebenkostenabrechnung erstellen"
      beschreibung="Geführt in fünf Schritten: Zeitraum, Kosten, Verteilung, Vorauszahlungen, Ergebnis und Schreiben. Gibt es für das Jahr schon eine, öffnet sie sich."
      aktion={erstelleNebenkostenAktion}
      felder={[{ name: "jahr", beschriftung: "Abrechnungsjahr", typ: "zahl", pflicht: true }]}
      werte={{ jahr: String(jahr) }}
      versteckt={{ mietverhaeltnisId: mv.id }}
      absenden="Erstellen"
    />
  );
  return (
    <Abschnitt id="abrechnungen">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-base font-semibold tracking-tight">Abrechnungen an den Mieter{abrechnungen.length > 0 && ` (${abrechnungen.length})`}</h2>
        {abrechnungen.length > 0 && aktion}
      </div>
      {abrechnungen.length === 0 ? (
        <LeererZustand icon={Receipt} titel="Noch keine Nebenkostenabrechnung" aktion={aktion} className="py-10" />
      ) : (
        <AbrechnungsTabelle grenze={SICHTBAR_HAUPTLISTE} abrechnungen={abrechnungen} />
      )}
    </Abschnitt>
  );
}

export async function ReiterDokumente({ akteur, mv, rechte }: MvAngaben) {
  const ort = { art: "mietverhaeltnis", id: mv.id } as const;
  const [dokumente, emails, gesendete] = await Promise.all([
    listeDokumente(akteur, ort, { mitSchreiben: true }),
    listeEmails(akteur, { ort, proSeite: 20 }),
    listeMails(akteur, { mietverhaeltnisId: mv.id, proSeite: 20 }),
  ]);
  const vermerke = await versandVermerke(akteur, dokumente.map((d) => d.id));
  return (
    <div className="raster-liste items-start">
      <Abschnitt id="dokumente">
        <DokumentenListe
          dokumente={dokumente}
          ort={ort}
          titelOrt={{ name: mv.wohnung.bezeichnung, mietbeginn: datumZuEingabe(mv.beginn) }}
          schreiben={rechte.schreiben}
          standardKategorie="MIETVERTRAG"
          ueberschrift="Vertrag und Korrespondenz"
          vermerke={vermerke}
        />
      </Abschnitt>
      <div className="flex min-w-0 flex-col gap-6">
        <Abschnitt id="emails">
          <EmailListe
            grenze={SICHTBAR}
            emails={emails.eintraege}
            ohneOrt
            ueberschrift={emails.gesamt > 0 ? `E-Mails (${emails.gesamt})` : "E-Mails"}
            leerText="E-Mails der Mieter und weiteren Kontakte dieses Mietverhältnisses erscheinen hier."
            aktionen={emails.gesamt > emails.eintraege.length && <Verweis href={`/postfach?ort=mietverhaeltnis:${mv.id}`} className="text-sm">Alle {emails.gesamt} im Postfach</Verweis>}
          />
        </Abschnitt>
        <Abschnitt id="gesendet" className="empty:hidden">
          <MailListe grenze={SICHTBAR} mails={gesendete.eintraege} ohneBezug ueberschrift={`Gesendete E-Mails (${gesendete.gesamt})`} />
        </Abschnitt>
        <Abschnitt id="an-der-wohnung" className="empty:hidden">
          <AnDerWohnung akteur={akteur} mietverhaeltnisId={mv.id} />
        </Abschnitt>
      </div>
    </div>
  );
}

export function ReiterVorgaenge({ akteur, mv, rechte }: MvAngaben) {
  const ort = { art: "wohnung", id: mv.wohnung.id } as const;
  return (
    <div className="raster-liste items-start">
      <Abschnitt id="schaeden">
        <SchaedenAmOrt akteur={akteur} ort={ort} mietverhaeltnisId={mv.id} rechte={rechte} ueberschrift="Schäden" />
      </Abschnitt>
      <Abschnitt id="aufgaben">
        <AufgabenAmOrt akteur={akteur} ort={ort} mietverhaeltnisId={mv.id} rechte={rechte} ueberschrift="Aufgaben" />
      </Abschnitt>
    </div>
  );
}
