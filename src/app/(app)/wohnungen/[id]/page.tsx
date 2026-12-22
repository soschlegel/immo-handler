import { FolderArchive } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AufgabenAmOrt } from "@/components/aufgaben/aufgaben-am-ort";
import { ExposeReiter } from "@/components/expose/expose-reiter";
import { FinanzenAmOrt } from "@/components/finanzen/finanzen-am-ort";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { LinkReiter } from "@/components/ui/link-reiter";
import { reiterAusSuche } from "@/components/ui/reiter-stil";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { ZaehlerAmOrt } from "@/components/zaehler/zaehler-am-ort";
import { heute as heuteBerechnen } from "@/lib/datum";
import { EINHEIT_ART_TEXT, istEinheitArt } from "@/lib/nutzung";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeWohnung } from "@/server/dienste/wohnungen";
import { loescheWohnungAktion } from "../aktionen";
import { EINHEIT_REITER, EINHEIT_REITER_TITEL, wasText, type EinheitReiter, type ReiterAngaben } from "./einheit";
import { ReiterAbrechnungen, ReiterDokumente, ReiterEmails } from "./reiter-belege";
import { ReiterNutzung } from "./reiter-nutzung";
import { ReiterKauf, ReiterUeberblick } from "./reiter-ueberblick";

export const metadata: Metadata = { title: "Einheit" };

/** Inhalt des geöffneten Reiters; nur er wird geladen. */
function Inhalt({ reiter, angaben }: { reiter: EinheitReiter; angaben: ReiterAngaben }) {
  const { akteur, w, rechte } = angaben;
  const ort = { art: "wohnung" as const, id: w.id };
  switch (reiter) {
    case "ueberblick":
      return <ReiterUeberblick {...angaben} />;
    case "kauf":
      return <ReiterKauf w={w} rechte={rechte} />;
    case "mietverhaeltnisse":
      return <ReiterNutzung {...angaben} />;
    case "abrechnungen":
      return <ReiterAbrechnungen {...angaben} />;
    case "finanzen":
      return <FinanzenAmOrt akteur={akteur} ort={ort} rechte={rechte} />;
    case "aufgaben":
      return (
        <div className="max-w-5xl">
          <AufgabenAmOrt akteur={akteur} ort={ort} rechte={rechte} />
        </div>
      );
    case "zaehler":
      return (
        <div className="max-w-5xl">
          <ZaehlerAmOrt akteur={akteur} ort={ort} rechte={rechte} />
        </div>
      );
    case "dokumente":
      return <ReiterDokumente akteur={akteur} w={w} rechte={rechte} />;
    case "emails":
      return <ReiterEmails akteur={akteur} w={w} />;
    case "expose":
      return <ExposeReiter akteur={akteur} wohnungId={w.id} rechte={rechte} />;
  }
}

export default async function WohnungSeite({ params, searchParams }: PageProps<"/wohnungen/[id]">) {
  const { id } = await params;
  const reiter = reiterAusSuche((await searchParams).reiter, EINHEIT_REITER);
  const akteur = await akteurFuerSeite();
  const w = await oder404(holeWohnung(akteur, id));
  const rechte = await rechteAmOrt(akteur, { wohnungId: w.id });
  const angaben: ReiterAngaben = { akteur, w, rechte, heute: heuteBerechnen() };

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
            <Link href={`/belege?wohnung=${w.id}`} className={buttonKlassen("sekundaer", "normal")}>
              <FolderArchive aria-hidden />
              Belege nach Jahr
            </Link>
            {rechte.verwalten && <LoeschenDialog aktion={loescheWohnungAktion} id={w.id} was={wasText(w)} sperre />}
          </>
        }
      />
      <LinkReiter aktiv={reiter} reiter={EINHEIT_REITER.map((r) => ({ id: r, titel: EINHEIT_REITER_TITEL[r] }))}>
        <Inhalt reiter={reiter} angaben={angaben} />
      </LinkReiter>
    </>
  );
}
