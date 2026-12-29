import type { Metadata } from "next";
import { MeldeFormular } from "@/components/schaeden/melde-formular";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { MieterSeitenkopf as Seitenkopf } from "@/components/ui/mieter-seitenkopf";
import { mieterFuerSeite } from "@/server/access/akteur";
import { MELDUNG_NUR_ANSICHT } from "@/server/access/pruefen";
import { oder404 } from "@/server/aktion";
import { holeMeineVermieter, holeMeinMietverhaeltnis } from "@/server/dienste/mieterportal";
import { darfSchadenMelden, MELDUNG_NICHT_AKTUELL } from "@/server/dienste/mieterportal-schaeden";
import { meldeSchadenAktion } from "../aktionen";

export const metadata: Metadata = { title: "Schaden melden" };

export default async function SchadenMeldenSeite({ params }: PageProps<"/mein/[mv]/schaeden/neu">) {
  const { mv: mvId } = await params;
  const akteur = await mieterFuerSeite();
  const mv = await oder404(holeMeinMietverhaeltnis(akteur, mvId));
  const [darf, vermieter] = await Promise.all([darfSchadenMelden(akteur, mv.id), holeMeineVermieter(akteur, mv.id)]);
  const wohnung = `${mv.wohnung.wohnobjekt.name} · ${mv.wohnung.bezeichnung}`;
  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: wohnung, href: `/mein/${mv.id}?reiter=schaeden` }, { text: "Schaden melden" }]} />}
        titel="Schaden melden"
        beschreibung={`Ihre Meldung zu ${wohnung} geht an Ihren Vermieter. Danach sehen Sie hier, wie es weitergeht.`}
      />
      {darf ? (
        <Karte className="max-w-2xl">
          <KarteInhalt className="@container">
            <MeldeFormular mietverhaeltnisId={mv.id} rufnummern={vermieter.flatMap((v) => (v.telefon ? [{ name: v.name, telefon: v.telefon }] : []))} aktion={meldeSchadenAktion} />
          </KarteInhalt>
        </Karte>
      ) : (
        <Meldung ton="hinweis">{akteur.nurAnsicht ? MELDUNG_NUR_ANSICHT : MELDUNG_NICHT_AKTUELL}</Meldung>
      )}
    </>
  );
}
