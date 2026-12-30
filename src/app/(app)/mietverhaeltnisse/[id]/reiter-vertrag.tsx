// Reiter „Vertrag“ des Mietverhältnisses (Paket „mietreiter“): Mietvertrag mit Exemplar und Nachträgen, Übergaben, Kündigung mit
// Aufhebungsvertrag und Wohnungsgeberbestätigung – alles vom Einzug bis zum Auszug.

import { AufhebungAmMv } from "@/components/aufhebung/aufhebung-am-mv";
import { KuendigungBereich } from "@/components/kuendigung/kuendigung-bereich";
import { MietvertraegeAmMv } from "@/components/mietvertrag/mietvertraege-am-mv";
import { VertragsakteAmMv } from "@/components/mietvertrag/vertragsakte-am-mv";
import { Vertragsdokumente } from "@/components/mietvertrag/vertragsdokumente";
import { NeuvermietungHinweis } from "@/components/neuvermietung/hinweis-am-mv";
import { mietzeitFrageDaten } from "@/components/stammdaten/werte";
import { UebergabenAmMietverhaeltnis } from "@/components/uebergabe/uebergaben-am-mietverhaeltnis";
import { Abschnitt } from "@/components/ui/abschnitt";
import { WohnungsgeberKarte } from "@/components/wohnungsgeber/wohnungsgeber-karte";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { datumZuEingabe } from "@/lib/datum";
import { offen } from "@/lib/mieterhoehung/arten";
import { offeneErhoehungHinweise } from "@/lib/mieterhoehung/mietende";
import { listeAufhebungsvertraege } from "@/server/dienste/aufhebungsvertraege";
import { holeAuszugAufgaben } from "@/server/dienste/auszug-aufgaben";
import { listeKuendigungen, waehlbareKuendigungsDokumente } from "@/server/dienste/kuendigungen";
import { holeMailStand } from "@/server/dienste/mail-listen";
import { listeMieterhoehungen } from "@/server/dienste/mieterhoehungen";
import { listeMietvertraege } from "@/server/dienste/mietvertraege";
import { abrechnungenZurMietzeit } from "@/server/dienste/versand-mietzeit";
import { ladeVertragsakte } from "@/server/dienste/vertragsakte";
import { waehlbareVertragsdokumente } from "@/server/dienste/vertragsdokumente";
import { holeUnterschriftWahl } from "@/server/dienste/unterschrift-einsetzen";
import { ladeVorgangsPost } from "@/server/dienste/vorgaenge";
import { holeWohnungsgeber } from "@/server/dienste/wohnungsgeber";
import { anschriftHinweis } from "./anschrift";
import type { MvAngaben } from "./mietverhaeltnis";

async function Mietvertrag({ akteur, mv, rechte, mensch, heute }: MvAngaben) {
  const schreiben = rechte.schreiben && mensch;
  const [mietvertraege, akte, waehlbar] = await Promise.all([listeMietvertraege(akteur, mv.id), ladeVertragsakte(akteur, mv.id), schreiben ? waehlbareVertragsdokumente(akteur, mv.id) : []]);
  const mail = await holeMailStand(akteur, mietvertraege.map((m) => m.dokument?.id));
  const heuteText = datumZuEingabe(heute);
  const eintraege = mietvertraege.map((m) => {
    const v = akte.vertraege.find((x) => x.id === m.id);
    if (!v) return m;
    const vorschlag = akte.erinnerung?.art === "verknuepfen" && akte.erinnerung.vertragId === m.id ? akte.erinnerung.dokumentId : null;
    return { ...m, zustand: v.zustand, exemplar: <Vertragsdokumente vertrag={v} mietverhaeltnisId={mv.id} schreiben={schreiben} waehlbar={waehlbar} heute={heuteText} vorschlagId={vorschlag} kompakt /> };
  });
  return (
    <MietvertraegeAmMv
      mietverhaeltnisId={mv.id}
      eintraege={eintraege}
      schreiben={schreiben}
      stellplatz={mv.wohnung.art === "STELLPLATZ"}
      extern={akte.extern !== null}
      geltend={akte.geltend !== null}
      mail={mail}
      zusatz={<VertragsakteAmMv akte={akte} mietverhaeltnisId={mv.id} schreiben={schreiben} waehlbar={waehlbar} heute={heuteText} />}
    />
  );
}

export async function ReiterVertrag(a: MvAngaben) {
  const { akteur, mv, rechte, mensch, heute } = a;
  const [kuendigungen, auszug, aufhebungen, waehlbareSchreiben, abrechnungenZeit, mieterhoehungen, wohnungsgeber, unterschrift] = await Promise.all([
    listeKuendigungen(akteur, mv.id),
    holeAuszugAufgaben(akteur, mv.id),
    listeAufhebungsvertraege(akteur, mv.id),
    rechte.schreiben ? waehlbareKuendigungsDokumente(akteur, mv.id) : [],
    abrechnungenZurMietzeit(akteur, mv.id),
    listeMieterhoehungen(akteur, mv.id),
    holeWohnungsgeber(akteur, mv.id),
    rechte.schreiben && mensch ? holeUnterschriftWahl(akteur, { wohnungId: mv.wohnung.id }) : null,
  ]);
  const post = Object.fromEntries(await Promise.all(kuendigungen.map(async (k) => [k.id, await ladeVorgangsPost(akteur, { art: "kuendigung", id: k.id })] as const)));
  const mail = await holeMailStand(akteur, [wohnungsgeber.dokumentId, ...kuendigungen.map((k) => k.bestaetigungDokument?.id)]);
  return (
    <>
      {/* Nach dem Bestätigen einer Kündigung der nächste Schritt; steht auch auf der Übersicht. */}
      {sichtbarFuer(akteur)("interessenten") && <NeuvermietungHinweis akteur={akteur} mietverhaeltnisId={mv.id} />}
      <div className="detail">
        <div className="spalten-karte max-lg:order-2">
          <Abschnitt id="kuendigung">
            <KuendigungBereich
              mail={mail}
              mv={{ ...mv, einheitArt: mv.wohnung.art, anzahlMieter: mv.mieter.length }}
              kuendigungen={kuendigungen}
              post={post}
              auszug={auszug}
              waehlbar={waehlbareSchreiben}
              mietzeit={mietzeitFrageDaten(mv, abrechnungenZeit)}
              heute={heute}
              schreiben={rechte.schreiben}
              mensch={mensch}
              anschriftHinweis={anschriftHinweis(mv, heute)}
              erhoehungHinweise={offeneErhoehungHinweise(mv.ende, mieterhoehungen.filter(offen))}
              unterschrift={unterschrift}
              aufhebung={<AufhebungAmMv mietverhaeltnisId={mv.id} eintraege={aufhebungen} schreiben={rechte.schreiben && mensch} />}
            />
          </Abschnitt>
          <Abschnitt id="wohnungsgeber" className="empty:hidden">
            <WohnungsgeberKarte mietverhaeltnisId={mv.id} w={wohnungsgeber} schreiben={rechte.schreiben && mensch} heute={datumZuEingabe(heute)} mail={mail} unterschrift={unterschrift} />
          </Abschnitt>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Abschnitt id="mietvertrag">
            <Mietvertrag {...a} />
          </Abschnitt>
          <Abschnitt id="uebergaben">
            <UebergabenAmMietverhaeltnis akteur={akteur} mietverhaeltnisId={mv.id} mietzeit={mv} />
          </Abschnitt>
        </div>
      </div>
    </>
  );
}
