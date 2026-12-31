"use client";

// Formularseite „Auf mehrere Einheiten aufteilen“ (Paket „aufteilen“): Zeilen aus Ort und Betrag, gemeinsam Kategorie und
// Beschreibung, Restanzeige mit „Rest übernehmen“, Vorbelegung nach Jahres-Grundsteuer, gleichmäßig oder nach
// Wohnfläche (deutlich als Vorschlag), „schon gebucht?“ je Zeile mit „verknüpfen“ bzw. „trotzdem buchen“ und
// „Aufteilung merken“. Rechenregeln: src/lib/kontoabgleich/aufteilung.ts; Rechte und Prüfungen im Dienst.

import { Ortsauswahl } from "@/components/ui/ortsauswahl";
import { Plus, X } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { aufteilenAktion } from "@/app/(app)/kontoabgleich/aktionen";
import { FormularAbschnitt } from "@/components/formular/formular-abschnitt";
import { FormularSeitenRahmen, useFormularSeite, type FormularSeiteKopf } from "@/components/formular/formular-seite";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { kategoriePasstZuArt, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { centZuEingabe, euroText, leseEuro } from "@/lib/geld";
import {
  AUFTEIL_HINWEIS_TEXT,
  AUFTEIL_REGEL_TEXT,
  AUFTEILBARE_KATEGORIEN,
  gebuchtImJahr,
  restCent,
  teileGleich,
  teileNachGrundsteuer,
  teileNachWohnflaeche,
  type AufteilHinweis,
  type AufteilRegel,
} from "@/lib/kontoabgleich/aufteilung";
import type { AufteilAntwort, AufteilOrtOption } from "./typen";

type Befunde = Extract<AufteilAntwort, { status: "befunde" }>["zeilen"];
type Zeile = { schluessel: number; ort: string; betrag: string; entscheidung: "verknuepfen" | "trotzdem" | null };

export interface AufteilenProps {
  /** `monat` „JJJJ-MM“ des Umsatzes (Buchungen ohne Verknüpfung in diesem Monat zählen nicht als schon gebucht) */
  umsatz: { id: string; betragCent: number; jahr: number; monat: string; text: string };
  orte: AufteilOrtOption[];
  kategorie: string;
  /** Vorbelegung der Zeilen (Ort „wohnung:id“, Betrag in Cent oder null) */
  zeilen: { ort: string; cent: number | null }[];
  regel?: AufteilRegel;
  schluessel?: string;
  /** Gegenkonto bekannt (sonst lässt sich nichts merken) */
  ibanBekannt: boolean;
  /** der Vorschlag kommt schon aus einer gemerkten Aufteilung (dann „merken“ nicht vorbelegt) */
  schonGemerkt?: boolean;
  /** Herkunft der Vorbelegung, z. B. „gemerkte Aufteilung (nach erfasster Jahres-Grundsteuer)“ */
  vorbelegung?: string;
}

const BEFUND_TEXT = {
  monat: "Möglicherweise schon gebucht: In diesem Monat gibt es an diesem Ort schon eine Buchung dieser Kategorie.",
  jahresbetrag: "Für dieses Jahr ist an diesem Ort schon ein Jahresbetrag dieser Kategorie erfasst.",
  gleicher_betrag: "Möglicherweise schon gebucht: An diesem Ort gibt es schon eine Buchung mit genau diesem Betrag.",
} as const;

export function AufteilenFormular({ kopf, ...p }: AufteilenProps & { kopf: FormularSeiteKopf }) {
  const seite = useFormularSeite(kopf.zurueck);
  const richtung = p.umsatz.betragCent > 0 ? "EINNAHME" : "AUSGABE";
  const kategorien = AUFTEILBARE_KATEGORIEN.filter((k) => kategoriePasstZuArt(k, richtung));
  const start = (): Zeile[] => {
    const z = p.zeilen.length >= 2 ? p.zeilen : [...p.zeilen, ...Array.from({ length: 2 - p.zeilen.length }, () => ({ ort: "", cent: null }))];
    return z.map((x, i) => ({ schluessel: i, ort: x.ort, betrag: x.cent === null ? "" : centZuEingabe(x.cent), entscheidung: null }));
  };
  const basis = useId();
  const [zeilen, setZeilen] = useState<Zeile[]>(start);
  const [kategorie, setKategorie] = useState(p.kategorie);
  const [beschreibung, setBeschreibung] = useState("");
  const [merken, setMerken] = useState(p.ibanBekannt && !p.schonGemerkt);
  const regelStandard = (k: string) => p.regel ?? (k === "GRUNDSTEUER" ? "GRUNDSTEUER" : "FEST");
  const [regel, setRegel] = useState<string>(regelStandard(p.kategorie));
  const [schluessel, setSchluessel] = useState(p.schluessel ?? "");
  const [vorschlag, setVorschlag] = useState<{ text: string; hinweise: AufteilHinweis[] } | null>(p.vorbelegung ? { text: p.vorbelegung, hinweise: [] } : null);
  const [befunde, setBefunde] = useState<Befunde | null>(null);
  /** Paket „abgleich“: Buchung über den ganzen Betrag an einem der Orte */
  const [gesamt, setGesamt] = useState<{ text: string; href: string }[] | null>(null);
  const [trotzdem, setTrotzdem] = useState(false);
  const [fehler, setFehler] = useState<{ meldung: string; felder: Record<string, string> } | null>(null);
  const [laeuft, starte] = useTransition();
  const naechster = () => Math.max(-1, ...zeilen.map((z) => z.schluessel)) + 1;

  /** Jede Änderung an Orten, Beträgen oder Kategorie verlangt eine neue Prüfung „schon gebucht?“. */
  const neu = (z: Zeile[]) => {
    setZeilen(z.map((x) => ({ ...x, entscheidung: null })));
    setBefunde(null);
    setGesamt(null);
    setTrotzdem(false);
  };
  const setzeZeile = (i: number, teil: Partial<Zeile>) => neu(zeilen.map((z, j) => (j === i ? { ...z, ...teil } : z)));
  const cent = zeilen.map((z) => leseEuro(z.betrag));
  const rest = restCent(p.umsatz.betragCent, cent);
  const ortInfo = (wert: string) => p.orte.find((o) => o.wert === wert);
  const gewaehlt = zeilen.map((z) => ortInfo(z.ort));

  const belege = (art: "GRUNDSTEUER" | "GLEICH" | "WOHNFLAECHE") => {
    const betrag = Math.abs(p.umsatz.betragCent);
    let werte: number[] | null = null;
    let hinweise: AufteilHinweis[] = [];
    if (gewaehlt.some((o) => !o)) {
      setFehler({ meldung: "Bitte zuerst in jeder Zeile den Ort wählen.", felder: {} });
      return;
    }
    if (art === "GLEICH") werte = teileGleich(betrag, zeilen.length);
    else if (gewaehlt.some((o) => !o!.wert.startsWith("wohnung:"))) hinweise = ["nur_einheiten"];
    else if (art === "WOHNFLAECHE") {
      werte = teileNachWohnflaeche(
        betrag,
        gewaehlt.map((o) => o!.flaecheHundertstel),
      );
      if (!werte) hinweise = ["wohnflaeche_fehlt"];
    } else {
      const r = teileNachGrundsteuer(
        betrag,
        gewaehlt.map((o) => ({ id: o!.wert, jahresCent: o!.grundsteuer[p.umsatz.jahr]?.jahresCent ?? null, gebuchtCent: gebuchtImJahr(o!.gebucht, o!.wert.slice(8), p.umsatz.jahr, p.umsatz.monat) })),
      );
      if (r.ok) {
        werte = r.zeilen.map((z) => z.cent);
        hinweise = r.hinweise;
      } else hinweise = [r.hinweis];
    }
    setFehler(null);
    if (werte) {
      neu(zeilen.map((z, i) => ({ ...z, betrag: centZuEingabe(werte![i]) })));
      // die Vorbelegung ist zugleich die naheliegende Regel zum Merken
      setRegel(art);
    }
    setVorschlag({ text: werte ? `Vorschlag ${art === "GRUNDSTEUER" ? "nach erfasster Jahres-Grundsteuer" : art === "GLEICH" ? "gleichmäßig" : "nach Wohnfläche"} – bitte prüfen.` : "Kein Vorschlag möglich.", hinweise });
  };

  const absenden = () =>
    starte(async () => {
      setFehler(null);
      const r = await aufteilenAktion(p.umsatz.id, {
        kategorie,
        beschreibung,
        merken,
        regel,
        schluessel,
        trotzdem,
        zeilen: zeilen.map((z) => ({ ort: z.ort, betrag: z.betrag, entscheidung: z.entscheidung })),
      });
      if (r.status === "fehler") setFehler({ meldung: r.meldung, felder: r.feldFehler });
      else if (r.status === "befunde") {
        setBefunde(r.zeilen);
        setGesamt(r.gesamt);
      }
      else {
        zeigeRueckmeldung(r.hinweis);
        seite.fertig();
      }
    });

  const offeneEntscheidung = (befunde?.some((b, i) => b && !zeilen[i]?.entscheidung) ?? false) || (gesamt !== null && !trotzdem);
  const zeilenFehler = fehler?.felder.zeilen;

  return (
    <FormularSeitenRahmen
      {...kopf}
      beschreibung={`${p.umsatz.text} · je Zeile eine Buchung, alle mit diesem Umsatz verknüpft. Nicht für Miete und Darlehensraten.`}
    >
        <form
          method="post"
          className="flex flex-col gap-6"
          aria-label={kopf.titel}
          data-aufteilen
          onSubmit={(e) => {
            e.preventDefault();
            absenden();
          }}
        >
          {fehler && !Object.keys(fehler.felder).filter((k) => k !== "zeilen").length && <Meldung>{fehler.meldung}</Meldung>}
          <FormularAbschnitt titel="Buchung">
          <div className="felder-raster">
            <Formularfeld id={`${basis}-kategorie`} beschriftung="Kategorie" pflicht fehler={fehler?.felder.kategorie} hinweis="Gilt für alle Zeilen.">
              <Auswahl
                value={kategorie}
                onChange={(e) => {
                  setKategorie(e.target.value);
                  if (e.target.value !== "GRUNDSTEUER" && regel === "GRUNDSTEUER") setRegel("FEST");
                  neu(zeilen);
                }}
                optionen={kategorien.map((k) => ({ wert: k, text: KATEGORIE_BEZEICHNUNG[k] }))}
              />
            </Formularfeld>
            <Formularfeld id={`${basis}-beschreibung`} beschriftung="Beschreibung" fehler={fehler?.felder.beschreibung} hinweis={`Leer: z. B. „${KATEGORIE_BEZEICHNUNG[kategorie as keyof typeof KATEGORIE_BEZEICHNUNG] ?? "Grundsteuer"} ${p.umsatz.jahr} (Kontoabgleich, aufgeteilt)“.`}>
              <Eingabefeld value={beschreibung} onChange={(e) => setBeschreibung(e.target.value)} maxLength={200} />
            </Formularfeld>
          </div>
          </FormularAbschnitt>

          <FormularAbschnitt titel="Zeilen">
          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">Zeilen</legend>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-gedaempft">Vorschlag:</span>
              <Button groesse="klein" variante="geist" onClick={() => belege("GRUNDSTEUER")} disabled={kategorie !== "GRUNDSTEUER"}>
                nach Jahres-Grundsteuer
              </Button>
              <Button groesse="klein" variante="geist" onClick={() => belege("GLEICH")}>
                gleichmäßig
              </Button>
              <Button groesse="klein" variante="geist" onClick={() => belege("WOHNFLAECHE")}>
                nach Wohnfläche
              </Button>
            </div>
            {vorschlag && (
              <div role="status" data-vorschlag className="rounded-lg border border-akzent/20 bg-akzent-weich px-3 py-2 text-xs text-akzent-weich-text">
                <p className="font-medium">{vorschlag.text}</p>
                {vorschlag.hinweise.map((h) => (
                  <p key={h}>{AUFTEIL_HINWEIS_TEXT[h]}</p>
                ))}
              </div>
            )}
            <ol className="flex flex-col gap-3">
              {zeilen.map((z, i) => {
                const b = befunde?.[i] ?? null;
                const o = gewaehlt[i];
                const gs = o?.grundsteuer[p.umsatz.jahr];
                const schonGebucht = o?.wert.startsWith("wohnung:") ? gebuchtImJahr(o.gebucht, o.wert.slice(8), p.umsatz.jahr, p.umsatz.monat) : 0;
                return (
                  <li key={z.schluessel} data-zeile={i + 1} className="rounded-lg border border-rand p-3">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-2">
                      <Formularfeld id={`${basis}-ort-${z.schluessel}`} beschriftung={`Ort ${i + 1}`} className="col-span-2" fehler={fehler?.felder[`zeilen.${i}.ort`]}>
                        <Ortsauswahl value={z.ort} onWahl={(neu) => setzeZeile(i, { ort: neu })} optionen={p.orte} />
                      </Formularfeld>
                      <Formularfeld id={`${basis}-betrag-${z.schluessel}`} beschriftung={`Betrag ${i + 1}`} fehler={fehler?.felder[`zeilen.${i}.betrag`]}>
                        <Eingabefeld inputMode="decimal" value={z.betrag} onChange={(e) => setzeZeile(i, { betrag: e.target.value })} className="tabular-nums" />
                      </Formularfeld>
                      <div className="flex items-end gap-1">
                        <Button
                          groesse="klein"
                          variante="geist"
                          aria-label={`Rest in Zeile ${i + 1} übernehmen`}
                          disabled={rest === 0 || rest + (cent[i] ?? 0) <= 0}
                          onClick={() => setzeZeile(i, { betrag: centZuEingabe(rest + (cent[i] ?? 0)) })}
                        >
                          Rest übernehmen
                        </Button>
                        {zeilen.length > 2 && (
                          <Button groesse="icon" variante="geist" aria-label={`Zeile ${i + 1} entfernen`} onClick={() => neu(zeilen.filter((_, j) => j !== i))}>
                            <X aria-hidden />
                          </Button>
                        )}
                      </div>
                    </div>
                    {kategorie === "GRUNDSTEUER" && o?.wert.startsWith("wohnung:") && (
                      <p className="mt-1 text-xs text-gedaempft tabular-nums">
                        {gs?.jahresCent ? `Grundsteuer ${p.umsatz.jahr}: ${euroText(gs.jahresCent)} erfasst, ${euroText(schonGebucht)} schon gebucht` : `Für ${p.umsatz.jahr} keine Grundsteuer erfasst`}
                      </p>
                    )}
                    {b && (
                      <div data-befund-zeile={b.befund} className="mt-2 rounded-lg border border-warnung/30 bg-warnung-weich px-3 py-2 text-xs">
                        <p className="font-medium">{BEFUND_TEXT[b.befund]}</p>
                        {b.vorhandene.length > 0 && <p className="mt-0.5 text-gedaempft">Vorhanden: {b.vorhandene.map((v) => v.text).join(", ")}</p>}
                        <div className="mt-2 flex flex-col gap-1.5" role="radiogroup" aria-label={`Entscheidung Zeile ${i + 1}`}>
                          {b.vorhandene.length > 0 && (
                            <label className="flex items-start gap-2">
                              <input
                                type="radio"
                                name={`${basis}-entscheidung-${z.schluessel}`}
                                checked={z.entscheidung === "verknuepfen"}
                                onChange={() => setZeilen(zeilen.map((x, j) => (j === i ? { ...x, entscheidung: "verknuepfen" } : x)))}
                                className="mt-0.5 size-4 shrink-0 accent-akzent"
                              />
                              <span>Mit vorhandener Buchung verknüpfen (nichts neu buchen)</span>
                            </label>
                          )}
                          <label className="flex items-start gap-2">
                            <input
                              type="radio"
                              name={`${basis}-entscheidung-${z.schluessel}`}
                              checked={z.entscheidung === "trotzdem"}
                              onChange={() => setZeilen(zeilen.map((x, j) => (j === i ? { ...x, entscheidung: "trotzdem" } : x)))}
                              className="mt-0.5 size-4 shrink-0 accent-akzent"
                            />
                            <span>Geprüft: trotzdem buchen</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button groesse="klein" variante="geist" onClick={() => neu([...zeilen, { schluessel: naechster(), ort: "", betrag: "", entscheidung: null }])} disabled={zeilen.length >= 20}>
                <Plus aria-hidden />
                Zeile hinzufügen
              </Button>
              <p data-rest className={rest === 0 ? "text-sm font-medium text-erfolg tabular-nums" : "text-sm font-medium text-fehler tabular-nums"}>
                {rest === 0 ? `Summe passt (${euroText(Math.abs(p.umsatz.betragCent))})` : `Rest: ${rest < 0 ? "−" : ""}${euroText(Math.abs(rest))}`}
              </p>
            </div>
            {gesamt && (
              <div data-befund-gesamt className="rounded-lg border border-warnung/30 bg-warnung-weich px-3 py-2 text-xs">
                <p className="font-medium">Möglicherweise schon gebucht: An einem der Orte gibt es schon eine Buchung über den ganzen Betrag – besser den Umsatz damit verknüpfen.</p>
                {gesamt.length > 0 && <p className="mt-0.5 text-gedaempft">Vorhanden: {gesamt.map((v) => v.text).join(", ")}</p>}
                <label className="mt-2 flex items-start gap-2">
                  <input type="checkbox" checked={trotzdem} onChange={(e) => setTrotzdem(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
                  <span>Geprüft: trotzdem aufteilen und neu buchen</span>
                </label>
              </div>
            )}
            {zeilenFehler && (
              <p role="alert" className="text-xs font-medium text-fehler">
                {zeilenFehler}
              </p>
            )}
          </fieldset>
          </FormularAbschnitt>

          <FormularAbschnitt titel="Merken">
          <div className="flex flex-col gap-3">
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" checked={merken} onChange={(e) => setMerken(e.target.checked)} disabled={!p.ibanBekannt} className="mt-0.5 size-4 shrink-0 accent-akzent" />
              <span>
                <span className="font-medium">Aufteilung merken</span>
                <span className="mt-0.5 block text-xs text-gedaempft">
                  {!p.ibanBekannt
                    ? "Ohne IBAN der Gegenseite lässt sich nichts merken."
                    : p.schonGemerkt
                      ? "Diese Aufteilung ist schon gemerkt (ändern unter „Zuordnungen und Regeln“); ankreuzen merkt zusätzlich diese Beträge bzw. Regel."
                      : "Künftige Umsätze dieses Gegenkontos kommen mit ausgerechneter Aufteilung in die Prüfliste."}
                </span>
              </span>
            </label>
            {merken && (
              <div className="grid gap-4">
                <Formularfeld id={`${basis}-regel`} beschriftung="Regel" fehler={fehler?.felder.regel} hinweis="Feste Anteile: wie die Beträge jetzt. Nach Jahres-Grundsteuer bucht die App die offene Rate sofort, wenn alles passt.">
                  <Auswahl
                    value={regel}
                    onChange={(e) => setRegel(e.target.value)}
                    optionen={(["GRUNDSTEUER", "FEST", "GLEICH", "WOHNFLAECHE"] as const).filter((r) => r !== "GRUNDSTEUER" || kategorie === "GRUNDSTEUER").map((r) => ({ wert: r, text: AUFTEIL_REGEL_TEXT[r] }))}
                  />
                </Formularfeld>
                <Formularfeld id={`${basis}-schluessel`} beschriftung="Nur mit diesem Wert im Verwendungszweck" fehler={fehler?.felder.schluessel} hinweis="Optional, z. B. das Kassenzeichen.">
                  <Eingabefeld value={schluessel} onChange={(e) => setSchluessel(e.target.value)} maxLength={50} />
                </Formularfeld>
              </div>
            )}
          </div>
          </FormularAbschnitt>

          <div className="formular-knoepfe flex flex-wrap justify-end gap-2">
            <Button variante="sekundaer" onClick={seite.abbrechen}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={laeuft || rest !== 0 || offeneEntscheidung}>
              {befunde ? "Buchen" : "Prüfen und buchen"}
            </Button>
          </div>
        </form>
    </FormularSeitenRahmen>
  );
}
