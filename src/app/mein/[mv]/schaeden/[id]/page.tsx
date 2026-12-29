import type { Metadata } from "next";
import { STATUS_TON } from "@/components/schaeden/felder";
import { FotoGalerie } from "@/components/schaeden/foto-galerie";
import { GesehenMerker } from "@/components/schaeden/gesehen-merker";
import { ErgaenzungFormular } from "@/components/schaeden/melde-formular";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Datenliste } from "@/components/ui/datenliste";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { MieterSeitenkopf as Seitenkopf } from "@/components/ui/mieter-seitenkopf";
import { formatiereDatum, formatiereZeitpunkt } from "@/lib/datum";
import { SCHADEN_STATUS_TEXT } from "@/lib/schaeden/arten";
import { istAbgeschlossen, terminText } from "@/lib/schaeden/regeln";
import { mieterFuerSeite } from "@/server/access/akteur";
import { oder404 } from "@/server/aktion";
import { darfSchadenMelden, holeMeinenSchaden } from "@/server/dienste/mieterportal-schaeden";
import { ergaenzeSchadenAktion, merkeSchadenGesehenAktion } from "../aktionen";

export const metadata: Metadata = { title: "Schadensmeldung" };

export default async function MeinSchadenSeite({ params, searchParams }: PageProps<"/mein/[mv]/schaeden/[id]">) {
  const { mv, id } = await params;
  const akteur = await mieterFuerSeite();
  const s = await oder404(holeMeinenSchaden(akteur, mv, id));
  const offen = !istAbgeschlossen(s.status);
  const ergaenzbar = offen && (await darfSchadenMelden(akteur, mv));
  const termin = terminText(s);
  return (
    <>
      {s.neuBis && !akteur.nurAnsicht && <GesehenMerker mietverhaeltnisId={mv} id={s.id} bis={s.neuBis.toISOString()} aktion={merkeSchadenGesehenAktion} />}
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Ihre Meldungen", href: `/mein/${mv}?reiter=schaeden` }, { text: "Meldung" }]} />}
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {s.titel}
            <Abzeichen ton={STATUS_TON[s.status]}>{SCHADEN_STATUS_TEXT[s.status]}</Abzeichen>
          </span>
        }
        beschreibung={`Gemeldet am ${formatiereDatum(s.gemeldetAm)}`}
      />
      {(await searchParams).gemeldet === "1" && (
        <Meldung ton="hinweis" className="mb-6">
          Ihre Meldung ist angekommen. In dringenden Fällen rufen Sie Ihren Vermieter bitte zusätzlich an.
        </Meldung>
      )}
      <div className="detail">
        <Karte>
          <KarteKopf titel="Ihre Meldung" />
          <KarteInhalt className="flex flex-col gap-5">
            <p className="lesebreite text-sm break-words whitespace-pre-line">{s.beschreibung}</p>
            <FotoGalerie basis={`/api/mein/schaeden/${s.id}/fotos`} fotos={s.fotos} />
            {s.raum && <Datenliste schlicht eintraege={[{ titel: "Ort in der Wohnung", wert: s.raum }]} />}
          </KarteInhalt>
        </Karte>
        <div className="flex min-w-0 flex-col gap-6">
          {termin && (
            <Karte data-testid="mein-schaden-termin">
              <KarteKopf titel="Handwerkertermin" />
              <KarteInhalt>
                <p className="text-sm font-medium">{termin}</p>
              </KarteInhalt>
            </Karte>
          )}
          <Karte data-testid="mein-schaden-verlauf">
            <KarteKopf titel="Verlauf" />
            <ol className="divide-y divide-rand">
              {s.verlauf.map((v) => (
                <li key={v.id} className="flex flex-col gap-1.5 px-5 py-3.5 text-sm">
                  <p className="text-xs text-gedaempft tabular-nums">{formatiereZeitpunkt(v.erstelltAm)}</p>
                  {v.nachStatus && <p className="font-medium">{SCHADEN_STATUS_TEXT[v.nachStatus]}</p>}
                  {v.mitteilung && (
                    <div className="border-l-2 border-akzent pl-3">
                      <p className="text-xs font-medium text-gedaempft">Nachricht Ihres Vermieters</p>
                      <p className="lesebreite break-words whitespace-pre-line">{v.mitteilung}</p>
                    </div>
                  )}
                  {(v.ergaenzung || (!v.nachStatus && v.fotos > 0)) && (
                    <div className="border-l-2 border-rand-stark pl-3">
                      <p className="text-xs font-medium text-gedaempft">Ihre Ergänzung{v.fotos > 0 && ` mit ${v.fotos === 1 ? "1 Foto" : `${v.fotos} Fotos`}`}</p>
                      {v.ergaenzung && <p className="lesebreite break-words whitespace-pre-line">{v.ergaenzung}</p>}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </Karte>
          {s.dokumente.length > 0 && (
            <Karte>
              <KarteKopf titel="Dokumente" />
              <ul className="divide-y divide-rand">
                {s.dokumente.map((d) => (
                  <li key={d.id} className="px-5 py-3 text-sm">
                    <DateiVerweis href={`/api/mein/dokumente/${d.id}/datei`}>{d.titel}</DateiVerweis>
                  </li>
                ))}
              </ul>
            </Karte>
          )}
          {ergaenzbar ? (
            <Karte>
              <KarteKopf titel="Etwas ergänzen" beschreibung="Neue Angaben oder Fotos nachreichen. Was Sie schon gemeldet haben, bleibt unverändert." />
              <KarteInhalt className="@container">
                {/* Neu nach jeder gesendeten Ergänzung: Text und Fotos sind dann wieder leer. */}
                <ErgaenzungFormular key={s.verlauf.length} mietverhaeltnisId={mv} id={s.id} aktion={ergaenzeSchadenAktion} />
              </KarteInhalt>
            </Karte>
          ) : (
            <p className="text-sm text-gedaempft">{akteur.nurAnsicht && offen ? "Hier kann der Mieter Text und Fotos ergänzen, solange das Mietverhältnis läuft." : offen ? "Das Mietverhältnis läuft nicht mehr; Ergänzungen bitte direkt an Ihren Vermieter." : "Die Meldung ist abgeschlossen. Tritt der Schaden wieder auf, melden Sie ihn bitte neu."}</p>
          )}
        </div>
      </div>
    </>
  );
}
