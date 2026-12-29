// Abschnitte der Reiter „Einheiten“, „Geld“, „Dokumente & Post“, „Vorgänge“ und „Zähler“ des Wohnobjekts (Paket „objektseite“). Beim Kaufkandidaten stehen
// dieselben Abschnitte auf der Übersicht.

import { AufgabenAmOrt } from "@/components/aufgaben/aufgaben-am-ort";
import { DokumentenListe } from "@/components/dokumente/dokumenten-liste";
import { EmailListe } from "@/components/emails/email-liste";
import { FinanzenAmOrt } from "@/components/finanzen/finanzen-am-ort";
import { FernablesungKarte } from "@/components/nebenkosten/fernablesung-karte";
import { SchaedenAmOrt } from "@/components/schaeden/schaeden-am-ort";
import { Abschnitt } from "@/components/ui/abschnitt";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { VertraegeAmOrt } from "@/components/vertraege/vertraege-am-ort";
import { ZaehlerAmOrt } from "@/components/zaehler/zaehler-am-ort";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { SICHTBAR } from "@/lib/kurzliste";
import { VERTRAEGE_TITEL } from "@/lib/vertraege";
import { listeDokumente } from "@/server/dienste/dokumente";
import { versandVermerke } from "@/server/dienste/mail-listen";
import { listeEmails } from "@/server/dienste/emails";
import { EinheitenTabelle } from "./einheiten";
import type { ObjektAngaben } from "./objekt";

const ortVon = (a: ObjektAngaben) => ({ art: "wohnobjekt" as const, id: a.objekt.id });

export function Einheiten(a: ObjektAngaben) {
  return (
    <Abschnitt id="einheiten">
      <EinheitenTabelle {...a} />
    </Abschnitt>
  );
}

export function Allgemeinzaehler(a: ObjektAngaben) {
  return (
    <Abschnitt id="zaehler">
      <ZaehlerAmOrt akteur={a.akteur} ort={ortVon(a)} ueberschrift="Allgemeinzähler" rechte={a.rechte} />
    </Abschnitt>
  );
}

export async function Dokumente(a: ObjektAngaben) {
  const dokumente = await listeDokumente(a.akteur, ortVon(a));
  const vermerke = await versandVermerke(a.akteur, dokumente.map((d) => d.id));
  return (
    <Abschnitt id="dokumente">
      <DokumentenListe dokumente={dokumente} ort={ortVon(a)} titelOrt={{ name: a.objekt.name }} schreiben={a.rechte.schreiben} ueberschrift="Dokumente" vermerke={vermerke} />
    </Abschnitt>
  );
}

export function Finanzen(a: ObjektAngaben) {
  const bestand = a.objekt.status === "BESTAND";
  return (
    <Abschnitt id="buchungen">
      <FinanzenAmOrt akteur={a.akteur} ort={ortVon(a)} rechte={a.rechte} nurWennVorhanden rechnerHref={bestand ? `/wohnobjekte/${a.objekt.id}/rechner` : undefined} />
    </Abschnitt>
  );
}

/** Paket „stichtage“: Prüfpunkt bei Objekten mit Wohnungen oder Häusern; steht bei den Nebenkosten, weil er sie betrifft. */
export function Fernablesung({ akteur, objekt, rechte, eintraege }: ObjektAngaben) {
  if (!eintraege || objekt.status !== "BESTAND" || !sichtbarFuer(akteur)("nebenkosten") || !objekt.wohnungen.some((w) => w.art !== "STELLPLATZ")) return null;
  return (
    <Abschnitt id="verbrauchserfassung">
      <FernablesungKarte akteur={akteur} wohnobjektId={objekt.id} schreiben={rechte.schreiben} />
    </Abschnitt>
  );
}

export function Vertraege(a: ObjektAngaben) {
  return (
    <Abschnitt id="vertraege">
      <VertraegeAmOrt akteur={a.akteur} ort={ortVon(a)} ueberschrift={`${VERTRAEGE_TITEL} am Objekt`} rechte={a.rechte} />
    </Abschnitt>
  );
}

/** Paket „nebenkosten“: Kosten des ganzen Hauses (ohne WEG, mehrere Einheiten) */
export function HauskostenKarte({ akteur, objekt }: ObjektAngaben) {
  if (objekt.weg || objekt.wohnungen.length < 2 || !sichtbarFuer(akteur)("nebenkosten")) return null;
  return (
    <Karte>
      <KarteKopf
        titel="Hauskosten"
        beschreibung="Kosten des ganzen Hauses je Jahr, aus denen die Nebenkostenabrechnungen der Mieter entstehen."
        aktionen={<Verweis href={`/wohnobjekte/${objekt.id}/hauskosten`} className="text-sm">Hauskosten öffnen</Verweis>}
      />
    </Karte>
  );
}

export function Schaeden(a: ObjektAngaben) {
  return (
    <Abschnitt id="schaeden">
      <SchaedenAmOrt akteur={a.akteur} ort={ortVon(a)} ueberschrift="Schäden im Haus" rechte={a.rechte} />
    </Abschnitt>
  );
}

export function Aufgaben(a: ObjektAngaben) {
  return (
    <Abschnitt id="aufgaben">
      <AufgabenAmOrt akteur={a.akteur} ort={ortVon(a)} ueberschrift="Aufgaben am Objekt" rechte={a.rechte} />
    </Abschnitt>
  );
}

export async function Emails(a: ObjektAngaben) {
  const emails = await listeEmails(a.akteur, { ort: ortVon(a), proSeite: 20 });
  return (
    <Abschnitt id="emails">
      <EmailListe
        grenze={SICHTBAR}
        emails={emails.eintraege}
        ohneOrt
        ueberschrift={emails.gesamt > 0 ? `E-Mails (${emails.gesamt})` : "E-Mails"}
        leerText="E-Mails, die diesem Wohnobjekt zugeordnet sind (z. B. von der Hausverwaltung oder den Kontakten), erscheinen hier."
        aktionen={
          emails.gesamt > emails.eintraege.length && (
            <Verweis href={`/postfach?ort=wohnobjekt:${a.objekt.id}`} className="text-sm">Alle {emails.gesamt} im Postfach</Verweis>
          )
        }
      />
    </Abschnitt>
  );
}
