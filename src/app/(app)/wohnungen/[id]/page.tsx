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
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { LinkReiter } from "@/components/ui/link-reiter";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { VertraegeAmOrt } from "@/components/vertraege/vertraege-am-ort";
import { ZaehlerAmOrt } from "@/components/zaehler/zaehler-am-ort";
import { ansichtVon, sichtbarFuer } from "@/lib/ansicht/bereiche";
import { datumZuEingabe, heute as heuteBerechnen } from "@/lib/datum";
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
import {
  einheitReiterTitel,
  sichtbareEinheitReiter,
  waehleEinheitReiter,
  wasText,
  zeigtKaufReiter,
  type EinheitReiter,
  type ReiterAngaben,
} from "./einheit";
import { Abschnitt } from "@/components/ui/abschnitt";
import { ReiterAbrechnungen, ReiterDokumente, ReiterEmails } from "./reiter-belege";
import { ReiterNutzung, UebergabenDerEinheit } from "./reiter-nutzung";
import { KaufrechnungLink, ReiterKauf, ReiterUeberblick } from "./reiter-ueberblick";

export const metadata: Metadata = { title: "Einheit" };

/**
 * Inhalt des geöffneten Reiters; nur er wird geladen. Paket „navigation“: fünf Reiter, zusammengefasste Inhalte als
 * Abschnitte mit Überschrift und Anker (`#aufgaben`, `#abrechnungen`, `#zaehler`, `#dokumente`, `#emails`, `#kauf`).
 */
function Inhalt({ reiter, angaben, kauf }: { reiter: EinheitReiter; angaben: ReiterAngaben; kauf: { reiter: boolean; rechner: boolean } }) {
  const { akteur, w, rechte } = angaben;
  const ort = { art: "wohnung" as const, id: w.id };
  const sichtbar = sichtbarFuer(akteur);
  switch (reiter) {
    case "ueberblick":
      return (
        <div className="flex flex-col gap-6">
          <div className="spalten-karte">
            <ReiterUeberblick {...angaben} />
            {!kauf.reiter && (
              <Abschnitt id="kauf">
                <ReiterKauf w={w} rechte={rechte} />
              </Abschnitt>
            )}
          </div>
          <div className="spalten-liste">
          <VertraegeAmOrt akteur={akteur} ort={ort} rechte={rechte} />
          <SchaedenAmOrt akteur={akteur} ort={ort} rechte={rechte} ueberschrift="Schäden" />
          <Abschnitt id="aufgaben">
            <AufgabenAmOrt akteur={akteur} ort={ort} rechte={rechte} ueberschrift="Aufgaben" />
          </Abschnitt>
          </div>
        </div>
      );
    case "kauf":
      return (
        <div className="flex max-w-2xl flex-col gap-4">
          <ReiterKauf w={w} rechte={rechte} />
          {kauf.rechner && <KaufrechnungLink wohnobjektId={w.wohnobjekt.id} />}
        </div>
      );
    case "mietverhaeltnisse":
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
    case "finanzen":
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
        <div className="flex flex-col gap-8">
          <Abschnitt id="zaehler">
            <ZaehlerAmOrt akteur={akteur} ort={ort} rechte={rechte} />
          </Abschnitt>
          <div className="spalten-liste">
          <Abschnitt id="dokumente">
            <ReiterDokumente akteur={akteur} w={w} rechte={rechte} />
          </Abschnitt>
          <Abschnitt id="emails">
            <ReiterEmails akteur={akteur} w={w} />
          </Abschnitt>
          </div>
        </div>
      );
    case "expose":
      return <ExposeReiter akteur={akteur} wohnungId={w.id} rechte={rechte} />;
  }
}

const zahlAn = (z: EinheitZahlen): Partial<Record<EinheitReiter, number>> => ({ mietverhaeltnisse: z.nutzungen, dokumente: z.zaehlerUndDokumente });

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
  // Paket „navigation“: frühere Reiter (z. B. ?reiter=zaehler) führen auf den neuen Reiter mit Sprung zum Abschnitt.
  const wahl = waehleEinheitReiter(suche.reiter, kauf.reiter);
  if (wahl.umleiten) {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(suche)) if (typeof v === "string" && k !== "reiter") p.set(k, v);
    p.set("reiter", wahl.reiter);
    redirect(`/wohnungen/${w.id}?${p.toString()}${wahl.abschnitt ? `#${wahl.abschnitt}` : ""}`);
  }
  const reiter = wahl.reiter;
  const ansicht = ansichtVon(akteur);
  const angaben: ReiterAngaben = { akteur, w, rechte, heute: heuteBerechnen() };
  const zahl = zahlAn(await zaehleEinheitReiter(akteur, w.id));
  // Paket „steuer2“: „Anfahrt erfassen“ direkt an der Einheit, auf jedem Reiter
  const anfahrt = rechte.schreiben && sichtbarFuer(akteur)("steuerVermietung") ? await anfahrtVorgabe(akteur, w.id) : null;

  return (
    <>
      <Seitenkopf
        vorzeile={
          <Brotkrumen
            pfad={[
              { text: "Wohnobjekte", href: "/wohnobjekte" },
              { text: w.wohnobjekt.name, href: `/wohnobjekte/${w.wohnobjekt.id}` },
              { text: w.bezeichnung },
            ]}
          />
        }
        titel={w.bezeichnung}
        beschreibung={`${EINHEIT_ART_TEXT[istEinheitArt(w.art) ? w.art : "WOHNUNG"]} · ${w.wohnobjekt.strasse}, ${w.wohnobjekt.plz} ${w.wohnobjekt.ort}`}
        aktionen={
          <>
            {anfahrt && <AnfahrtDialog wohnungId={w.id} einheit={w.bezeichnung} heute={datumZuEingabe(angaben.heute)} vorgabe={anfahrt} />}
            <Link href={`/belege?wohnung=${w.id}`} className={buttonKlassen("sekundaer", "normal")}>
              <FolderArchive aria-hidden />
              Jahresmappe
            </Link>
            {rechte.verwalten && <LoeschenDialog aktion={loescheWohnungAktion} id={w.id} was={wasText(w)} sperre />}
          </>
        }
      />
      <LinkReiter aktiv={reiter} vorgabe="ueberblick" reiter={sichtbareEinheitReiter(kauf.reiter, ansicht, reiter).map((r) => ({ id: r, titel: einheitReiterTitel(r, ansicht), zahl: zahl[r] }))}>
        <Inhalt reiter={reiter} angaben={angaben} kauf={kauf} />
      </LinkReiter>
    </>
  );
}
