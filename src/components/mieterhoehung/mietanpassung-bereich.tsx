// Bereich „Mietanpassung“ am Mietverhältnis (Paket „mieterhoehung“): Art (Vergleichs-, Index-, Staffelmiete), Weg zur Prüfung
// bzw. zu den Staffeln und Verlauf der Schreiben mit Versand, Zustimmung und Übernahme. Server-Komponente. Per
// E-Mail geht ein Schreiben nur über Entwurf und Vorschau hinaus (Paket „mailversand“); „versendet“ vermerkt auch danach ein Mensch.

import { KurzListe } from "@/components/ui/kurz-liste";
import { nimmErhoehungErgebnisZurueckAktion, setzeErhoehungErgebnisAktion, setzeMietanpassungAktion, uebernimmMieterhoehungAktion, vermerkeErhoehungVersandAktion } from "@/app/(app)/mietverhaeltnisse/mieterhoehung-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import { SchreibenSendenKnopf, VersandVermerke, versandWerte } from "@/components/mail/mail-am-dokument";
import { Abzeichen, type AbzeichenTon } from "@/components/ui/abzeichen";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { MehrImWissen } from "@/components/wissen/mehr-im-wissen";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { formularSeite } from "@/lib/formular/adresse";
import { centZuEingabe, euroText } from "@/lib/geld";
import { VERSAND_TEXT } from "@/lib/mahnwesen/regeln";
import { ERHOEHUNG_TEXT, MIETANPASSUNG_TEXT, offen, zustandText, zustandVon, type Zustand } from "@/lib/mieterhoehung/arten";
import { offeneErhoehungHinweise, stufenNachEndeHinweis } from "@/lib/mieterhoehung/mietende";
import { indexStandText, indexwertText } from "@/lib/mieterhoehung/indexmiete";
import type { MailStand } from "@/server/dienste/mail-listen";
import type { holeMietanpassung } from "@/server/dienste/mietanpassung";
import type { listeMieterhoehungen } from "@/server/dienste/mieterhoehungen";
import { ANPASSUNG_ART_FELDER, ERGEBNIS_FELDER, ERHOEHUNG_VERSAND_FELDER, UEBERNAHME_FELDER } from "./felder";

type Stand = Awaited<ReturnType<typeof holeMietanpassung>>;
type Schreiben = Awaited<ReturnType<typeof listeMieterhoehungen>>[number];

const TON: Record<Zustand, AbzeichenTon> = {
  erzeugt: "neutral",
  versendet: "akzent",
  "frist-abgelaufen": "fehler",
  "zu-uebernehmen": "warnung",
  zugestimmt: "erfolg",
  uebernommen: "erfolg",
  abgelehnt: "neutral",
  zurueckgezogen: "neutral",
};

const WEG = {
  VERGLEICHSMIETE: "Mieterhöhung prüfen",
  INDEXMIETE: "Indexanpassung prüfen",
  STAFFELMIETE: "Staffeln erfassen",
} as const;

function Aktionen({ m, heute, mail }: { m: Schreiben; heute: Date; mail: MailStand }) {
  const versteckt = { id: m.id, baseVersion: String(m.version) };
  const verlangen = m.art === "VERGLEICHSMIETE";
  if (!offen(m)) {
    if (m.mietstufeId) return null;
    return (
      <FormularDialog
        knopf="Ergebnis zurücknehmen"
        knopfVariante="geist"
        titel="Ergebnis zurücknehmen"
        beschreibung="Das Schreiben gilt dann wieder als offen. An der Miete ändert sich nichts."
        aktion={nimmErhoehungErgebnisZurueckAktion}
        felder={[]}
        versteckt={versteckt}
        absenden="Zurücknehmen"
      />
    );
  }
  return (
    <>
      <FormularDialog
        knopf={m.versendetAm ? "Versand oder Zugang ändern" : "Als versendet vermerken"}
        knopfVariante={m.versendetAm ? "geist" : "sekundaer"}
        titel={m.versendetAm ? "Versand oder Zugang ändern" : "Als versendet vermerken"}
        beschreibung="Hier halten Sie nur fest, wann und wie das Schreiben rausging und wann es angekommen ist; dabei wird nichts verschickt."
        aktion={vermerkeErhoehungVersandAktion}
        felder={ERHOEHUNG_VERSAND_FELDER}
        werte={{ ...(m.versendetAm ? { versendetAm: datumZuEingabe(m.versendetAm), versandWeg: m.versandWeg ?? "POST" } : versandWerte(mail, m.dokumentId, heute)), zugangAm: datumZuEingabe(m.zugangAm) }}
        versteckt={versteckt}
      />
      {m.versendetAm && (
        <FormularDialog
          knopf={verlangen ? "Zustimmung erhalten" : "Neue Miete übernehmen"}
          titel={verlangen ? "Zustimmung erhalten" : "Neue Miete übernehmen"}
          beschreibung={verlangen ? "Erst damit ändert sich die Miete. Hat der Mieter nur zum Teil zugestimmt, tragen Sie den Betrag ein, dem er zugestimmt hat." : "Legt die neue Mietstufe an und schreibt den Indexstand am Mietverhältnis fort."}
          aktion={uebernimmMieterhoehungAktion}
          felder={UEBERNAHME_FELDER(verlangen)}
          werte={{ zustimmungAm: datumZuEingabe(heute), gueltigAb: datumZuEingabe(m.wirksamAb), kaltmiete: centZuEingabe(m.neuCent), stufeAnlegen: "ja" }}
          versteckt={versteckt}
          absenden="Übernehmen"
        />
      )}
      {m.versendetAm && verlangen && (
        <FormularDialog
          knopf="Abgelehnt"
          knopfVariante="geist"
          titel="Abgelehnt oder keine Zustimmung"
          beschreibung="Hält nur fest, dass der Mieter nicht zugestimmt hat. Die Miete bleibt, wie sie ist."
          aktion={setzeErhoehungErgebnisAktion}
          felder={ERGEBNIS_FELDER}
          werte={{ datum: datumZuEingabe(heute) }}
          versteckt={{ ...versteckt, ergebnis: "ABGELEHNT" }}
        />
      )}
      <FormularDialog
        knopf="Zurückziehen"
        knopfVariante="geist"
        titel="Als zurückgezogen vermerken"
        beschreibung="Für Schreiben, die Sie nicht verschicken oder nicht weiterverfolgen. Das PDF bleibt am Mietverhältnis."
        aktion={setzeErhoehungErgebnisAktion}
        felder={ERGEBNIS_FELDER}
        werte={{ datum: datumZuEingabe(heute) }}
        versteckt={{ ...versteckt, ergebnis: "ZURUECKGEZOGEN" }}
      />
    </>
  );
}

export function MietanpassungBereich({ stand, schreiben, heute, bearbeiten, mail }: { stand: Stand; schreiben: Schreiben[]; heute: Date; /** Web-Sitzung mit Schreibrecht */ bearbeiten: boolean; mail: MailStand }) {
  const { art, index } = stand;
  const beendet = stand.ende !== null && stand.ende.getTime() < heute.getTime();
  const gesperrt = art === "VERGLEICHSMIETE" ? stand.ausschluss558 : null;
  const offene = schreiben.some(offen);
  // Paket „kuendigung“: Mietende steht fest – offene Schreiben und spätere Stufen nennen, nichts von selbst zurückziehen
  const stufenHinweis = stufenNachEndeHinweis(stand.stufen, stand.ende);
  const endeHinweise = [...offeneErhoehungHinweise(stand.ende, schreiben.filter(offen)), ...(stufenHinweis ? [stufenHinweis] : [])];
  return (
    <section aria-labelledby="mietanpassung-titel" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="mietanpassung-titel" className="scroll-mt-20 text-base font-semibold tracking-tight">
          Mietanpassung
        </h2>
        {bearbeiten && !beendet && (
          <div className="flex flex-wrap items-center gap-2">
            <FormularDialog
              knopf="Art ändern"
              icon="stift"
              titel="Art der Mietanpassung"
              beschreibung="Bestimmt, welche Wege die App anbietet. An der heutigen Miete ändert sich nichts."
              aktion={setzeMietanpassungAktion}
              felder={ANPASSUNG_ART_FELDER}
              werte={{ art, indexMonat: index ? datumZuEingabe(index.monat).slice(0, 7) : "", indexWert: index ? indexwertText(index.wertZehntel) : "", indexBasisjahr: index ? String(index.basisjahr) : "" }}
              versteckt={{ mietverhaeltnisId: stand.mietverhaeltnisId, baseVersion: String(stand.version) }}
            />
            {!gesperrt && (art !== "INDEXMIETE" || index) && (
              <FormularLink href={formularSeite(`/mietverhaeltnisse/${stand.mietverhaeltnisId}/mieterhoehung`)}>{WEG[art]}</FormularLink>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-3 rounded-xl border border-rand bg-flaeche px-4 py-3 text-sm">
        <p>
          <span className="font-medium">{MIETANPASSUNG_TEXT[art]}</span>
          {!stand.artGewaehlt && <span className="text-gedaempft"> · Vorgabe, noch nicht gewählt</span>}
        </p>
        {stand.ausschluss558 && <p className="text-gedaempft">{stand.ausschluss558}</p>}
        {stand.vertragArt && <Meldung ton="hinweis">Der hier erzeugte Mietvertrag vereinbart eine {MIETANPASSUNG_TEXT[stand.vertragArt]}. Bitte die Art prüfen.</Meldung>}
        {art === "INDEXMIETE" && (index ? <p>Heutige Miete beruht auf dem Indexstand {indexStandText(index)}.</p> : <Meldung ton="hinweis">Es fehlt der Indexstand, auf dem die heutige Miete beruht. Ohne ihn lässt sich keine Anpassung rechnen; bitte unter „Art ändern“ eintragen.</Meldung>)}
        {art === "STAFFELMIETE" &&
          (stand.naechsteStaffeln.length === 0 ? (
            <p className="text-gedaempft">Keine künftige Staffel eingetragen.</p>
          ) : (
            <ul aria-label="Nächste Staffeln" className="flex flex-col gap-1 tabular-nums">
              {stand.naechsteStaffeln.map((s) => (
                <li key={s.gueltigAb.getTime()}>
                  ab {formatiereDatum(s.gueltigAb)}: <span className="font-medium">{euroText(s.kaltmieteCent)} kalt</span>
                </li>
              ))}
            </ul>
          ))}
        {endeHinweise.map((x) => (
          <Meldung key={x} ton="hinweis">
            {x}
          </Meldung>
        ))}
        {offene && <p className="text-xs text-gedaempft">Solange kein Ergebnis eingetragen ist, bleibt die Miete unverändert.</p>}
        <MehrImWissen href={art === "VERGLEICHSMIETE" ? "/wissen/mieterhoehung-vergleichsmiete" : "/wissen/index-und-staffelmiete"} />
      </div>
      {schreiben.length > 0 && (
        <KurzListe className="mt-3 rounded-xl border border-rand bg-flaeche text-sm" aria-label="Verlauf der Mieterhöhungen">
          {schreiben.map((m) => (
            <li key={m.id} className="flex flex-col gap-1.5 px-4 py-3" data-mieterhoehung={m.art}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">
                  {ERHOEHUNG_TEXT[m.art]} vom {formatiereDatum(m.datum)}
                </span>
                <Abzeichen ton={TON[zustandVon(m, heute)]}>{zustandText(m, heute)}</Abzeichen>
              </div>
              <p className="text-gedaempft tabular-nums">
                {euroText(m.bisherCent)} → {euroText(m.neuCent)} kalt ab {formatiereDatum(m.wirksamAb)}
                {m.fristBis && ` · Zustimmung bis ${formatiereDatum(m.fristBis)}`} · {m.zugangAm ? `zugegangen am ${formatiereDatum(m.zugangAm)}` : `Zugang angenommen am ${formatiereDatum(m.zugangAngenommen)}`}
                {m.versendetAm && m.versandWeg && ` · versendet am ${formatiereDatum(m.versendetAm)} (${VERSAND_TEXT[m.versandWeg]})`}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {m.dokumentId && (
                  <Verweis href={`/dokumente/${m.dokumentId}`}>PDF ansehen</Verweis>
                )}
                {m.dokumentId && <SchreibenSendenKnopf dokumentId={m.dokumentId} stand={mail} />}
                {bearbeiten && <Aktionen m={m} heute={heute} mail={mail} />}
              </div>
              {m.dokumentId && <VersandVermerke dokumentId={m.dokumentId} stand={mail} />}
            </li>
          ))}
        </KurzListe>
      )}
    </section>
  );
}
