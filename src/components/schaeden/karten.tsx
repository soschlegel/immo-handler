// Karten eines Schadens (Paket „schaeden“): Handwerker und Termin mit den zwei Schreiben, Kostenträger mit den Wegen zu Kaution
// und Einnahme, Versicherungsfall. Die App legt aus diesen Karten nichts von selbst an.

import { legeKautionsbewegungAnAktion } from "@/app/(app)/mietverhaeltnisse/kaution-aktionen";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { erzeugeHandwerkerauftragAktion, erzeugeTerminankuendigungAktion, legeSchadenBuchungAnAktion, setzeKostentraegerAktion, setzeVersicherungAktion, setzeVorgangAktion } from "@/app/(app)/schaeden/aktionen";
import { BuchungDialog } from "@/components/finanzen/buchung-dialog";
import type { BuchungsOptionen } from "@/components/finanzen/felder";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { BEWEGUNG_FELDER } from "@/components/kaution/felder";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { unterschriftTeile } from "@/components/unterschrift/felder";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { centZuEingabe, euroText } from "@/lib/geld";
import { kontaktAnzeigeName } from "@/lib/kontakt-rolle";
import { KOSTENTRAEGER_TEXT, VERSICHERUNG_STATUS_TEXT } from "@/lib/schaeden/arten";
import { istMietermeldung, terminText, type SchadenKosten } from "@/lib/schaeden/regeln";
import type { UnterschriftWahl } from "@/lib/unterschrift/arten";
import type { MailBereit } from "@/server/dienste/mail-listen";
import type { SchadenAnsicht } from "@/server/dienste/schaeden";
import { OhneWegKnopf } from "@/components/mail/mail-am-dokument";
import { AuftragDialog } from "./auftrag-dialog";
import { AuftragMailDialog } from "./auftrag-mail-dialog";
import { KOSTENTRAEGER_FELDER, TERMIN_FELDER, versicherungFelder, vorgangFelder, vorgangWerte, type HandwerkerWahl } from "./felder";

type Auswahl = {
  kontakte: HandwerkerWahl[];
  vertraege: { id: string; name: string; anbieter: string | null }[];
} | null;
const versteckt = (s: SchadenAnsicht) => ({ id: s.id, baseVersion: String(s.version) });

export function VorgangKarte({ s, auswahl, mensch, rechnungAn, mailBereit, unterschrift }: { s: SchadenAnsicht; unterschrift: UnterschriftWahl | null; auswahl: Auswahl; mensch: boolean; rechnungAn: string; /** Paket „mailversand“ */ mailBereit: MailBereit }) {
  const k = s.kontakt;
  const telefon = k?.telefon || k?.mobil;
  const termin = unterschriftTeile(unterschrift, "TERMINANKUENDIGUNG");
  return (
    <Karte data-testid="schaden-vorgang">
      <KarteKopf
        titel="Handwerker und Termin"
        aktionen={
          auswahl && (
            <FormularDialog adresse="schadenvorgang-neu" knopf="Eintragen" icon="stift" titel="Handwerker und Termin" aktion={setzeVorgangAktion} felder={vorgangFelder(auswahl.kontakte, istMietermeldung(s))} werte={vorgangWerte(s)} versteckt={versteckt(s)} />
          )
        }
      />
      <KarteInhalt className="flex flex-col gap-4">
        <Datenliste
          eintraege={[
            { titel: "Handwerker", wert: k && [k.firma, kontaktAnzeigeName(k)].filter((w, i, a) => w && a.indexOf(w) === i).join("\n"), breit: true },
            ...(telefon ? [{ titel: "Telefon", wert: <Verweis href={`tel:${telefon.replace(/\s/g, "")}`}>{telefon}</Verweis> }] : []),
            { titel: "Beauftragt am", wert: formatiereDatum(s.beauftragtAm) },
            { titel: "Kostenschätzung", wert: s.kostenschaetzungCent !== null && euroText(s.kostenschaetzungCent) },
            { titel: "Termin", wert: terminText(s), breit: true },
          ]}
        />
        {auswahl && mensch && (
          <div className="flex flex-wrap items-center gap-2 border-t border-rand pt-4">
            {k ? (
              <AuftragDialog
                schadenId={s.id}
                fotoIds={s.fotos.filter((f) => !f.imEingang).map((f) => f.id)}
                mitMieter={s.mietverhaeltnisId !== null}
                werte={{ beschreibung: s.beschreibung || s.titel, datum: datumZuEingabe(heute()), kostenArt: "OHNE", rechnungAn, wunschtermin: terminText(s) }}
                aktion={erzeugeHandwerkerauftragAktion}
                unterschrift={unterschrift}
              />
            ) : (
              <p className="text-xs text-gedaempft">Mit einem Handwerker lässt sich hier ein Auftrag schreiben, mit einem Termin auch die Ankündigung an den Mieter.</p>
            )}
            {k && mailBereit.schreibbar && mailBereit.grund && <OhneWegKnopf bereit={mailBereit} text="Auftrag per E-Mail" />}
            {k && mailBereit.schreibbar && !mailBereit.grund && (
              <AuftragMailDialog
                schadenId={s.id}
                fotoIds={s.fotos.filter((f) => !f.imEingang).map((f) => f.id)}
                mitMieter={s.mietverhaeltnisId !== null}
                an={k.email}
                werte={{ beschreibung: s.beschreibung || s.titel, wunschtermin: terminText(s), angebot: "nein", mieterNennen: "nein" }}
              />
            )}
            {k && s.mietverhaeltnisId && s.terminAm && (
              <FormularDialog
                adresse="schadentermin-neu"
                mindestens="mittel"
                knopf="Termin ankündigen"
                titel="Terminankündigung an den Mieter"
                beschreibung={`Erzeugt ein PDF zum Termin am ${terminText(s)}. Muster ohne Rechtsberatung; verschickt wird nichts, und der Mieter sieht das Dokument nicht im Mieterbereich.`}
                aktion={erzeugeTerminankuendigungAktion}
                felder={[...TERMIN_FELDER, ...termin.felder]}
                werte={{ anlass: s.titel, datum: datumZuEingabe(heute()), ...termin.werte }}
                versteckt={{ id: s.id, ...termin.versteckt }}
                absenden="PDF erzeugen"
              />
            )}
          </div>
        )}
      </KarteInhalt>
    </Karte>
  );
}

export function KostentraegerKarte({ s, schreiben, optionen, ort }: { s: SchadenAnsicht; schreiben: boolean; optionen: BuchungsOptionen | null; ort: string }) {
  const vomMieter = s.kostentraeger === "MIETER" || s.kostentraeger === "GETEILT";
  const betrag = s.forderungCent === null ? "" : centZuEingabe(s.forderungCent);
  return (
    <Karte data-testid="schaden-kostentraeger">
      <KarteKopf
        titel="Wer trägt die Kosten?"
        aktionen={
          schreiben && (
            <FormularDialog
              knopf="Festlegen"
              icon="stift"
              titel="Wer trägt die Kosten?"
              aktion={setzeKostentraegerAktion}
              felder={KOSTENTRAEGER_FELDER}
              werte={{ kostentraeger: s.kostentraeger, kostentraegerNotiz: s.kostentraegerNotiz ?? "", forderung: betrag, forderungNotiz: s.forderungNotiz ?? "" }}
              versteckt={versteckt(s)}
            />
          )
        }
      />
      <KarteInhalt className="flex flex-col gap-4">
        <Datenliste
          eintraege={[
            { titel: "Kostenträger", wert: KOSTENTRAEGER_TEXT[s.kostentraeger] },
            ...(vomMieter ? [{ titel: "Forderung (Vormerkung)", wert: s.forderungCent !== null && euroText(s.forderungCent) }] : []),
            { titel: "Notiz", wert: s.kostentraegerNotiz, aufklappbar: true },
            { titel: "Notiz zur Forderung", wert: s.forderungNotiz, aufklappbar: true },
          ]}
        />
        {vomMieter && schreiben && s.mietverhaeltnisId && optionen && (
          <div className="border-t border-rand pt-4">
            <p className="lesebreite mb-3 text-xs text-gedaempft">
              Die Vormerkung bucht nichts. Einen Betrag halten Sie als Einbehalt aus der{" "}
              <Verweis imText href={mvAbschnittHref(s.mietverhaeltnisId, "kaution")}>Kaution</Verweis>{" "}
              fest oder, wenn der Mieter zahlt, als Einnahme.
            </p>
            <div className="flex flex-wrap gap-2">
              <FormularDialog
                adresse="kautionsbewegung-neu"
                knopf="Einbehalt aus der Kaution"
                titel="Einbehalt aus der Kaution"
                beschreibung="Geht an die Kaution des Mietverhältnisses. Eine dabei gebuchte Einnahme verknüpfen Sie hier unter „Kosten“."
                aktion={legeKautionsbewegungAnAktion}
                felder={BEWEGUNG_FELDER}
                werte={{ art: "EINBEHALT", datum: datumZuEingabe(heute()), grund: "SCHADEN", betrag, text: `Schaden: ${s.titel}`.slice(0, 200) }}
                versteckt={{ mietverhaeltnisId: s.mietverhaeltnisId }}
                absenden="Erfassen"
              />
              <BuchungDialog
                adresse="schadenersatz-neu"
                neu
                knopf="Einnahme „Schadensersatz“"
                titel="Schadensersatz des Mieters buchen"
                aktion={legeSchadenBuchungAnAktion}
                optionen={optionen}
                ortFest={ort}
                werte={{ art: "EINNAHME", kategorie: "SONSTIGE", betrag, beschreibung: `Schadensersatz: ${s.titel}`.slice(0, 200), mietverhaeltnisId: s.mietverhaeltnisId, datum: datumZuEingabe(heute()) }}
                versteckt={{ schadenId: s.id, schadenRolle: "MIETER" }}
                absenden="Buchen"
              />
            </div>
          </div>
        )}
      </KarteInhalt>
    </Karte>
  );
}

export function VersicherungKarte({ s, auswahl, optionen, ort, kosten }: { s: SchadenAnsicht; auswahl: Auswahl; optionen: BuchungsOptionen | null; ort: string; kosten: SchadenKosten }) {
  const v = s.versicherungVertrag;
  const name = v ? [v.name, v.anbieter].filter(Boolean).join(" · ") : s.versicherungName;
  return (
    <Karte data-testid="schaden-versicherung">
      <KarteKopf
        titel={
          <span className="flex flex-wrap items-center gap-2">
            Versicherung
            {s.versicherungStatus && <Abzeichen ton={s.versicherungStatus === "REGULIERT" ? "erfolg" : s.versicherungStatus === "ABGELEHNT" ? "neutral" : "akzent"}>{VERSICHERUNG_STATUS_TEXT[s.versicherungStatus]}</Abzeichen>}
          </span>
        }
        aktionen={
          auswahl && (
            <FormularDialog
              adresse="schadenversicherung-neu"
              knopf={s.versicherungStatus ? "Ändern" : "Versicherungsfall erfassen"}
              icon="stift"
              titel="Versicherungsfall"
              aktion={setzeVersicherungAktion}
              felder={versicherungFelder(auswahl.vertraege)}
              werte={{
                versicherungStatus: s.versicherungStatus ?? "",
                versicherungVertragId: s.versicherungVertragId ?? "",
                versicherungName: s.versicherungName ?? "",
                schadennummer: s.schadennummer ?? "",
                versicherungGemeldetAm: datumZuEingabe(s.versicherungGemeldetAm),
                erstattungErwartet: s.erstattungErwartetCent === null ? "" : centZuEingabe(s.erstattungErwartetCent),
              }}
              versteckt={versteckt(s)}
            />
          )
        }
      />
      <KarteInhalt className="flex flex-col gap-4">
        {!s.versicherungStatus ? (
          <p className="text-sm text-gedaempft">Kein Versicherungsfall erfasst.</p>
        ) : (
          <>
            <Datenliste
              eintraege={[
                { titel: "Versicherung", wert: name, breit: true },
                { titel: "Schadennummer", wert: s.schadennummer },
                { titel: "Gemeldet am", wert: formatiereDatum(s.versicherungGemeldetAm) },
                { titel: "Erwartete Erstattung", wert: s.erstattungErwartetCent !== null && euroText(s.erstattungErwartetCent) },
                { titel: "Erhaltene Erstattung", wert: euroText(kosten.erstattungVersicherungCent) },
                ...(kosten.einnahmenOhneAngabeCent > 0 ? [{ titel: "Einnahmen ohne Angabe", wert: `${euroText(kosten.einnahmenOhneAngabeCent)} – unter „Kosten“ angeben, ob sie von der Versicherung kommen`, breit: true }] : []),
              ]}
            />
            {optionen && (
              <div className="border-t border-rand pt-4">
                <BuchungDialog
                  adresse="schadenerstattung-neu"
                  neu
                  knopf="Erstattung buchen"
                  icon="plus"
                  titel="Erstattung der Versicherung buchen"
                  beschreibung="Eine Erstattung kann die abziehbaren Kosten mindern. Wie Sie sie steuerlich einordnen, entscheiden Sie an der Buchung – im Zweifel mit Ihrer Steuerberatung."
                  aktion={legeSchadenBuchungAnAktion}
                  optionen={optionen}
                  ortFest={ort}
                  werte={{ art: "EINNAHME", kategorie: "SONSTIGE", betrag: s.erstattungErwartetCent === null ? "" : centZuEingabe(s.erstattungErwartetCent), beschreibung: `Erstattung der Versicherung: ${s.titel}`.slice(0, 200), datum: datumZuEingabe(heute()) }}
                  versteckt={{ schadenId: s.id, schadenRolle: "VERSICHERUNG" }}
                  absenden="Buchen"
                />
              </div>
            )}
          </>
        )}
      </KarteInhalt>
    </Karte>
  );
}
