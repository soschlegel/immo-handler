// Schritte „Vorauszahlungen“ und „Ergebnis und Schreiben“ des geführten Wegs (Paket „nebenkosten“).

import { setzeStatusAktion } from "@/app/(app)/abrechnungen/aktionen";
import { erzeugeNebenkostenPdfAktion, setzeVorauszahlungenAktion, uebernimmNeueVorauszahlungAktion } from "@/app/(app)/abrechnungen/nebenkosten-aktionen";
import { GesperrtKnopf } from "@/components/formular/gesperrt-knopf";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { Gruppe, Wert } from "@/components/kaufrechner/ergebnis-bausteine";
import { SchreibenSendenKnopf, VersandVermerke } from "@/components/mail/mail-am-dokument";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { Karte } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { unterschriftTeile } from "@/components/unterschrift/felder";
import { istFesteAbrechnung } from "@/lib/abrechnung-sperre";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { centZuEingabe, euroText } from "@/lib/geld";
import { VORAUSZAHLUNG_GRUNDLAGE_TEXT, VORAUSZAHLUNG_GRUNDLAGEN, type VorauszahlungGrundlage } from "@/lib/nebenkosten/ergebnis";
import type { UnterschriftWahl } from "@/lib/unterschrift/arten";
import type { MailStand } from "@/server/dienste/mail-listen";
import type { NebenkostenStand } from "@/server/dienste/nebenkosten";
import { SchrittKnoepfe } from "./schritte-kosten";

type Props = { s: NebenkostenStand; schreiben: boolean; /** Grund und Weg an einer versendeten Abrechnung (Paket „sperre2“) */ gesperrt?: string; dokumente: { id: string; titel: string }[]; /** Paket „mailversand“ */ mail: MailStand; /** Paket „unterschrift“ */ unterschrift: UnterschriftWahl | null };
const versteckt = (s: NebenkostenStand) => ({ id: s.abrechnung.id, baseVersion: String(s.abrechnung.version) });
const istFest = (s: NebenkostenStand) => istFesteAbrechnung({ art: "NEBENKOSTEN", status: s.abrechnung.status });

export function SchrittVorauszahlungen({ s, schreiben, gesperrt }: Omit<Props, "dokumente" | "mail" | "unterschrift">) {
  const v = s.vorauszahlung;
  const a = s.abrechnung;
  return (
    <>
      {gesperrt && (
        <SchrittKnoepfe>
          <GesperrtKnopf knopf="Vorauszahlungen wählen" titel="Vorauszahlungen lassen sich nicht ändern" meldung={gesperrt} />
        </SchrittKnoepfe>
      )}
      {schreiben && !istFest(s) && (
        <SchrittKnoepfe>
          <FormularDialog
            knopf="Vorauszahlungen wählen"
            titel="Wogegen abrechnen?"
            beschreibung="Gezahlt nur, wenn das Mietkonto die Zahlungen vollständig enthält; sonst das Soll. Ein eigener Betrag überschreibt beides."
            aktion={setzeVorauszahlungenAktion}
            felder={[
              { name: "grundlage", beschriftung: "Grundlage", typ: "auswahl", optionen: VORAUSZAHLUNG_GRUNDLAGEN.map((g) => ({ wert: g, text: VORAUSZAHLUNG_GRUNDLAGE_TEXT[g] })), pflicht: true },
              { name: "betrag", beschriftung: "Eigener Betrag", typ: "euro", nurWenn: { feld: "grundlage", werte: ["EIGEN"] } },
              { name: "personen", beschriftung: "Personen (für den Schlüssel „Personen“)", typ: "zahl", hinweis: "leer = wie am Mietverhältnis" },
            ]}
            werte={{
              grundlage: a.vorauszahlungGrundlage ?? v?.grundlage ?? "SOLL",
              betrag: centZuEingabe(a.vorauszahlungenCent),
              personen: a.personen ? String(a.personen) : "",
            }}
            versteckt={versteckt(s)}
          />
        </SchrittKnoepfe>
      )}
      <div className="hinweisbreite">
        <Gruppe
          titel="Vorauszahlungen"
          annahme={`Soll taggenau aus den Mietstufen; gezahlt = Buchungen „Nebenkosten-Vorauszahlung“ am Mietverhältnis in der Mietzeit. ${v?.begruendung ?? ""}`}
        >
          <Wert name="Soll laut Mietvereinbarung" wert={v ? euroText(v.sollCent) : "–"} />
          <Wert name="Tatsächlich gezahlt" wert={v ? euroText(v.gezahltCent) : "–"} erklaerung={v ? `${v.vorauszahlungsBuchungen} ${v.vorauszahlungsBuchungen === 1 ? "Buchung" : "Buchungen"} „Nebenkosten-Vorauszahlung“ in der Mietzeit` : undefined} />
          <Wert name="Vorgabe" wert={v ? VORAUSZAHLUNG_GRUNDLAGE_TEXT[v.grundlage] : "–"} />
          <Wert
            name="Abgerechnet wird gegen"
            wert={a.vorauszahlungenCent === null ? "–" : euroText(a.vorauszahlungenCent)}
            stark
            erklaerung={a.vorauszahlungGrundlage ? VORAUSZAHLUNG_GRUNDLAGE_TEXT[a.vorauszahlungGrundlage as VorauszahlungGrundlage] : "wie eingetragen"}
          />
          <Wert name="Personen" wert={s.personen ?? "nicht angegeben"} />
        </Gruppe>
      </div>
    </>
  );
}

/** Hinweise vor dem Erzeugen (Pakete „schreiben“, „schreiben2“): Anrede, Anschrift nach Auszug, Bankverbindung, Stand des Mustertexts. */
function SchreibenHinweise({ s }: { s: NebenkostenStand }) {
  const e = s.empfaenger;
  const ohneBank = !s.bankHinterlegt && (s.abrechnung.ergebnisCent ?? 0) > 0;
  return (
    <div className="flex flex-col gap-2">
      {e.hinweis && <Meldung ton="hinweis">{e.hinweis}</Meldung>}
      {e.quelle === "nach_auszug" && (
        <p className="text-sm text-gedaempft">
          Das Mietverhältnis ist beendet; das Schreiben geht an die Anschrift nach Auszug: {e.anschrift.strasse}, {[e.anschrift.plz, e.anschrift.ort].filter(Boolean).join(" ")}.
        </p>
      )}
      <p className="text-sm text-gedaempft">
        Anrede: „{s.mietverhaeltnis?.anredeZeile}“ (am Mietverhältnis unter „Bearbeiten“) · Mustertext {s.vorlage.version}, Stand {s.vorlage.stand}
      </p>
      {ohneBank && <Meldung ton="hinweis">Für den Vermieter ist keine Bankverbindung hinterlegt; das Schreiben bittet um Zahlung „auf das Ihnen bekannte Konto“.</Meldung>}
    </div>
  );
}

export function SchrittErgebnis({ s, schreiben, dokumente, mail, unterschrift }: Props) {
  const u = unterschriftTeile(unterschrift, "NEBENKOSTENABRECHNUNG");
  const a = s.abrechnung;
  const co2 = a.co2AnteilVermieterCent ?? 0;
  const e = a.ergebnisCent;
  const nv = s.neueVorauszahlung;
  const stufe = s.neueVorauszahlungStufe;
  const naechsterMonat = (() => {
    const h = heute();
    return new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() + 2, 1));
  })();
  return (
    <>
      {schreiben && (
        <SchrittKnoepfe>
          {nv && !stufe && s.mietverhaeltnis && !s.vorschlagEntfaellt && (
            <FormularDialog
              knopf="Als neue Vorauszahlung übernehmen"
              titel="Neue Vorauszahlung als Mietstufe"
              beschreibung="Legt am Mietverhältnis eine Stufe „Betriebskosten“ an; die Kaltmiete bleibt. Nichts geschieht von selbst – der Mieter erfährt es mit dem Schreiben."
              aktion={uebernimmNeueVorauszahlungAktion}
              felder={[
                { name: "gueltigAb", beschriftung: "Gilt ab", typ: "datum", pflicht: true },
                { name: "betrag", beschriftung: "Monatliche Vorauszahlung", typ: "euro", hinweis: "leer = Vorschlag" },
              ]}
              werte={{ gueltigAb: datumZuEingabe(naechsterMonat), betrag: centZuEingabe(nv.monatCent) }}
              versteckt={versteckt(s)}
              absenden="Übernehmen"
            />
          )}
          <FormularDialog
            adresse="schreiben-neu"
            knopf="Schreiben erzeugen (PDF)"
            knopfVariante="primaer"
            titel="Schreiben an den Mieter erzeugen"
            beschreibung="Anschreiben und Aufstellung als PDF, abgelegt an dieser Abrechnung (nicht für Mieter freigegeben). Das Zahlungsziel gilt nach dem Versand auch im Mietkonto. Der Text ist ein Muster ohne Rechtsberatung."
            vorspann={<SchreibenHinweise s={s} />}
            aktion={erzeugeNebenkostenPdfAktion}
            felder={[
              { name: "datum", beschriftung: "Datum des Schreibens", typ: "datum" },
              {
                name: "faelligAm",
                beschriftung: "Zahlbar bzw. Erstattung bis",
                typ: "datum",
                hinweis: a.faelligImKonto ? "Schon versendet: Es gilt die Fälligkeit im Mietkonto (ändern an der Abrechnung)." : "leer = 30 Tage nach dem Datum",
              },
              ...(s.anlagen.length > 0
                ? ([
                    {
                      name: "anlageId",
                      beschriftung: "Dokument als Anlage anhängen",
                      typ: "dokument",
                      auswahlTitel: "Anlage wählen",
                      auswahl: { dokumente: s.anlagen, verwendung: "nebenkostenanlage", kontext: { jahr: a.jahr } },
                      leer: "Keine Anlage",
                      hinweis: "z. B. die Einzelabrechnung des Messdienstes",
                      breit: true,
                    },
                    {
                      name: "anlageSeiten",
                      beschriftung: "Seiten der Anlage",
                      platzhalter: "z. B. 1–8",
                      hinweis: "leer = alle Seiten",
                      nurWenn: { feld: "anlageId", werte: s.anlagen.map((x) => x.id) },
                    },
                  ] satisfies FeldDefinition[])
                : []),
              { name: "messdienstFlaeche", beschriftung: "Fläche laut Messdienst (m²)", typ: "zahl", hinweis: "nur, wenn sie von der Wohnfläche abweicht" },
              ...(a.co2KostenCent !== null
                ? ([{ name: "co2Stufe", beschriftung: "CO2-Stufe (1–10)", typ: "zahl", hinweis: "laut Abrechnung des Messdienstes; bitte prüfen, leer = nicht nennen" }] satisfies FeldDefinition[])
                : []),
              ...(s.vorschlagEntfaellt
                ? []
                : ([
                    { name: "neueVorauszahlung", beschriftung: "Absatz zur neuen Vorauszahlung aufnehmen", typ: "schalter" },
                    { name: "neueVorauszahlungAb", beschriftung: "Neue Vorauszahlung ab", typ: "datum", nurWenn: { feld: "neueVorauszahlung", werte: ["ja"] } },
                    { name: "neueVorauszahlungBetrag", beschriftung: "Neue Vorauszahlung monatlich", typ: "euro", nurWenn: { feld: "neueVorauszahlung", werte: ["ja"] } },
                  ] satisfies FeldDefinition[])),
              ...u.felder,
            ]}
            werte={{
              datum: datumZuEingabe(heute()),
              faelligAm: a.faelligImKonto ? datumZuEingabe(a.faelligImKonto) : "",
              co2Stufe: a.co2Stufe ? String(a.co2Stufe) : "",
              neueVorauszahlung: stufe ? "ja" : "nein",
              neueVorauszahlungAb: stufe ? datumZuEingabe(stufe.gueltigAb) : datumZuEingabe(naechsterMonat),
              neueVorauszahlungBetrag: centZuEingabe(stufe?.nebenkostenVorauszahlungCent ?? nv?.monatCent ?? null),
              ...u.werte,
            }}
            versteckt={{ ...versteckt(s), ...u.versteckt }}
            absenden="PDF erzeugen"
          />
          {!istFest(s) && (
            <FormularDialog
              knopf="Als versendet markieren"
              titel="Abrechnung versendet?"
              beschreibung={`Ab dem Versand steht das Ergebnis im Mietkonto (Nachzahlung als Forderung, Guthaben als Gutschrift) und die Abrechnung bleibt unverändert. ${a.ergebnisFaelligAm ? `Fällig laut Schreiben am ${formatiereDatum(a.ergebnisFaelligAm)}${a.ergebnisFaelligAm.getTime() < heute().getTime() ? " (schon vergangen – bitte prüfen, ob das Schreiben ein neues Zahlungsziel braucht)" : ""}.` : "Ohne erzeugtes Schreiben fällig 30 Tage nach dem Versand."}`}
              aktion={setzeStatusAktion}
              felder={[]}
              versteckt={{ ...versteckt(s), status: "VERSENDET" }}
              absenden="Versendet"
            />
          )}
        </SchrittKnoepfe>
      )}
      <div className="spalten-karte tabellenbreite-weit">
        <Gruppe
          titel="Ergebnis"
          annahme={`Kosten des Mieters ${euroText(a.umlagefaehigCent ?? 0)}${co2 ? ` − CO2-Anteil Vermieter ${euroText(co2)}` : ""} − Vorauszahlungen ${euroText(a.vorauszahlungenCent ?? 0)} = ${e === null ? "–" : euroText(e)} (positiv = Nachzahlung).`}
        >
          <Wert name="Kosten des Mieters" wert={euroText(a.umlagefaehigCent ?? 0)} />
          {co2 > 0 && <Wert name="abzüglich CO2-Anteil des Vermieters" wert={`− ${euroText(co2)}`} />}
          <Wert name="abzüglich Vorauszahlungen" wert={`− ${euroText(a.vorauszahlungenCent ?? 0)}`} />
          <Wert name={e !== null && e < 0 ? "Guthaben" : "Nachzahlung"} wert={e === null ? "–" : euroText(Math.abs(e))} stark ton={e !== null && e < 0 ? "gut" : undefined} />
        </Gruppe>
        <Gruppe
          titel="Neue Vorauszahlung (Vorschlag)"
          annahme={nv ? `${nv.soGerechnet} Nur ein Vorschlag (§ 560 Abs. 4 BGB: Anpassung auf eine angemessene Höhe).` : undefined}
        >
          <Wert name="Vorschlag monatlich" wert={nv ? euroText(nv.monatCent) : "kein Vorschlag"} stark erklaerung={s.vorschlagEntfaellt ?? undefined} />
          {stufe && <Wert name="Übernommen" wert={`ab ${formatiereDatum(stufe.gueltigAb)}: ${euroText(stufe.nebenkostenVorauszahlungCent ?? 0)}`} />}
        </Gruppe>
        <Karte className="flex flex-col gap-2 p-4">
          <h3 className="text-sm font-semibold">Erzeugte Schreiben</h3>
          {dokumente.length === 0 ? (
            <p className="text-sm text-gedaempft">Noch keins.</p>
          ) : (
            <ul className="flex flex-col gap-3 text-sm">
              {dokumente.map((d) => (
                <li key={d.id} className="flex flex-col items-start gap-1.5">
                  <DateiVerweis href={`/api/dokumente/${d.id}/datei`}>{d.titel}</DateiVerweis>
                  <VersandVermerke dokumentId={d.id} stand={mail} />
                  <SchreibenSendenKnopf dokumentId={d.id} stand={mail} />
                </li>
              ))}
            </ul>
          )}
          <Meldung ton="hinweis">
            Der Text des Schreibens ist ein Muster der App ohne Rechtsberatung. Freigeben für den Mieter können Sie das PDF in der Abrechnung (
            <Verweis href={`/abrechnungen/${a.id}`}>Dokumente</Verweis>
            ).
          </Meldung>
        </Karte>
      </div>
    </>
  );
}
