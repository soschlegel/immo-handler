import { FolderArchive } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { InteressentenAmOrt } from "@/components/interessenten/interessenten-am-ort";
import { SchaedenAmOrt } from "@/components/schaeden/schaeden-am-ort";
import { AufgabenAmOrt } from "@/components/aufgaben/aufgaben-am-ort";
import { ExposeReiter } from "@/components/expose/expose-reiter";
import { AnfahrtDialog } from "@/components/finanzen/anfahrt-dialog";
import { FinanzenAmOrt } from "@/components/finanzen/finanzen-am-ort";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import { AlterAnker } from "@/components/ui/alter-anker";
import { buttonKlassen } from "@/components/ui/button";
import { ReiterLeiste } from "@/components/ui/reiter-leiste";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { VertraegeAmOrt } from "@/components/vertraege/vertraege-am-ort";
import { ZaehlerAmOrt } from "@/components/zaehler/zaehler-am-ort";
import { ansichtVon, sichtbarFuer } from "@/lib/ansicht/bereiche";
import { datumZuEingabe, heute as heuteBerechnen } from "@/lib/datum";
import { EINHEIT_SEITE, einheitReiterHref, einheitReiterText, sichtbareEinheitReiter, waehleEinheitReiter, zeigtKaufReiter, type EinheitReiter } from "@/lib/einheit-reiter";
import { EINHEIT_ART_TEXT, istEinheitArt } from "@/lib/nutzung";
import { istKandidat } from "@/lib/objekt-status";
import { akteurFuerSeite } from "@/server/access/akteur";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { anfahrtVorgabe } from "@/server/dienste/anfahrten";
import { zaehleEinheitReiter, type EinheitZahlen } from "@/server/dienste/einheit-reiter";
import { kaufInhaltAmObjekt } from "@/server/dienste/kauf-reiter";
import { holeWohnung } from "@/server/dienste/wohnungen";
import { loescheWohnungAktion } from "../aktionen";
import { wasText, type ReiterAngaben } from "./einheit";
import { Abschnitt } from "@/components/ui/abschnitt";
import { ReiterAbrechnungen, ReiterDokumente, ReiterEmails } from "./reiter-belege";
import { ReiterNutzung, UebergabenDerEinheit } from "./reiter-nutzung";
import { KaufrechnungLink, ReiterKauf, ReiterUebersicht } from "./reiter-uebersicht";

export const metadata: Metadata = { title: "Einheit" };

/** Inhalt des offenen Reiters; nur er wird geladen. Welcher Abschnitt wo steht: `EINHEIT_ABSCHNITTE` in `src/lib/einheit-reiter.ts`. */
function Inhalt({ reiter, angaben, kauf }: { reiter: EinheitReiter; angaben: ReiterAngaben; kauf: { reiter: boolean; rechner: boolean } }) {
  const { akteur, w, rechte } = angaben;
  const ort = { art: "wohnung" as const, id: w.id };
  const sichtbar = sichtbarFuer(akteur);
  switch (reiter) {
    case "uebersicht":
      return (
        <div className="spalten-karte">
          <ReiterUebersicht {...angaben} />
          {!kauf.reiter && (
            <Abschnitt id="kauf">
              <ReiterKauf w={w} rechte={rechte} reiter="uebersicht" />
            </Abschnitt>
          )}
        </div>
      );
    case "vermietung":
      return (
        <div className="raster-breit">
          <ReiterNutzung {...angaben} />
          {sichtbar("interessenten") && <InteressentenAmOrt akteur={akteur} wohnungId={w.id} rechte={rechte} nutzungen={[...w.mietverhaeltnisse, ...w.selbstnutzungen]} />}
          {sichtbar("uebergaben") && (
            <Abschnitt id="uebergaben">
              <UebergabenDerEinheit akteur={akteur} w={w} heute={angaben.heute} />
            </Abschnitt>
          )}
        </div>
      );
    case "geld":
      return (
        <div className="flex flex-col gap-8">
          <Abschnitt id="buchungen" titel="Buchungen, Darlehen und Grundsteuer">
            <FinanzenAmOrt akteur={akteur} ort={ort} rechte={rechte} />
          </Abschnitt>
          <Abschnitt id="abrechnungen" titel="Abrechnungen">
            <ReiterAbrechnungen {...angaben} />
          </Abschnitt>
        </div>
      );
    case "dokumente":
      return (
        <div className="raster-liste items-start">
          <Abschnitt id="dokumente">
            <ReiterDokumente akteur={akteur} w={w} rechte={rechte} />
          </Abschnitt>
          <Abschnitt id="emails">
            <ReiterEmails akteur={akteur} w={w} />
          </Abschnitt>
        </div>
      );
    case "vorgaenge":
      return (
        <div className="raster-liste items-start">
          <Abschnitt id="schaeden">
            <SchaedenAmOrt akteur={akteur} ort={ort} rechte={rechte} ueberschrift="Schäden" />
          </Abschnitt>
          <Abschnitt id="aufgaben">
            <AufgabenAmOrt akteur={akteur} ort={ort} rechte={rechte} ueberschrift="Aufgaben" />
          </Abschnitt>
          <Abschnitt id="vertraege" className="empty:hidden">
            <VertraegeAmOrt akteur={akteur} ort={ort} rechte={rechte} />
          </Abschnitt>
        </div>
      );
    case "zaehler":
      return (
        <Abschnitt id="zaehler">
          <ZaehlerAmOrt akteur={akteur} ort={ort} rechte={rechte} />
        </Abschnitt>
      );
    case "expose":
      return <ExposeReiter akteur={akteur} wohnungId={w.id} rechte={rechte} />;
    case "kauf":
      return (
        <div className="flex max-w-2xl flex-col gap-4">
          <ReiterKauf w={w} rechte={rechte} reiter="kauf" />
          {kauf.rechner && <KaufrechnungLink wohnobjektId={w.wohnobjekt.id} />}
        </div>
      );
  }
}

const zahlAn = (z: EinheitZahlen): Partial<Record<EinheitReiter, number>> => ({ vermietung: z.nutzungen, dokumente: z.dokumenteUndPost, vorgaenge: z.offeneVorgaenge, zaehler: z.zaehler });

/** Gibt es am Objekt eine Kaufrechnung? Ohne Leserecht an den Einträgen des Objekts: nein (wie der Reiter am Objekt). */
async function hatKaufrechnung(akteur: ReiterAngaben["akteur"], wohnobjektId: string): Promise<boolean> {
  try {
    return (await kaufInhaltAmObjekt(akteur, wohnobjektId)).rechner;
  } catch (fehler) {
    if (fehler instanceof NichtGefundenFehler) return false;
    throw fehler;
  }
}

export default async function WohnungSeite({ params, searchParams }: PageProps<"/wohnungen/[id]">) {
  const { id } = await params;
  const suche = await searchParams;
  const akteur = await akteurFuerSeite();
  const w = await oder404(holeWohnung(akteur, id));
  const kandidat = istKandidat(w.wohnobjekt.status);
  const [rechte, rechner] = await Promise.all([rechteAmOrt(akteur, { wohnungId: w.id }), hatKaufrechnung(akteur, w.wohnobjekt.id)]);
  const kauf = { reiter: zeigtKaufReiter(kandidat, rechner, w.wohnobjekt.status), rechner };
  // Frühere Reiter (z. B. ?reiter=finanzen) führen auf den neuen, wo nötig mit Sprung zum Abschnitt.
  const wahl = waehleEinheitReiter(suche.reiter, { kauf: kauf.reiter, formular: suche.formular });
  if (wahl.umleiten) redirect(EINHEIT_SEITE.umleitung(w.id, suche, wahl));
  const reiter = wahl.reiter;
  const ansicht = ansichtVon(akteur);
  const angaben: ReiterAngaben = { akteur, w, rechte, heute: heuteBerechnen() };
  const zahl = zahlAn(await zaehleEinheitReiter(akteur, w.id));
  // Paket „steuer2“: „Anfahrt erfassen“ direkt an der Einheit, auf jedem Reiter
  const anfahrt = rechte.schreiben && sichtbarFuer(akteur)("steuerVermietung") ? await anfahrtVorgabe(akteur, w.id) : null;

  return (
    <>
      <Seitenkopf
        titel={w.bezeichnung}
        beschreibung={`${EINHEIT_ART_TEXT[istEinheitArt(w.art) ? w.art : "WOHNUNG"]} · ${w.wohnobjekt.strasse}, ${w.wohnobjekt.plz} ${w.wohnobjekt.ort}`}
        aktionen={
          <>
            {anfahrt && <AnfahrtDialog wohnungId={w.id} einheit={w.bezeichnung} heute={datumZuEingabe(angaben.heute)} vorgabe={anfahrt} />}
            <Link href={`/belege?wohnung=${w.id}`} className={buttonKlassen("sekundaer", "normal")}>
              <FolderArchive aria-hidden />
              Jahresmappe
            </Link>
            {rechte.schreiben && (
              <FormularLink href={EINHEIT_SEITE.bearbeitenHref(w.id, reiter)} icon="stift">
                Bearbeiten
              </FormularLink>
            )}
            {rechte.verwalten && <LoeschenDialog aktion={loescheWohnungAktion} id={w.id} was={wasText(w)} sperre />}
          </>
        }
      />
      <AlterAnker seite="wohnung" id={w.id} offen={reiter} />
      <ReiterLeiste
        name="Bereiche der Einheit"
        aktiv={reiter}
        reiter={sichtbareEinheitReiter({ kauf: kauf.reiter, kandidat }, ansicht, reiter).map((r) => ({ id: r, ...einheitReiterText(r, ansicht), href: einheitReiterHref(w.id, r), zahl: zahl[r] }))}
      />
      <Inhalt reiter={reiter} angaben={angaben} kauf={kauf} />
    </>
  );
}
