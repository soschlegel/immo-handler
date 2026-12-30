import { SICHTBAR } from "@/lib/kurzliste";
import type { Metadata } from "next";
import { aufgabenOptionen } from "@/components/aufgaben/felder";
import { buchungsOptionen, ortText } from "@/components/finanzen/felder";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { AufgabenKarte, KostenKarte, PostKarte } from "@/components/schaeden/bezuege-karten";
import { EINORDNUNG_FELDER, schadenWerte, STATUS_TON, verlaufFelder } from "@/components/schaeden/felder";
import { FotoGalerie } from "@/components/schaeden/foto-galerie";
import { FotosDialog } from "@/components/schaeden/fotos-dialog";
import { KostentraegerKarte, VersicherungKarte, VorgangKarte } from "@/components/schaeden/karten";
import { schadenOptionen } from "@/components/schaeden/optionen";
import { SchadenDialog } from "@/components/schaeden/schaden-dialog";
import { SchadenAbzeichen } from "@/components/schaeden/schaeden-liste";
import { SchadenVerlauf } from "@/components/schaeden/verlauf";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { formatiereDatum, heute } from "@/lib/datum";
import { eingangHinweis } from "@/lib/im-eingang";
import { MAX_FOTOS_SCHADEN, SCHADEN_KATEGORIE_TEXT, SCHADEN_MELDER_TEXT, SCHADEN_STATUS_TEXT } from "@/lib/schaeden/arten";
import { istMietermeldung } from "@/lib/schaeden/regeln";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { aufgabenAuswahl } from "@/server/dienste/aufgaben";
import { finanzAuswahl } from "@/server/dienste/finanz-auswahl";
import { finanzOrtFelder, finanzOrtVon } from "@/server/dienste/finanz-ort";
import { holeSchaden } from "@/server/dienste/schaeden";
import { holeSchadenBezuege, schadenAuswahl } from "@/server/dienste/schaeden-bezuege";
import { MailListe } from "@/components/mail/mail-liste";
import { holeMailBereit, listeMails } from "@/server/dienste/mail-listen";
import { ladeVorgangsPost } from "@/server/dienste/vorgaenge";
import { postBleibtText, postZahl } from "@/components/vorgang/felder";
import { schadenSchreibenVorgaben } from "@/server/dienste/schaeden-schreiben";
import { holeUnterschriftWahl } from "@/server/dienste/unterschrift-einsetzen";
import { aendereSchadenAktion, entferneSchadenFotoAktion, fuegeSchadenFotosHinzuAktion, loescheSchadenAktion, trageVerlaufEinAktion } from "../aktionen";

export const metadata: Metadata = { title: "Schaden" };

export default async function SchadenSeite({ params }: PageProps<"/schaeden/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const s = await oder404(holeSchaden(akteur, id));
  const ort = finanzOrtVon(s);
  const ortWert = `${ort.art}:${ort.id}`;
  const rechte = await rechteAmOrt(akteur, finanzOrtFelder(ort));
  const mensch = akteur.art === "sitzung";
  const [bezuege, post, auswahl, aufgaben, finanzen, vorgaben, unterschrift] = await Promise.all([
    holeSchadenBezuege(akteur, s.id),
    ladeVorgangsPost(akteur, { art: "schaden", id: s.id }),
    rechte.schreiben ? schadenAuswahl(akteur, s.id) : null,
    rechte.schreiben ? aufgabenAuswahl(akteur, ort) : null,
    rechte.schreiben ? finanzAuswahl(akteur, ort) : null,
    rechte.schreiben && mensch && s.kontakt ? schadenSchreibenVorgaben(akteur, s.id) : { rechnungAn: "" },
    rechte.schreiben && mensch && s.kontakt ? holeUnterschriftWahl(akteur, s.wohnungId ? { wohnungId: s.wohnungId } : { wohnobjektId: s.wohnobjektId! }) : null,
  ]);
  // Paket „mailversand“
  const [bereit, mails] = await Promise.all([holeMailBereit(akteur, { schadenId: s.id }), listeMails(akteur, { schadenId: s.id, proSeite: 20 })]);
  const vomMieter = istMietermeldung(s);
  const versteckt = { id: s.id, baseVersion: String(s.version) };
  const buchungOpt = finanzen && buchungsOptionen(finanzen);
  const mieter = s.mietverhaeltnis?.mieter.map((m) => m.name).join(", ");
  const ortName = ortText(s);

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Schäden", href: "/schaeden" }, { text: ortName, href: s.wohnungId ? `/wohnungen/${s.wohnungId}` : `/wohnobjekte/${s.wohnobjektId}` }, { text: "Schaden" }]} />}
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {s.titel}
            <Abzeichen ton={STATUS_TON[s.status]}>{SCHADEN_STATUS_TEXT[s.status]}</Abzeichen>
            <SchadenAbzeichen s={s} />
          </span>
        }
        beschreibung={ortName}
        aktionen={
          <>
            {rechte.schreiben && (
              <FormularDialog
                adresse="schadenverlauf-neu"
                mindestens="mittel"
                knopf="Status und Notiz"
                knopfVariante="primaer"
                titel="Status und Notiz"
                aktion={trageVerlaufEinAktion}
                felder={verlaufFelder(vomMieter && mensch)}
                versteckt={versteckt}
                absenden="Eintragen"
              />
            )}
            {aufgaben &&
              (vomMieter ? (
                <FormularDialog
                  knopf="Einordnen"
                  icon="stift"
                  titel="Meldung einordnen"
                  beschreibung="Titel und Beschreibung bleiben, wie der Mieter sie geschrieben hat. Eigene Angaben gehören als interne Notiz in den Verlauf."
                  aktion={aendereSchadenAktion}
                  felder={EINORDNUNG_FELDER}
                  werte={schadenWerte(s)}
                  versteckt={{ ...schadenWerte(s), ...versteckt }}
                />
              ) : (
                <SchadenDialog knopf="Bearbeiten" icon="stift" titel="Schaden bearbeiten" aktion={aendereSchadenAktion} optionen={schadenOptionen(aufgaben, heute())} ortFest={ortWert} werte={schadenWerte(s)} versteckt={versteckt} />
              ))}
            {rechte.unterangabeLoeschen && (
              <LoeschenDialog
                aktion={loescheSchadenAktion}
                id={s.id}
                was="Schaden"
                text={`Der Schaden verschwindet${vomMieter ? ", auch im Mieterbereich" : ""}. Verknüpfte Buchungen, Dokumente und Aufgaben bleiben erhalten. Das lässt sich nicht rückgängig machen.${postBleibtText(postZahl(post.eintraege))}`}
                mitgeloescht={[`Verlauf mit ${s.verlauf.length} ${s.verlauf.length === 1 ? "Eintrag" : "Einträgen"}`, ...(s.fotos.length ? [s.fotos.length === 1 ? "1 Foto" : `${s.fotos.length} Fotos`] : [])]}
              />
            )}
          </>
        }
      />
      {/* Am Handy: Meldung, Verlauf mit Kosten und Dokumenten, dann die Karten zum Bearbeiten; breit stehen sie links unter der Meldung. */}
      <div className="detail detail-karten-links">
        <div className="min-w-0">
          <Karte data-testid="schaden-angaben">
            <KarteKopf
              titel={vomMieter ? "Meldung des Mieters" : "Schaden"}
              aktionen={rechte.schreiben && s.fotos.length < MAX_FOTOS_SCHADEN && <FotosDialog schadenId={s.id} max={MAX_FOTOS_SCHADEN - s.fotos.length} aktion={fuegeSchadenFotosHinzuAktion} />}
            />
            <KarteInhalt className="flex flex-col gap-5">
              {s.beschreibung && <p className="lesebreite text-sm break-words whitespace-pre-line">{s.beschreibung}</p>}
              <FotoGalerie
                basis={`/api/schaeden/${s.id}/fotos`}
                fotos={s.fotos.map((f, i) => ({
                  id: f.id,
                  text: f.vomMieter ? "vom Mieter" : undefined,
                  statt: eingangHinweis(f),
                  aktion: rechte.unterangabeLoeschen && <LoeschenDialog aktion={entferneSchadenFotoAktion} id={f.id} was="Foto" nurIcon knopf={`Foto ${i + 1} löschen`} text={f.vomMieter ? "Das Foto verschwindet auch im Mieterbereich. Das lässt sich nicht rückgängig machen." : undefined} />,
                }))}
              />
              <Datenliste
                eintraege={[
                  { titel: "Raum oder Bereich", wert: s.raum },
                  { titel: "Kategorie", wert: SCHADEN_KATEGORIE_TEXT[s.kategorie] },
                  { titel: "Gemeldet am", wert: formatiereDatum(s.gemeldetAm) },
                  { titel: "Gemeldet von", wert: SCHADEN_MELDER_TEXT[s.gemeldetVon] },
                  ...(s.mietverhaeltnis ? [{ titel: "Mietverhältnis", wert: <Verweis href={`/mietverhaeltnisse/${s.mietverhaeltnis.id}`}>{mieter || "ohne Mieter"}</Verweis> }] : []),
                  ...(s.abgeschlossenAm ? [{ titel: "Abgeschlossen am", wert: formatiereDatum(s.abgeschlossenAm) }] : []),
                ]}
              />
            </KarteInhalt>
          </Karte>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Karte>
            <KarteKopf titel="Verlauf" />
            <SchadenVerlauf verlauf={s.verlauf} />
          </Karte>
          <div className="raster-breit items-start">
            <KostenKarte s={s} bezuege={bezuege} auswahl={auswahl} optionen={buchungOpt} ort={ortWert} />
            <PostKarte s={s} post={post} auswahl={auswahl} />
            <AufgabenKarte s={s} bezuege={bezuege} optionen={aufgaben && aufgabenOptionen(aufgaben)} ort={ortWert} />
          </div>
          <MailListe grenze={SICHTBAR} mails={mails.eintraege} ohneBezug ueberschrift={`Gesendete E-Mails (${mails.gesamt})`} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <VorgangKarte s={s} auswahl={auswahl} mensch={mensch} rechnungAn={vorgaben.rechnungAn} mailBereit={bereit} unterschrift={unterschrift} />
          <KostentraegerKarte s={s} schreiben={rechte.schreiben} optionen={buchungOpt} ort={ortWert} />
          <VersicherungKarte s={s} auswahl={auswahl} optionen={buchungOpt} ort={ortWert} kosten={bezuege.kosten} />
        </div>
      </div>
    </>
  );
}
