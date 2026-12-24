// Bereich „Kaution“ am Mietverhältnis (Paket „kaution“): vereinbarter Betrag, Art und Anlage, Stand (eingegangen,
// Zinsen, einbehalten, zurückgezahlt, Guthaben, offen), die drei Raten nach § 551 Abs. 2 BGB, Hinweise (nicht
// vollständig, Höchstbetrag, § 569 Abs. 2a, nach dem Auszug § 548) und die Bewegungen. Server-Komponente; der geführte
// Weg „Kaution abrechnen“ ist eine Client-Komponente (./abrechnung-dialog.tsx).

import Link from "next/link";
import {
  aendereKautionsbewegungAktion,
  legeKautionsbewegungAnAktion,
  loescheKautionsbewegungAktion,
  setzeKautionsangabenAktion,
} from "@/app/(app)/mietverhaeltnisse/kaution-aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen, type AbzeichenTon } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { Klapptext } from "@/components/ui/klapptext";
import { Meldung } from "@/components/ui/meldung";
import { cn } from "@/lib/cn";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { centZuEingabe, euroText } from "@/lib/geld";
import { ANLAGE_TEXT, BEWEGUNG_TEXT, GRUND_TEXT, istGeldkaution, STATUS_TEXT, type KautionStatus } from "@/lib/kaution/regeln";
import type { KautionAnsicht } from "@/server/dienste/kaution";
import type { vorschlaegeKautionsabrechnung } from "@/server/dienste/kaution-abrechnung";
import { KautionsabrechnungDialog } from "./abrechnung-dialog";
import { ANGABEN_FELDER, BEWEGUNG_AENDERN_FELDER, BEWEGUNG_FELDER } from "./felder";

const STATUS_TON: Record<KautionStatus, AbzeichenTon> = { offen: "neutral", abgerechnet: "warnung", zurueckgezahlt: "erfolg" };

export function KautionBereich({
  k,
  vorschlaege,
  mieter,
  heute,
  schreiben,
  loeschen,
  mensch,
  anschriftHinweis = null,
}: {
  k: KautionAnsicht;
  /** Paket „schreiben“: Hinweis zur Anschrift nach Auszug */
  anschriftHinweis?: string | null;
  /** nur bei Mietverhältnissen mit Ende und Schreibrecht in der Web-Sitzung */
  vorschlaege: Awaited<ReturnType<typeof vorschlaegeKautionsabrechnung>> | null;
  mieter: string;
  heute: Date;
  schreiben: boolean;
  loeschen: boolean;
  mensch: boolean;
}) {
  const s = k.stand;
  const geld = istGeldkaution(k.angaben?.anlage);
  const gefuehrt = k.angaben !== null || k.bewegungen.length > 0;
  const beendet = k.ende !== null && k.ende.getTime() <= heute.getTime();
  const versteckt = { mietverhaeltnisId: k.mietverhaeltnisId, baseVersion: String(k.angaben?.version ?? 0) };
  const kandidat = k.kandidat;

  const hinweise: React.ReactNode[] = [];
  if (k.rueckstand) {
    hinweise.push(
      <span key="offen">
        Kaution nicht vollständig eingegangen: {euroText(k.rueckstand.offenCent)} offen seit {formatiereDatum(k.rueckstand.seit)} (Raten nach § 551 Abs. 2 BGB, nach
        der Schonfrist von {k.schonfristTage} Tagen).
      </span>,
    );
  }
  if (k.schwelle569) {
    hinweise.push(
      <span key="569">
        Der rückständige Teil erreicht die zweifache Kaltmiete (§ 569 Abs. 2a BGB). Ob daraus Rechte folgen, bitte rechtlich prüfen lassen.
      </span>,
    );
  }
  if (k.hoechstbetrag.ueberschritten) {
    hinweise.push(
      <span key="hoechst">
        Der vereinbarte Betrag übersteigt das Dreifache der Kaltmiete der ersten Mietstufe ({euroText(k.hoechstbetrag.grenzeCent)}, § 551 Abs. 1 BGB). Bitte prüfen.
      </span>,
    );
  }
  if (beendet && k.status === "offen" && (s.guthabenCent > 0 || (k.vereinbartCent ?? 0) > 0) && k.verjaehrungBis) {
    hinweise.push(
      <span key="548">
        Das Mietverhältnis ist beendet; die Kaution ist noch nicht abgerechnet. Ersatzansprüche wegen Veränderungen oder Verschlechterungen der Mietsache verjähren
        sechs Monate nach der Rückgabe (§ 548 BGB) – {k.verjaehrungAbRueckgabe ? "Rückgabe laut Auszugsprotokoll" : "gerechnet ab Mietende, Rückgabe bitte prüfen"}:{" "}
        {formatiereDatum(k.verjaehrungBis)}.
      </span>,
    );
  }

  return (
    <section aria-labelledby="kaution-titel" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="kaution-titel" className="flex items-center gap-2 text-base font-semibold tracking-tight">
          Kaution
          {gefuehrt && <Abzeichen ton={STATUS_TON[k.status]}>{STATUS_TEXT[k.status]}</Abzeichen>}
        </h2>
        {schreiben && !kandidat && (
          <div className="flex flex-wrap items-center gap-2">
            <FormularDialog
              adresse="kautionsbewegung-neu"
              knopf="Bewegung erfassen"
              icon="plus"
              titel="Kautionsbewegung erfassen"
              beschreibung="Einzahlung des Mieters, Zinsgutschrift, Einbehalt oder Rückzahlung. Die Kaution ist kein Mietertrag und keine Buchung; sie zählt weder im Mietkonto noch im Steuer-Report."
              aktion={legeKautionsbewegungAnAktion}
              felder={BEWEGUNG_FELDER}
              werte={{ art: "EINZAHLUNG", datum: datumZuEingabe(heute) }}
              versteckt={{ mietverhaeltnisId: k.mietverhaeltnisId }}
              absenden="Erfassen"
            />
            <FormularDialog
              knopf="Angaben"
              icon="stift"
              titel="Angaben zur Kaution"
              beschreibung="Den vereinbarten Betrag ändern Sie am Mietverhältnis (Bearbeiten)."
              aktion={setzeKautionsangabenAktion}
              felder={ANGABEN_FELDER}
              werte={{ anlage: k.angaben?.anlage ?? "KAUTIONSKONTO", bank: k.angaben?.bank ?? "", konto: k.angaben?.konto ?? "", notiz: k.angaben?.notiz ?? "" }}
              versteckt={versteckt}
            />
          </div>
        )}
      </div>

      <Karte>
        <KarteInhalt className="flex flex-col gap-3 text-sm">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-gedaempft">Vereinbart</dt>
              <dd className="tabular-nums">{k.vereinbartCent !== null ? euroText(k.vereinbartCent) : "–"}</dd>
            </div>
            <div>
              <dt className="text-xs text-gedaempft">Eingegangen</dt>
              <dd className="tabular-nums" data-kaution="eingegangen">
                {euroText(s.eingezahltCent)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-gedaempft">Guthaben</dt>
              <dd className="font-semibold tabular-nums" data-kaution="guthaben">
                {euroText(s.guthabenCent)}
              </dd>
            </div>
            {s.zinsenCent > 0 && (
              <div>
                <dt className="text-xs text-gedaempft">Zinsen</dt>
                <dd className="tabular-nums">{euroText(s.zinsenCent)}</dd>
              </div>
            )}
            {s.einbehaltenCent > 0 && (
              <div>
                <dt className="text-xs text-gedaempft">Einbehalten</dt>
                <dd className="tabular-nums">{euroText(s.einbehaltenCent)}</dd>
              </div>
            )}
            {s.zurueckgezahltCent > 0 && (
              <div>
                <dt className="text-xs text-gedaempft">Zurückgezahlt</dt>
                <dd className="tabular-nums">{euroText(s.zurueckgezahltCent)}</dd>
              </div>
            )}
          </dl>
          <p className="text-xs text-gedaempft">
            {k.angaben ? ANLAGE_TEXT[k.angaben.anlage] : "Art noch nicht angegeben"}
            {k.angaben?.bank && ` · ${k.angaben.bank}`}
            {k.angaben?.konto && ` · ${k.angaben.konto}`}
            {k.angaben?.abgerechnetAm && ` · abgerechnet am ${formatiereDatum(k.angaben.abgerechnetAm)}`}
            {k.angaben?.abrechnungDokumentId && (
              <>
                {" · "}
                <Link href={`/dokumente/${k.angaben.abrechnungDokumentId}`} className="text-akzent underline-offset-4 hover:underline">
                  Schreiben
                </Link>
              </>
            )}
          </p>
          {geld && k.raten.length > 0 && !k.angaben?.abgerechnetAm && (
            <div className="border-t border-rand pt-3">
              <p className="text-xs font-medium text-gedaempft">Raten nach § 551 Abs. 2 BGB (höchstens drei, wenn der Mieter in Raten zahlt)</p>
              <ul className="mt-1 grid gap-1 sm:grid-cols-3">
                {k.raten.map((r) => (
                  <li key={r.nummer} className="tabular-nums">
                    {r.nummer}. Rate {euroText(r.betragCent)} · fällig {formatiereDatum(r.faelligAm)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {schreiben && mensch && vorschlaege && k.status !== "zurueckgezahlt" && (
            <div className="flex flex-wrap items-center gap-2 border-t border-rand pt-3">
              <KautionsabrechnungDialog
                mietverhaeltnisId={k.mietverhaeltnisId}
                mieter={mieter}
                heute={datumZuEingabe(heute)}
                guthabenCent={s.guthabenCent}
                abgerechnet={k.angaben?.abgerechnetAm ? formatiereDatum(k.angaben.abgerechnetAm) : null}
                vorschlaege={{
                  mieteCent: vorschlaege.mieteCent,
                  mieteMonate: vorschlaege.mieteMonate,
                  nachzahlungen: vorschlaege.nachzahlungen,
                  maengel: vorschlaege.maengel,
                  auszugAbgeschlossen: vorschlaege.auszugAbgeschlossen,
                  ende: vorschlaege.ende ? datumZuEingabe(vorschlaege.ende) : null,
                  rueckgabe: vorschlaege.rueckgabe ? datumZuEingabe(vorschlaege.rueckgabe) : null,
                  zinsenFehlen: k.angaben?.anlage === "KAUTIONSKONTO" && !k.bewegungen.some((b) => b.art === "ZINSEN"),
                  anschriftHinweis,
                }}
              />
              {k.status === "abgerechnet" && s.guthabenCent > 0 && (
                <FormularDialog
                  knopf="Rückzahlung erfassen"
                  icon="plus"
                  titel="Rückzahlung der Kaution erfassen"
                  beschreibung={`Guthaben ${euroText(s.guthabenCent)}`}
                  aktion={legeKautionsbewegungAnAktion}
                  felder={BEWEGUNG_AENDERN_FELDER}
                  werte={{ datum: datumZuEingabe(heute), betrag: centZuEingabe(s.guthabenCent), text: "Auszahlung laut Kautionsabrechnung" }}
                  versteckt={{ mietverhaeltnisId: k.mietverhaeltnisId, art: "RUECKZAHLUNG" }}
                  absenden="Erfassen"
                />
              )}
            </div>
          )}
        </KarteInhalt>
      </Karte>

      {hinweise.map((h, i) => (
        <Meldung key={i} ton="hinweis" className="mt-3">
          {h}
        </Meldung>
      ))}

      {k.bewegungen.length > 0 ? (
        <ul className="mt-3 divide-y divide-rand rounded-xl border border-rand bg-flaeche text-sm" aria-label="Kautionsbewegungen">
          {[...k.bewegungen].reverse().map((b) => {
            const mindert = b.art === "EINBEHALT" || b.art === "RUECKZAHLUNG";
            return (
              <li key={b.id} className="flex items-start justify-between gap-3 px-4 py-2.5" data-bewegung={b.art}>
                {/* Paket „konto“: langer Text als Klapptext unter der Zeile, Betrag und Knöpfe bleiben rechts oben */}
                <div className="min-w-0 flex-1 pt-1.5">
                  <p>
                    <span className="text-gedaempft tabular-nums">{formatiereDatum(b.datum)}</span> · {BEWEGUNG_TEXT[b.art]}
                    {b.grund && ` – ${GRUND_TEXT[b.grund]}`}
                    {b.buchungId && <span className="text-gedaempft"> · gebucht</span>}
                  </p>
                  {b.text && <Klapptext text={b.text} className="text-xs text-gedaempft" />}
                </div>
                <span className="flex shrink-0 items-center gap-1">
                  <span className={cn("tabular-nums", mindert && "text-gedaempft")}>{euroText(mindert ? -b.betragCent : b.betragCent)}</span>
                  {schreiben && (
                    <FormularDialog
                      knopf="Bewegung ändern"
                      nurIcon
                      icon="stift"
                      knopfVariante="geist"
                      titel="Kautionsbewegung ändern"
                      beschreibung={`${BEWEGUNG_TEXT[b.art]}${b.buchungId ? " (Betrag steht in einer Buchung und bleibt)" : ""}`}
                      aktion={aendereKautionsbewegungAktion}
                      felder={BEWEGUNG_AENDERN_FELDER}
                      werte={{ datum: datumZuEingabe(b.datum), betrag: centZuEingabe(b.betragCent), text: b.text ?? "" }}
                      versteckt={{ id: b.id, baseVersion: String(b.version) }}
                    />
                  )}
                  {loeschen && (
                    <LoeschenDialog
                      aktion={loescheKautionsbewegungAktion}
                      id={b.id}
                      was="Kautionsbewegung"
                      nurIcon
                      knopf="Bewegung löschen"
                      text={b.buchungId ? "Die dazu angelegte Buchung bleibt stehen; löschen Sie sie bei Bedarf unter Buchungen." : undefined}
                    />
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-gedaempft">
          {kandidat ? "Kaufkandidaten haben keine Kaution." : "Noch keine Bewegung erfasst. Erfassen Sie die Einzahlungen des Mieters, sobald sie eingehen."}
        </p>
      )}
    </section>
  );
}
