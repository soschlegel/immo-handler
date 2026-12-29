import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BeendenDialog } from "@/components/formular/beenden-dialog";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import { MietzahlungDialog } from "@/components/mietkonto/mietzahlung-dialog";
import { VertragAnbieten } from "@/components/mietvertrag/mietvertraege-am-mv";
import { BEENDEN_FELDER } from "@/components/stammdaten/felder";
import { mietzeitFrageDaten } from "@/components/stammdaten/werte";
import { zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { Abzeichen } from "@/components/ui/abzeichen";
import { AlterAnker } from "@/components/ui/alter-anker";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { ReiterLeiste } from "@/components/ui/reiter-leiste";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { datumZuEingabe, heute as heuteBerechnen } from "@/lib/datum";
import { formularSeite } from "@/lib/formular/adresse";
import { centZuEingabe } from "@/lib/geld";
import { mietzahlungPasst } from "@/lib/hervorhebung";
import { stichtagBisEnde } from "@/lib/mieterhoehung/mietende";
import { stufeAm } from "@/lib/mietkonto/stufen";
import { MV_REITER, MV_REITER_TITEL, MV_SEITE, mvReiterHref, type MvBereich } from "@/lib/mietverhaeltnis-reiter";
import { istAktuell } from "@/lib/zeitraum";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeMietkonto } from "@/server/dienste/mietkonto";
import { zaehleMietverhaeltnisReiter, type MvZahlen } from "@/server/dienste/mietverhaeltnis-reiter";
import { holeHerkunft, mietvertragFehlt } from "@/server/dienste/mietverhaeltnis-herkunft";
import { holeMietverhaeltnis } from "@/server/dienste/mietverhaeltnisse";
import { abrechnungenZurMietzeit } from "@/server/dienste/versand-mietzeit";
import { beendeMietverhaeltnisAktion, loescheMietverhaeltnisAktion } from "../aktionen";
import type { MvAngaben } from "./mietverhaeltnis";
import { ReiterGeld } from "./reiter-geld";
import { ReiterUebersicht } from "./reiter-uebersicht";
import { ReiterVertrag } from "./reiter-vertrag";
import { ReiterAbrechnungen, ReiterDokumente, ReiterVorgaenge } from "./reiter-weitere";

export const metadata: Metadata = { title: "Mietverhältnis" };

/** Inhalt des offenen Reiters; nur er wird geladen (Paket „mietreiter“). */
function Inhalt({ reiter, ...a }: MvAngaben & { reiter: MvBereich }) {
  switch (reiter) {
    case "uebersicht":
      return (
        <>
          <AlterAnker seite="mietverhaeltnis" id={a.mv.id} />
          <ReiterUebersicht {...a} />
        </>
      );
    case "geld":
      return <ReiterGeld {...a} />;
    case "vertrag":
      return <ReiterVertrag {...a} />;
    case "abrechnungen":
      return <ReiterAbrechnungen {...a} />;
    case "dokumente":
      return <ReiterDokumente {...a} />;
    case "vorgaenge":
      return <ReiterVorgaenge {...a} />;
  }
}

const zahlAn = (z: MvZahlen): Partial<Record<MvBereich, number>> => ({ abrechnungen: z.abrechnungen, dokumente: z.dokumenteUndPost, vorgaenge: z.offeneVorgaenge });

export default async function MietverhaeltnisSeite({ params, searchParams }: PageProps<"/mietverhaeltnisse/[id]">) {
  const { id } = await params;
  const suche = await searchParams;
  const akteur = await akteurFuerSeite();
  const mv = await oder404(holeMietverhaeltnis(akteur, id));
  const wahl = MV_SEITE.waehle(suche.reiter, { formular: suche.formular });
  if (wahl.umleiten) redirect(MV_SEITE.umleitung(mv.id, suche, wahl));

  const heute = heuteBerechnen();
  const mensch = akteur.art === "sitzung";
  const rechte = await rechteAmOrt(akteur, { mietverhaeltnisId: mv.id });
  const { schreiben } = rechte;
  const beendbar = schreiben && !mv.ende;
  const herkunft = sichtbarFuer(akteur)("interessenten") ? await holeHerkunft(akteur, mv.id) : null;
  // Nach der Übernahme, bis es einen Mietvertrag gibt (Paket „wegweiser“); im Reiter „Vertrag“ steht dafür schon „Mietvertrag erstellen“.
  const anbieten = herkunft !== null && schreiben && mensch && mv.wohnung.art !== "STELLPLATZ" && wahl.reiter !== "vertrag" && !(mv.ende && mv.ende < heute);
  const [mietkonto, zahlen, abrechnungenZeit, ohneVertrag] = await Promise.all([
    holeMietkonto(akteur, mv.id),
    zaehleMietverhaeltnisReiter(akteur, mv.id),
    // Rückfrage zu versendeten Abrechnungen beim Beenden
    beendbar ? abrechnungenZurMietzeit(akteur, mv.id) : [],
    anbieten ? mietvertragFehlt(akteur, mv.id) : false,
  ]);
  // Vorbelegung der Mietzahlung: offener Betrag der ältesten offenen Forderung, sonst die heutige Monatssumme.
  const stufe = stufeAm(mv.mietstufen, stichtagBisEnde(heute, mv.ende)) ?? mv;
  const vorbelegung = mietkonto.konto?.posten.find((p) => !p.erledigt && p.art !== "ABRECHNUNG" && p.offenCent > 0)?.offenCent ?? stufe.kaltmieteCent + (stufe.nebenkostenVorauszahlungCent ?? 0);
  const namen = mv.mieter.map((m) => m.name).join(", ");
  const zahl = zahlAn(zahlen);

  return (
    <>
      <Seitenkopf
        vorzeile={
          <Brotkrumen
            pfad={[
              { text: mv.wohnung.wohnobjekt.name, href: `/wohnobjekte/${mv.wohnung.wohnobjekt.id}` },
              { text: mv.wohnung.bezeichnung, href: `/wohnungen/${mv.wohnung.id}?reiter=mietverhaeltnisse` },
              { text: "Mietverhältnis" },
            ]}
          />
        }
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {namen}
            {istAktuell(mv, heute) && <Abzeichen ton="akzent">aktuell</Abzeichen>}
          </span>
        }
        beschreibung={zeitraumText(mv.beginn, mv.ende)}
        aktionen={
          <>
            {schreiben && mietkonto.konto && <MietzahlungDialog mietverhaeltnisId={mv.id} mieter={namen} datum={datumZuEingabe(heute)} betrag={centZuEingabe(vorbelegung)} hervorgehoben={mietzahlungPasst(mv, mietkonto.konto.saldoCent, heute)} />}
            {schreiben && (
              <FormularLink href={formularSeite(`/mietverhaeltnisse/${mv.id}/bearbeiten`, {}, wahl.reiter === "uebersicht" ? undefined : mvReiterHref(mv.id, wahl.reiter))} icon="stift">
                Bearbeiten
              </FormularLink>
            )}
            {beendbar && (
              <BeendenDialog
                mietzeit={mietzeitFrageDaten(mv, abrechnungenZeit)}
                knopf="Beenden"
                icon="ende"
                titel="Mietverhältnis beenden"
                beschreibung="Das Enddatum ist der letzte Tag, für den Miete anfällt."
                aktion={beendeMietverhaeltnisAktion}
                felder={BEENDEN_FELDER}
                versteckt={{ id: mv.id, baseVersion: String(mv.version) }}
                absenden="Beenden"
              />
            )}
            {rechte.verwalten && <LoeschenDialog aktion={loescheMietverhaeltnisAktion} id={mv.id} was="Mietverhältnis" sperre />}
          </>
        }
      />
      <ReiterLeiste name="Bereiche des Mietverhältnisses" aktiv={wahl.reiter} reiter={MV_REITER.map((r) => ({ id: r, text: MV_REITER_TITEL[r], href: mvReiterHref(mv.id, r), zahl: zahl[r] }))} />
      {ohneVertrag && <VertragAnbieten mietverhaeltnisId={mv.id} />}
      <Inhalt reiter={wahl.reiter} akteur={akteur} mv={mv} rechte={rechte} mensch={mensch} heute={heute} mietkonto={mietkonto} herkunft={herkunft} />
    </>
  );
}
