// Bereich „Zahlungserinnerungen und Mahnungen“ am Mietkonto (Paket „kaution“): bei Rückstand (nach der Schonfrist) die
// Aktionen „Zahlungserinnerung erstellen“ und – wenn es eine nicht erledigte Erinnerung gibt – „Mahnung erstellen“, der
// Verlauf (Art, Datum, Rückstand, Frist, Dokument, versendet, erledigt durch Zahlung am) und der sachliche Hinweis auf die
// Schwelle zur außerordentlichen Kündigung. Server-Komponente. Per E-Mail geht ein Schreiben nur über Entwurf und Vorschau hinaus (Paket
// „mailversand“); „versendet“ vermerkt auch danach ein Mensch.

import { KurzListe } from "@/components/ui/kurz-liste";
import { erstelleMahnschreibenAktion, vermerkeVersandAktion } from "@/app/(app)/mietverhaeltnisse/kaution-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { SchreibenSendenKnopf, VersandVermerke, versandWerte } from "@/components/mail/mail-am-dokument";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { unterschriftTeile } from "@/components/unterschrift/felder";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { FRIST_VORGABE, MAHN_ART_TEXT, VERSAND_TEXT, type MahnArt } from "@/lib/mahnwesen/regeln";
import { fristLaeuftText, mindestTage } from "@/lib/mahnwesen/reihenfolge";
import { MAHN_VORLAGE, postenText } from "@/lib/mahnwesen/schreiben";
import type { UnterschriftWahl } from "@/lib/unterschrift/arten";
import type { MailStand } from "@/server/dienste/mail-listen";
import type { holeMahnStand } from "@/server/dienste/mahnwesen";
import { MAHN_FELDER, VERSAND_FELDER } from "./felder";

type Stand = Awaited<ReturnType<typeof holeMahnStand>>;

function ErstellenDialog({ art, stand, mietverhaeltnisId, heute, hinweis, unterschrift }: { art: MahnArt; stand: Stand; mietverhaeltnisId: string; heute: Date; hinweis: string | null; unterschrift: UnterschriftWahl | null }) {
  const u = unterschriftTeile(unterschrift, art === "MAHNUNG" ? "MAHNUNG" : "ZAHLUNGSERINNERUNG");
  const summe = stand.offen.reduce((s, p) => s + p.offenCent, 0);
  // Paket „schreiben“: Mahnung während der Frist der Erinnerung nur mit Bestätigung; Frist immer danach.
  const e = art === "MAHNUNG" ? stand.erinnerung : null;
  const fristTage = e ? Math.max(FRIST_VORGABE.MAHNUNG, mindestTage(heute, e.fristBis)) : FRIST_VORGABE[art];
  const felder = [
    ...MAHN_FELDER(FRIST_VORGABE[art]),
    ...(e?.fristLaeuft
      ? [{ name: "trotzFrist", beschriftung: "Ich mahne trotzdem schon jetzt, obwohl die Frist der Zahlungserinnerung noch läuft", typ: "schalter" as const, breit: true }]
      : []),
    ...u.felder,
  ];
  const vorErinnerung = art === "ERINNERUNG" ? stand.erinnerungHinweis : null;
  return (
    <FormularDialog
      knopf={`${MAHN_ART_TEXT[art]} erstellen`}
      knopfVariante={art === "MAHNUNG" ? "primaer" : "sekundaer"}
      icon="plus"
      titel={`${MAHN_ART_TEXT[art]} erstellen`}
      beschreibung={`Muster ohne Rechtsberatung (Mustertext ${MAHN_VORLAGE.version}, Stand ${MAHN_VORLAGE.stand}). Dabei wird nichts verschickt, und die App rechnet keine Mahngebühren und keine Verzugszinsen; das PDF liegt danach als Dokument am Mietverhältnis.`}
      vorspann={
        <div className="flex flex-col gap-2 text-sm">
          {hinweis && <Meldung ton="hinweis">{hinweis}</Meldung>}
          {e?.fristLaeuft && (
            <Meldung ton="hinweis">
              {fristLaeuftText(e)} Ohne Bestätigung wird keine Mahnung erzeugt.
            </Meldung>
          )}
          {vorErinnerung && <Meldung ton="hinweis">{vorErinnerung}</Meldung>}
          <p className="font-medium">Offene Beträge laut Mietkonto (nach der Schonfrist)</p>
          <ul className="divide-y divide-rand rounded-lg border border-rand" aria-label="Offene Beträge">
            {stand.offen.map((p) => (
              <li key={p.schluessel} className="flex flex-wrap justify-between gap-2 px-3 py-2 tabular-nums">
                <span>
                  {postenText(p, stand.konto?.kontoAb ?? null)} <span className="text-gedaempft">· fällig {formatiereDatum(p.faelligAm)}</span>
                </span>
                <span>{euroText(p.offenCent)}</span>
              </li>
            ))}
          </ul>
          <p className="text-right font-semibold tabular-nums">Zusammen {euroText(summe)}</p>
        </div>
      }
      aktion={erstelleMahnschreibenAktion}
      felder={felder}
      werte={{ datum: datumZuEingabe(heute), fristTage: String(fristTage), ...(e?.fristLaeuft ? { trotzFrist: "nein" } : {}), ...u.werte }}
      versteckt={{ mietverhaeltnisId, art, ...u.versteckt }}
      absenden="PDF erzeugen"
    />
  );
}

export function MahnBereich({
  stand,
  mietverhaeltnisId,
  heute,
  schreiben,
  mensch,
  anschriftHinweis = null,
  mail,
  unterschrift,
}: {
  stand: Stand;
  mietverhaeltnisId: string;
  heute: Date;
  schreiben: boolean;
  mensch: boolean;
  /** Paket „schreiben“: Hinweis zur Anschrift nach Auszug (`empfaengerAnschrift`) */
  anschriftHinweis?: string | null;
  mail: MailStand;
  unterschrift: UnterschriftWahl | null;
}) {
  if (!stand.konto) return null;
  const rueckstand = stand.offen.length > 0;
  if (!rueckstand && stand.verlauf.length === 0) return null;
  const erstellen = schreiben && mensch && rueckstand;
  return (
    <section aria-labelledby="mahnungen-titel" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="mahnungen-titel" className="text-base font-semibold tracking-tight">
          Zahlungserinnerungen und Mahnungen
        </h2>
        {erstellen && (
          <div className="flex flex-wrap items-center gap-2">
            <ErstellenDialog art="ERINNERUNG" unterschrift={unterschrift} stand={stand} mietverhaeltnisId={mietverhaeltnisId} heute={heute} hinweis={anschriftHinweis} />
            {stand.mahnungMoeglich && <ErstellenDialog art="MAHNUNG" unterschrift={unterschrift} stand={stand} mietverhaeltnisId={mietverhaeltnisId} heute={heute} hinweis={anschriftHinweis} />}
          </div>
        )}
      </div>
      {stand.schwelle?.erreicht && (
        <Meldung ton="hinweis" className="mb-3">
          Nach den gebuchten Daten ist {stand.schwelle.fall === "a" ? "die Miete für zwei aufeinanderfolgende Termine mit mehr als einer Monatsmiete" : "über mehr als zwei Termine ein Betrag in Höhe von zwei Monatsmieten"}{" "}
          offen ({euroText(stand.schwelle.offenCent)}; § 543 Abs. 2 Satz 1 Nr. 3, § 569 Abs. 3 Nr. 1 BGB). Was daraus folgt, bitte rechtlich prüfen lassen.
        </Meldung>
      )}
      {stand.verlauf.length === 0 ? (
        <p className="text-sm text-gedaempft">Noch kein Schreiben erstellt.</p>
      ) : (
        <KurzListe className="rounded-xl border border-rand bg-flaeche text-sm" aria-label="Verlauf der Schreiben">
          {stand.verlauf.map((m) => (
            <li key={m.id} className="flex flex-col gap-1.5 px-4 py-3" data-mahnschreiben={m.art}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">
                  {MAHN_ART_TEXT[m.art]} vom {formatiereDatum(m.datum)}
                </span>
                {m.erledigtAm ? (
                  <Abzeichen ton="erfolg">erledigt durch Zahlung am {formatiereDatum(m.erledigtAm)}</Abzeichen>
                ) : m.fristBis.getTime() < heute.getTime() ? (
                  <Abzeichen ton="fehler">Frist abgelaufen</Abzeichen>
                ) : (
                  <Abzeichen ton="warnung">offen</Abzeichen>
                )}
              </div>
              <p className="text-gedaempft tabular-nums">
                Rückstand {euroText(m.rueckstandCent)}
                {!m.erledigtAm && m.nochOffenCent !== null && m.nochOffenCent < m.rueckstandCent && ` · davon noch offen ${euroText(m.nochOffenCent)}`} · Frist{" "}
                {formatiereDatum(m.fristBis)}
                {m.versendetAm && m.versandWeg && ` · versendet am ${formatiereDatum(m.versendetAm)} (${VERSAND_TEXT[m.versandWeg]})`}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                {m.dokumentId && (
                  <Verweis href={`/dokumente/${m.dokumentId}`}>PDF ansehen</Verweis>
                )}
                {m.dokumentId && <SchreibenSendenKnopf dokumentId={m.dokumentId} stand={mail} />}
                {schreiben && !m.versendetAm && (
                  <FormularDialog
                    knopf="Als versendet vermerken"
                    knopfVariante="geist"
                    titel="Als versendet vermerken"
                    beschreibung="Hier halten Sie nur fest, wann und wie das Schreiben rausging; dabei wird nichts verschickt."
                    aktion={vermerkeVersandAktion}
                    felder={VERSAND_FELDER}
                    werte={versandWerte(mail, m.dokumentId, heute)}
                    versteckt={{ id: m.id, baseVersion: String(m.version) }}
                  />
                )}
              </div>
              {m.dokumentId && <VersandVermerke dokumentId={m.dokumentId} stand={mail} />}
            </li>
          ))}
        </KurzListe>
      )}
    </section>
  );
}
