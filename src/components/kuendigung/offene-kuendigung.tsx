// Eine offene (erfasste oder bestätigte) Kündigung in der Karte „Kündigung und Auszug“ (Paket „kuendigung“, ausgelagert mit
// „nacharbeit5“): Angaben mit eigenem Mietende, Rechenweg, Hinweise und die Schritte dazu. Haben beide Seiten gekündigt, steht
// je Seite ein Block; das Abzeichen sagt, welche Kündigung das Mietende bestimmt. Server-Komponente.

import { FileText } from "lucide-react";
import {
  aendereKuendigungAktion,
  bestaetigeKuendigungAktion,
  erzeugeKuendigungsbestaetigungAktion,
  loescheKuendigungAktion,
  nimmKuendigungZurueckAktion,
} from "@/app/(app)/mietverhaeltnisse/kuendigung-aktionen";
import { BeendenDialog } from "@/components/formular/beenden-dialog";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { SchreibenSendenKnopf, VersandVermerke } from "@/components/mail/mail-am-dokument";
import type { MietzeitFrageDaten } from "@/components/formular/mietzeit-frage";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Datenliste } from "@/components/ui/datenliste";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { unterschriftTeile } from "@/components/unterschrift/felder";
import { FREIWILLIG } from "@/lib/kuendigung/aufgaben";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { formularName } from "@/lib/formular/adresse";
import { ART_TEXT, endeBeimBestaetigen, endeNachRuecknahme, FORM_TEXT, STATUS_TEXT, vermieterEndeGilt, VON_GENITIV, VON_TEXT, type KuendigungStatus } from "@/lib/kuendigung/regeln";
import { BESTAETIGUNG_VORLAGE } from "@/lib/kuendigung/schreiben";
import type { UnterschriftWahl } from "@/lib/unterschrift/arten";
import type { holeAuszugAufgaben } from "@/server/dienste/auszug-aufgaben";
import type { KuendigungAnsicht } from "@/server/dienste/kuendigungen";
import type { MailStand } from "@/server/dienste/mail-listen";
import { AuszugAufgabenDialog } from "./auszug-aufgaben-dialog";
import { BESTAETIGUNG_FELDER, dokumentFelder, kuendigungFelder, type WaehlbaresSchreiben } from "./felder";
import type { VorgangsPostDaten } from "@/server/dienste/vorgaenge";
import { postBleibtText, postZahl } from "@/components/vorgang/felder";
import { VorgangsPost } from "@/components/vorgang/vorgangs-post";
import { KuendigungDialog, type FristDaten } from "./kuendigung-dialog";
import type { ReactNode } from "react";

const TON: Record<KuendigungStatus, "warnung" | "erfolg" | "neutral"> = { ERFASST: "warnung", BESTAETIGT: "erfolg", ZURUECKGENOMMEN: "neutral" };

export interface KuendigungMv {
  id: string;
  version: number;
  beginn: Date;
  ende: Date | null;
  einheitArt: string;
  anzahlMieter: number;
  kuendigungsfristMieterMonate: number | null;
  kuendigungsausschlussBis: Date | null;
}

export interface KuendigungProps {
  mail: MailStand;
  mv: KuendigungMv;
  kuendigungen: KuendigungAnsicht[];
  auszug: Awaited<ReturnType<typeof holeAuszugAufgaben>>;
  waehlbar: WaehlbaresSchreiben[];
  mietzeit: MietzeitFrageDaten;
  heute: Date;
  schreiben: boolean;
  /** Web-Sitzung: bestätigen, zurücknehmen, Schreiben, löschen */
  mensch: boolean;
  anschriftHinweis: string | null;
  /** offene Mieterhöhungsverlangen und Indexerklärungen bei gesetztem Mietende (`offeneErhoehungHinweise`) */
  erhoehungHinweise: string[];
  /** Paket „unterschrift“ */
  unterschrift: UnterschriftWahl | null;
  /** Paket „vorgang“: E-Mails und Dokumente je Kündigung */
  post: Record<string, VorgangsPostDaten>;
  /** Abschnitt „Aufhebungsvertrag“ */
  aufhebung: ReactNode;
}

export const kopfText = (k: KuendigungAnsicht) => `${VON_TEXT[k.von]}, ${ART_TEXT[k.art]}`;

/** Alle Angaben als Formularwerte. */
function werteAus(k: KuendigungAnsicht): Record<string, string> {
  return {
    von: k.von,
    art: k.art,
    form: k.form,
    zugangAm: datumZuEingabe(k.zugangAm),
    datumSchreiben: datumZuEingabe(k.datumSchreiben),
    gekuendigtZum: datumZuEingabe(k.gekuendigtZum),
    ueberlassenAm: datumZuEingabe(k.ueberlassenAm),
    festgelegtesEnde: datumZuEingabe(k.festgelegtesEnde),
    grund: k.grund ?? "",
    notiz: k.notiz ?? "",
    quelle: k.dokumentId ? "behalten" : "kein",
  };
}

function DokumentLink({ d, text }: { d: { id: string; titel: string }; text?: string }) {
  return (
    <Verweis symbol={FileText} href={`/dokumente/${d.id}`}>{text ?? d.titel}</Verweis>
  );
}

function Rechenweg({ k }: { k: KuendigungAnsicht }) {
  if (k.rechenweg.length === 0) return null;
  return (
    <details className="text-sm" suppressHydrationWarning>
      <summary className="cursor-pointer text-gedaempft">So gerechnet{k.vorschrift ? ` (${k.vorschrift})` : ""}</summary>
      <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5">
        {k.rechenweg.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ol>
    </details>
  );
}

function Angaben({ k, zwei, mail }: { k: KuendigungAnsicht; zwei: boolean; mail: MailStand }) {
  const abweichend = k.festgelegtesEnde && k.berechnetesEnde && k.festgelegtesEnde.getTime() !== k.berechnetesEnde.getTime();
  return (
    <Datenliste
      eintraege={[
        { titel: zwei ? "Ende laut dieser Kündigung" : k.status === "BESTAETIGT" ? "Mietende" : "Mietende (noch nicht gesetzt)", wert: k.mietende ? formatiereDatum(k.mietende) : "bitte festlegen" },
        { titel: "Zugang am", wert: formatiereDatum(k.zugangAm) },
        ...(k.datumSchreiben ? [{ titel: "Schreiben vom", wert: formatiereDatum(k.datumSchreiben) }] : []),
        ...(k.gekuendigtZum ? [{ titel: "Gekündigt zum", wert: formatiereDatum(k.gekuendigtZum) }] : []),
        ...(abweichend ? [{ titel: "Berechnetes Ende", wert: formatiereDatum(k.berechnetesEnde) }, { titel: "Begründung der Abweichung", wert: k.abweichungBegruendung, breit: true }] : []),
        { titel: "Form", wert: FORM_TEXT[k.form], breit: true },
        ...(k.grund ? [{ titel: "Grund", wert: k.grund, breit: true }] : []),
        ...(k.dokument ? [{ titel: "Dokument", wert: <DokumentLink d={k.dokument} />, breit: true }] : []),
        ...(k.bestaetigungDokument ? [{ titel: "Schreiben an die Mieter", wert: <div className="flex flex-col items-start gap-1.5"><DokumentLink d={k.bestaetigungDokument} /><VersandVermerke dokumentId={k.bestaetigungDokument.id} stand={mail} /></div>, breit: true }] : []),
        { titel: "Notiz", wert: k.notiz, aufklappbar: true },
      ]}
    />
  );
}

export function OffeneKuendigung({ k, p, frist, mitAufgaben }: { k: KuendigungAnsicht; p: KuendigungProps; frist: FristDaten; mitAufgaben: boolean }) {
  const unterschrift = unterschriftTeile(p.unterschrift, "KUENDIGUNGSBESTAETIGUNG");
  const { mv, schreiben, mensch, mietzeit } = p;
  const versteckt = { id: k.id, baseVersion: String(k.version) };
  const erfasst = k.status === "ERFASST";
  const zwei = k.andere !== null;
  const danach = endeNachRuecknahme(k, mv.ende, k.andere);
  const bestaetigen = k.mietende ? endeBeimBestaetigen(k.mietende, mv.ende, k.andere) : null;
  const frueher = vermieterEndeGilt(k, mv.ende, k.andere);
  const { quelle, notiz, ...fest } = werteAus(k);
  // Die Aufgaben gehören zum Mietende; bei zwei Kündigungen stehen sie nur einmal da.
  const offen = p.auszug?.schritte.some((s) => !s.vorhanden && !FREIWILLIG.includes(s.schritt)) ?? false;
  // Der Hinweis drängt nur, bis die ersten Aufgaben angelegt sind; danach bleibt der Knopf für den Rest.
  const nochKeine = p.auszug?.schritte.every((s) => !s.vorhanden) ?? false;
  return (
    <section className="flex flex-col gap-4" aria-label={`Kündigung ${VON_GENITIV[k.von]}`} data-kuendigung={k.status} data-von={k.von}>
      <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
        {kopfText(k)}
        <Abzeichen ton={TON[k.status]}>{STATUS_TEXT[k.status]}</Abzeichen>
        {zwei && k.bestimmtMietende && <Abzeichen ton="akzent">bestimmt das Mietende</Abzeichen>}
      </div>
      <Angaben k={k} zwei={zwei} mail={p.mail} />
      <Rechenweg k={k} />
      {k.hinweise.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-xs text-gedaempft" aria-label="Hinweise zur Kündigung">
          {k.hinweise.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      )}
      {k.bestaetigungHinweis && (
        <div data-testid="bestaetigung-hinweis">
          <Meldung ton="hinweis">
            {k.bestaetigungHinweis.text}
            {schreiben && mensch && (mv.ende ? " Über „Bestätigung neu erzeugen“ entsteht ein Schreiben mit dem geltenden Ende; das alte bleibt als Dokument." : " Ein neues Schreiben geht erst, wenn wieder ein Ende eingetragen ist.")}
          </Meldung>
        </div>
      )}
      {mitAufgaben && nochKeine && schreiben && (
        <Meldung ton="hinweis">Nächster Schritt: Die App schlägt Aufgaben zum Auszug vor – Übergabe, Zähler, Kaution, Nebenkosten und Neuvermietung.</Meldung>
      )}
      {schreiben && (
        <div className="flex flex-wrap gap-2">
          {erfasst && mensch && (
            <BeendenDialog
              mietzeit={mietzeit}
              knopf="Bestätigen"
              knopfVariante="primaer"
              titel="Kündigung bestätigen?"
              aktion={bestaetigeKuendigungAktion}
              felder={[]}
              versteckt={{ ...versteckt, ende: datumZuEingabe(bestaetigen?.ende) }}
              absenden="Bestätigen"
              vorspann={
                <p className="text-sm">
                  {k.mietende && bestaetigen
                    ? `${
                        bestaetigen.aendern
                          ? `Das Mietende wird auf den ${formatiereDatum(k.mietende)} gesetzt${mv.ende && mv.ende.getTime() !== k.mietende.getTime() ? ` (bisher ${formatiereDatum(mv.ende)})` : ""}.`
                          : `Es gilt das frühere Ende: Das Mietende bleibt der ${formatiereDatum(mv.ende)}; nach dieser Kündigung wäre es der ${formatiereDatum(k.mietende)}.`
                      } Bestätigt wird nur in der App; verschickt wird nichts.`
                    : "Für diese Kündigung fehlt noch das Mietende. Bitte zuerst unter „Bearbeiten“ festlegen."}
                </p>
              }
            />
          )}
          {mitAufgaben && offen && <AuszugAufgaben p={p} primaer={nochKeine} />}
          {!erfasst && mensch && k.von === "MIETER" && (
            <FormularDialog
              knopf={k.bestaetigungHinweis ? "Bestätigung neu erzeugen" : "Bestätigung schreiben"}
              titel="Bestätigung Ihrer Kündigung"
              beschreibung={`Schreiben an die Mieter: Eingang, Mietende, Übergabe, Kaution und Betriebskosten. Muster ohne Rechtsberatung (Mustertext ${BESTAETIGUNG_VORLAGE.version}, Stand ${BESTAETIGUNG_VORLAGE.stand}). Dabei wird nichts verschickt; das PDF liegt danach als Dokument am Mietverhältnis.`}
              vorspann={
                frueher || p.anschriftHinweis ? (
                  <div className="flex flex-col gap-3">
                    {frueher && (
                      <Meldung ton="hinweis">
                        Das Mietende am {formatiereDatum(mv.ende)} ergibt sich aus der Kündigung des Vermieters; nach der Kündigung des Mieters wäre es der {formatiereDatum(k.mietende)}. Das Schreiben nennt beide Tage und geht
                        vom früheren aus. Bitte vor dem Versand prüfen.
                      </Meldung>
                    )}
                    {p.anschriftHinweis && <Meldung ton="hinweis">{p.anschriftHinweis}</Meldung>}
                  </div>
                ) : undefined
              }
              aktion={erzeugeKuendigungsbestaetigungAktion}
              felder={[...BESTAETIGUNG_FELDER, ...unterschrift.felder]}
              werte={{ datum: datumZuEingabe(p.heute), ...unterschrift.werte }}
              versteckt={{ id: k.id, ...(frueher ? { geltendesEnde: datumZuEingabe(mv.ende) } : {}), ...unterschrift.versteckt }}
              absenden="PDF erzeugen"
            />
          )}
          {k.bestaetigungDokument && !k.bestaetigungHinweis && <SchreibenSendenKnopf dokumentId={k.bestaetigungDokument.id} stand={p.mail} text="Bestätigung per E-Mail senden" />}
          {erfasst ? (
            <KuendigungDialog
              adresse={formularName("kuendigung", k.id)}
              knopf="Bearbeiten"
              icon="stift"
              titel="Kündigung bearbeiten"
              aktion={aendereKuendigungAktion}
              felder={kuendigungFelder(p.mv.id, p.waehlbar, k.dokumentId !== null, zwei ? k.von : undefined)}
              werte={werteAus(k)}
              begruendung={k.abweichungBegruendung ?? ""}
              versteckt={versteckt}
              frist={frist}
            />
          ) : (
            <FormularDialog
              adresse={formularName("kuendigung", k.id)}
              mindestens="mittel"
              knopf="Notiz und Dokument"
              icon="stift"
              titel="Notiz und Dokument der Kündigung"
              beschreibung="Die übrigen Angaben stehen nach dem Bestätigen fest."
              aktion={aendereKuendigungAktion}
              felder={[...dokumentFelder(p.mv.id, p.waehlbar, k.dokumentId !== null), { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true }]}
              werte={{ quelle, notiz }}
              versteckt={{ ...versteckt, ...fest, abweichungBegruendung: k.abweichungBegruendung ?? "" }}
            />
          )}
          {mensch && (
            <BeendenDialog
              mietzeit={mietzeit}
              offenErlaubt
              knopf="Zurücknehmen"
              knopfVariante="geist"
              titel="Kündigung zurücknehmen?"
              aktion={nimmKuendigungZurueckAktion}
              felder={[]}
              versteckt={{ ...versteckt, ende: datumZuEingabe(danach.ende) }}
              absenden="Zurücknehmen"
              rueckmeldung="Zurückgenommen"
              vorspann={
                <div className="flex flex-col gap-2 text-sm">
                  <p>
                    {danach.hinweis ??
                      (danach.aendern
                        ? danach.ende
                          ? k.andere?.status === "BESTAETIGT" && k.andere.gesetztesEnde?.getTime() === danach.ende.getTime()
                            ? `Das Mietende wird auf den ${formatiereDatum(danach.ende)} gesetzt (Kündigung ${VON_GENITIV[k.andere.von]}).`
                            : `Das Mietende wird wieder auf den ${formatiereDatum(danach.ende)} gesetzt, wie es vor dieser Kündigung eingetragen war.`
                          : `Das Mietende am ${formatiereDatum(mv.ende)} entfällt; das Mietverhältnis läuft weiter.`
                        : "Das Mietende ändert sich nicht.")}
                  </p>
                  <p className="text-gedaempft">Die Kündigung bleibt im Verlauf. Schon angelegte Aufgaben und Schreiben bleiben bestehen; bitte prüfen, ob sie noch gebraucht werden.</p>
                </div>
              }
            />
          )}
          {erfasst && mensch && <LoeschenDialog aktion={loescheKuendigungAktion} id={k.id} was="Kündigung" nurIcon text={`Nur für Fehleingaben: Der Eintrag verschwindet ganz. Ein angehängtes Dokument bleibt am Mietverhältnis.${postBleibtText(postZahl(p.post[k.id]?.eintraege ?? []))}`} />}
        </div>
      )}
      {p.post[k.id] && <VorgangsPost eingebettet ohneEigene bezug={{ art: "kuendigung", id: k.id }} daten={p.post[k.id]} />}
    </section>
  );
}

export function AuszugAufgaben({ p, primaer }: { p: KuendigungProps; primaer?: boolean }) {
  if (!p.auszug) return null;
  return (
    <AuszugAufgabenDialog
      mietverhaeltnisId={p.mv.id}
      ende={formatiereDatum(p.auszug.ende)}
      primaer={primaer}
      vorschlaege={p.auszug.schritte.map((s) => ({ schritt: s.schritt, titel: s.titel, beschreibung: s.beschreibung, faelligAm: datumZuEingabe(s.faelligAm), freiwillig: FREIWILLIG.includes(s.schritt), vorhandenId: s.vorhanden?.id ?? null }))}
    />
  );
}
