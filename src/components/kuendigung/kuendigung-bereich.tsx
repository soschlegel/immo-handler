// Karte „Kündigung und Auszug“ am Mietverhältnis (Paket „kuendigung“): Kündigung erfassen, Frist mit Rechenweg, bestätigen
// (setzt das Mietende), Schreiben an die Mieter, Aufgaben zum Auszug, zurücknehmen; darunter Aufhebungsverträge und der
// Verlauf. Server-Komponente; nichts wird verschickt, die App erzeugt kein Kündigungsschreiben.

import { DoorOpen, FileText } from "lucide-react";
import Link from "next/link";
import {
  aendereKuendigungAktion,
  bestaetigeKuendigungAktion,
  erzeugeKuendigungsbestaetigungAktion,
  legeKuendigungAnAktion,
  loescheKuendigungAktion,
  nimmKuendigungZurueckAktion,
  setzeKuendigungsregelnAktion,
} from "@/app/(app)/mietverhaeltnisse/kuendigung-aktionen";
import { BeendenDialog } from "@/components/formular/beenden-dialog";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import type { MietzeitFrageDaten } from "@/components/formular/mietzeit-frage";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { formularName } from "@/lib/formular/adresse";
import { ART_TEXT, endeNachRuecknahme, FORM_TEXT, STATUS_TEXT, VON_TEXT, type KuendigungStatus } from "@/lib/kuendigung/regeln";
import { BESTAETIGUNG_VORLAGE } from "@/lib/kuendigung/schreiben";
import type { holeAuszugAufgaben } from "@/server/dienste/auszug-aufgaben";
import type { KuendigungAnsicht } from "@/server/dienste/kuendigungen";
import { AuszugAufgabenDialog } from "./auszug-aufgaben-dialog";
import { BESTAETIGUNG_FELDER, dokumentFelder, kuendigungFelder, REGELN_FELDER, type WaehlbaresSchreiben } from "./felder";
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

interface Props {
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
  /** Abschnitt „Aufhebungsvertrag“ */
  aufhebung: ReactNode;
}

const kopfText = (k: KuendigungAnsicht) => `${VON_TEXT[k.von]}, ${ART_TEXT[k.art]}`;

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
    <Link href={`/dokumente/${d.id}`} className="inline-flex items-center gap-1.5 text-akzent underline-offset-4 hover:underline">
      <FileText className="size-4 shrink-0" aria-hidden />
      {text ?? d.titel}
    </Link>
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

function Angaben({ k }: { k: KuendigungAnsicht }) {
  const abweichend = k.festgelegtesEnde && k.berechnetesEnde && k.festgelegtesEnde.getTime() !== k.berechnetesEnde.getTime();
  return (
    <Datenliste
      eintraege={[
        { titel: k.status === "BESTAETIGT" ? "Mietende" : "Mietende (noch nicht gesetzt)", wert: k.mietende ? formatiereDatum(k.mietende) : "bitte festlegen" },
        { titel: "Zugang am", wert: formatiereDatum(k.zugangAm) },
        ...(k.datumSchreiben ? [{ titel: "Schreiben vom", wert: formatiereDatum(k.datumSchreiben) }] : []),
        ...(k.gekuendigtZum ? [{ titel: "Gekündigt zum", wert: formatiereDatum(k.gekuendigtZum) }] : []),
        ...(abweichend ? [{ titel: "Berechnetes Ende", wert: formatiereDatum(k.berechnetesEnde) }, { titel: "Begründung der Abweichung", wert: k.abweichungBegruendung, breit: true }] : []),
        { titel: "Form", wert: FORM_TEXT[k.form], breit: true },
        ...(k.grund ? [{ titel: "Grund", wert: k.grund, breit: true }] : []),
        ...(k.dokument ? [{ titel: "Dokument", wert: <DokumentLink d={k.dokument} />, breit: true }] : []),
        ...(k.bestaetigungDokument ? [{ titel: "Schreiben an die Mieter", wert: <DokumentLink d={k.bestaetigungDokument} />, breit: true }] : []),
        { titel: "Notiz", wert: k.notiz, aufklappbar: true },
      ]}
    />
  );
}

function Offene({ k, p, frist }: { k: KuendigungAnsicht; p: Props; frist: FristDaten }) {
  const { mv, schreiben, mensch, mietzeit } = p;
  const versteckt = { id: k.id, baseVersion: String(k.version) };
  const erfasst = k.status === "ERFASST";
  const danach = endeNachRuecknahme(k, mv.ende);
  const { quelle, notiz, ...fest } = werteAus(k);
  const offen = p.auszug?.schritte.some((s) => !s.vorhanden) ?? false;
  // Der Hinweis drängt nur, bis die ersten Aufgaben angelegt sind; danach bleibt der Knopf für den Rest.
  const nochKeine = p.auszug?.schritte.every((s) => !s.vorhanden) ?? false;
  return (
    <div className="flex flex-col gap-4" data-kuendigung={k.status}>
      <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
        {kopfText(k)}
        <Abzeichen ton={TON[k.status]}>{STATUS_TEXT[k.status]}</Abzeichen>
      </div>
      <Angaben k={k} />
      <Rechenweg k={k} />
      {k.hinweise.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-xs text-gedaempft" aria-label="Hinweise zur Kündigung">
          {k.hinweise.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      )}
      {!erfasst && nochKeine && schreiben && (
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
              versteckt={{ ...versteckt, ende: datumZuEingabe(k.mietende) }}
              absenden="Bestätigen"
              vorspann={
                <p className="text-sm">
                  {k.mietende
                    ? `Das Mietende wird auf den ${formatiereDatum(k.mietende)} gesetzt${mv.ende && mv.ende.getTime() !== k.mietende.getTime() ? ` (bisher ${formatiereDatum(mv.ende)})` : ""}. Bestätigt wird nur in der App; verschickt wird nichts.`
                    : "Für diese Kündigung fehlt noch das Mietende. Bitte zuerst unter „Bearbeiten“ festlegen."}
                </p>
              }
            />
          )}
          {!erfasst && offen && p.auszug && <Aufgaben p={p} primaer={nochKeine} />}
          {!erfasst && mensch && k.von === "MIETER" && (
            <FormularDialog
              knopf="Bestätigung schreiben"
              titel="Bestätigung Ihrer Kündigung"
              beschreibung={`Schreiben an die Mieter: Eingang, Mietende, Übergabe, Kaution und Betriebskosten. Muster ohne Rechtsberatung (Mustertext ${BESTAETIGUNG_VORLAGE.version}, Stand ${BESTAETIGUNG_VORLAGE.stand}). Die App verschickt nichts; das PDF liegt danach als Dokument am Mietverhältnis.`}
              vorspann={p.anschriftHinweis ? <Meldung ton="hinweis">{p.anschriftHinweis}</Meldung> : undefined}
              aktion={erzeugeKuendigungsbestaetigungAktion}
              felder={BESTAETIGUNG_FELDER}
              werte={{ datum: datumZuEingabe(p.heute) }}
              versteckt={{ id: k.id }}
              absenden="PDF erzeugen"
            />
          )}
          {erfasst ? (
            <KuendigungDialog
              adresse={formularName("kuendigung", k.id)}
              knopf="Bearbeiten"
              icon="stift"
              titel="Kündigung bearbeiten"
              aktion={aendereKuendigungAktion}
              felder={kuendigungFelder(p.waehlbar, k.dokumentId !== null)}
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
              felder={[...dokumentFelder(p.waehlbar, k.dokumentId !== null), { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true }]}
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
                          ? `Das Mietende wird wieder auf den ${formatiereDatum(danach.ende)} gesetzt.`
                          : `Das Mietende am ${formatiereDatum(mv.ende)} entfällt; das Mietverhältnis läuft weiter.`
                        : "Das Mietende ändert sich nicht.")}
                  </p>
                  <p className="text-gedaempft">Die Kündigung bleibt im Verlauf. Schon angelegte Aufgaben und Schreiben bleiben bestehen; bitte prüfen, ob sie noch gebraucht werden.</p>
                </div>
              }
            />
          )}
          {erfasst && mensch && <LoeschenDialog aktion={loescheKuendigungAktion} id={k.id} was="Kündigung" nurIcon text="Nur für Fehleingaben: Der Eintrag verschwindet ganz. Ein angehängtes Dokument bleibt am Mietverhältnis." />}
        </div>
      )}
    </div>
  );
}

function Aufgaben({ p, primaer }: { p: Props; primaer?: boolean }) {
  if (!p.auszug) return null;
  return (
    <AuszugAufgabenDialog
      mietverhaeltnisId={p.mv.id}
      ende={formatiereDatum(p.auszug.ende)}
      primaer={primaer}
      vorschlaege={p.auszug.schritte.map((s) => ({ schritt: s.schritt, titel: s.titel, beschreibung: s.beschreibung, faelligAm: datumZuEingabe(s.faelligAm), vorhandenId: s.vorhanden?.id ?? null }))}
    />
  );
}

export function KuendigungBereich(p: Props) {
  const { mv, kuendigungen, schreiben, mensch } = p;
  const offene = kuendigungen.find((k) => k.status !== "ZURUECKGENOMMEN") ?? null;
  const verlauf = kuendigungen.filter((k) => k.status === "ZURUECKGENOMMEN");
  const frist: FristDaten = {
    beginn: datumZuEingabe(mv.beginn),
    ende: datumZuEingabe(mv.ende),
    einheitArt: mv.einheitArt,
    anzahlMieter: mv.anzahlMieter,
    vertragsfristMonate: mv.kuendigungsfristMieterMonate,
    ausschlussBis: datumZuEingabe(mv.kuendigungsausschlussBis),
  };
  const regeln = [
    mv.kuendigungsfristMieterMonate ? `Frist des Mieters ${mv.kuendigungsfristMieterMonate === 1 ? "1 Monat" : `${mv.kuendigungsfristMieterMonate} Monate`}` : null,
    mv.kuendigungsausschlussBis ? `Kündigung ausgeschlossen bis ${formatiereDatum(mv.kuendigungsausschlussBis)}` : null,
  ].filter(Boolean);
  // Ohne bestätigte Kündigung kommen die Vorschläge aus einem Aufhebungsvertrag.
  const aufgabenOhneKuendigung = schreiben && offene?.status !== "BESTAETIGT" && p.auszug?.schritte.some((s) => !s.vorhanden);
  return (
    <Karte id="kuendigung">
      <KarteKopf
        titel={
          <span className="flex items-center gap-2">
            <DoorOpen className="size-4 text-gedaempft" aria-hidden />
            Kündigung und Auszug
          </span>
        }
      />
      <KarteInhalt className="flex flex-col gap-4">
        {offene ? (
          <Offene k={offene} p={p} frist={frist} />
        ) : (
          <div className="flex flex-col items-start gap-3 text-sm">
            <p className="text-gedaempft">Keine Kündigung erfasst. Die App rechnet Frist und Mietende; das Mietverhältnis ändert sich erst mit dem Bestätigen.</p>
            {schreiben && (
              <KuendigungDialog
                adresse="kuendigung-neu"
                knopf="Kündigung erfassen"
                icon="plus"
                titel="Kündigung erfassen"
                beschreibung="Eingegangene Kündigung des Mieters oder ausgesprochene des Vermieters festhalten. Die App erzeugt kein Kündigungsschreiben und prüft nicht, ob eine Kündigung wirksam ist – keine Rechtsberatung."
                aktion={legeKuendigungAnAktion}
                felder={kuendigungFelder(p.waehlbar, false)}
                werte={{ von: "MIETER", art: "ORDENTLICH", form: "SCHRIFT", quelle: "kein" }}
                versteckt={{ mietverhaeltnisId: mv.id }}
                frist={frist}
                absenden="Erfassen"
              />
            )}
          </div>
        )}
        {p.erhoehungHinweise.map((x) => (
          <Meldung key={x} ton="hinweis">
            {x}{" "}
            <Link href="#mietanpassung-titel" className="underline underline-offset-4">
              Zur Mietanpassung
            </Link>
          </Meldung>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rand pt-3 text-sm">
          <span className="text-gedaempft">{regeln.length > 0 ? `Laut Vertrag: ${regeln.join(" · ")}` : "Laut Vertrag: gesetzliche Fristen"}</span>
          {schreiben && (
            <FormularDialog
              knopf="Fristen im Vertrag"
              knopfVariante="geist"
              icon="stift"
              titel="Kündigungsfristen im Vertrag"
              beschreibung="Leer lassen, wenn die gesetzlichen Fristen gelten. Die App rechnet damit, prüft aber nicht, ob die Vereinbarung wirksam ist."
              aktion={setzeKuendigungsregelnAktion}
              felder={REGELN_FELDER}
              werte={{ kuendigungsfristMieterMonate: mv.kuendigungsfristMieterMonate?.toString() ?? "", kuendigungsausschlussBis: datumZuEingabe(mv.kuendigungsausschlussBis) }}
              versteckt={{ mietverhaeltnisId: mv.id, baseVersion: String(mv.version) }}
            />
          )}
        </div>
        <div className="border-t border-rand pt-3">{p.aufhebung}</div>
        {aufgabenOhneKuendigung && (
          <div>
            <Aufgaben p={p} primaer />
          </div>
        )}
        {verlauf.length > 0 && (
          <details className="border-t border-rand pt-3 text-sm" suppressHydrationWarning>
            <summary className="cursor-pointer text-gedaempft">Zurückgenommen ({verlauf.length})</summary>
            <ul className="mt-2 flex flex-col divide-y divide-rand">
              {verlauf.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {kopfText(k)} · Zugang {formatiereDatum(k.zugangAm)} · zurückgenommen am {formatiereDatum(k.zurueckgenommenAm)}
                  </span>
                  {schreiben && mensch && <LoeschenDialog aktion={loescheKuendigungAktion} id={k.id} was="Kündigung" nurIcon text="Der Eintrag verschwindet aus dem Verlauf. Dokumente und Aufgaben bleiben." />}
                </li>
              ))}
            </ul>
          </details>
        )}
      </KarteInhalt>
    </Karte>
  );
}
