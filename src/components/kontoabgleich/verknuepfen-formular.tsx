"use client";

// Formularseite „Mit Buchungen verknüpfen“ (Paket „abgleich“): schon erfasste Buchungen zu einem Umsatz wählen – eine oder
// mehrere, auch Jahresbuchungen, die sich mehrere Umsätze teilen –, je Buchung der Anteil. Die App rechnet die Anteile aus
// (`verteileAnteile`), solange sie niemand von Hand ändert; der Rest steht darunter. Rechte und Prüfungen im Dienst.

import { Plus, X } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { sucheBuchungenAktion, verknuepfeGewaehlteAktion } from "@/app/(app)/kontoabgleich/aktionen";
import { FormularAbschnitt } from "@/components/formular/formular-abschnitt";
import { FormularSeitenRahmen, useFormularSeite, type FormularSeiteKopf } from "@/components/formular/formular-seite";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Meldung } from "@/components/ui/meldung";
import { Ortsauswahl } from "@/components/ui/ortsauswahl";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { formatiereDatum } from "@/lib/datum";
import { kategorienFuerArt, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { centZuEingabe, euroText, leseEuro } from "@/lib/geld";
import { verteileAnteile, vorgabenAus } from "@/lib/kontoabgleich/anteile";
import { VORSCHLAG_ART_TEXT, type Vorschlag } from "@/lib/kontoabgleich/typen";
import type { OrtsOption } from "@/lib/orts-optionen";
import type { AuswahlFilterEingabe, BuchungsTreffer } from "./typen";

export interface VerknuepfenProps {
  umsatz: { id: string; betragCent: number; text: string; gegenseite: string | null; zweck: string | null };
  /** Vorschlag des Umsatzes (nur Ids und Zahlen; für die Anteile) */
  vorschlag: Vorschlag;
  befund: string | null;
  /** vorgewählte Buchungen des Vorschlags */
  gewaehlt: BuchungsTreffer[];
  treffer: { eintraege: BuchungsTreffer[]; gesamt: number };
  filter: AuswahlFilterEingabe;
  jahre: number[];
  orte: OrtsOption[];
  /** „Zuordnung merken“ anbieten (es gibt ein Ziel zum Merken) */
  merkbar: boolean;
}

type Gewaehlt = { b: BuchungsTreffer; betrag: string; vonHand: boolean };

function BuchungText({ b }: { b: BuchungsTreffer }) {
  return (
    <div className="min-w-0">
      <p className="font-medium">
        <span className="font-normal text-gedaempft tabular-nums">{formatiereDatum(b.datum)}</span> {b.text}
      </p>
      <p className="text-xs break-words text-gedaempft">{[b.ort, b.beschreibung].filter(Boolean).join(" · ")}</p>
    </div>
  );
}

export function VerknuepfenFormular({ kopf, ...p }: VerknuepfenProps & { kopf: FormularSeiteKopf }) {
  const seite = useFormularSeite(kopf.zurueck);
  const basis = useId();
  const betrag = Math.abs(p.umsatz.betragCent);

  /** Anteile, die niemand von Hand gesetzt hat, neu ausrechnen. */
  const rechne = (liste: Gewaehlt[]): Gewaehlt[] => {
    const frei = liste.filter((g) => !g.vonHand).map((g) => g.b);
    const fest = liste.filter((g) => g.vonHand).reduce((s, g) => s + (leseEuro(g.betrag) ?? 0), 0);
    const r = verteileAnteile(Math.max(0, betrag - fest), frei, fest === 0 ? vorgabenAus(p.vorschlag, frei) : []);
    return liste.map((g) => (g.vonHand ? g : { ...g, betrag: centZuEingabe(r.anteile.find((a) => a.buchungId === g.b.id)?.cent ?? 0) }));
  };

  const [gewaehlt, setGewaehlt] = useState<Gewaehlt[]>(() => rechne(p.gewaehlt.map((b) => ({ b, betrag: "", vonHand: false }))));
  const [treffer, setTreffer] = useState(p.treffer);
  const [filter, setFilter] = useState(p.filter);
  const [merken, setMerken] = useState(p.merkbar);
  const [ohneRest, setOhneRest] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();
  const [sucht, starteSuche] = useTransition();

  const suche = (neu: AuswahlFilterEingabe) => {
    setFilter(neu);
    starteSuche(async () => {
      const r = await sucheBuchungenAktion(p.umsatz.id, neu);
      if (r.status === "ok") setTreffer({ eintraege: r.eintraege, gesamt: r.gesamt });
      else setFehler(r.meldung);
    });
  };

  const cent = gewaehlt.map((g) => leseEuro(g.betrag));
  const offen = betrag - cent.reduce<number>((s, c) => s + (c ?? 0), 0);
  const ueber = gewaehlt.some((g, i) => (cent[i] ?? 0) > g.b.restCent);
  const leer = cent.some((c) => c === null || c <= 0);
  const bereit = gewaehlt.length > 0 && !ueber && !leer && (offen === 0 || (offen > 0 && ohneRest));

  const absenden = () =>
    starte(async () => {
      setFehler(null);
      const r = await verknuepfeGewaehlteAktion(p.umsatz.id, {
        buchungen: gewaehlt.map((g, i) => ({ buchungId: g.b.id, betragCent: cent[i] ?? 0 })),
        merken: p.merkbar && merken,
        restOhneBuchung: ohneRest && offen > 0,
      });
      if (r.status === "fehler") setFehler(r.meldung);
      else {
        zeigeRueckmeldung(r.hinweis);
        seite.fertig();
      }
    });

  return (
    <FormularSeitenRahmen {...kopf} beschreibung={`${p.umsatz.text} · es wird nichts neu gebucht.`}>
      <form
        method="post"
        className="flex flex-col gap-6"
        aria-label={kopf.titel}
        data-verknuepfen
        onSubmit={(e) => {
          e.preventDefault();
          if (bereit) absenden();
        }}
      >
        {fehler && <Meldung>{fehler}</Meldung>}
        <FormularAbschnitt titel="Umsatz">
          <div className="text-sm">
            {p.umsatz.gegenseite && <p className="font-medium">{p.umsatz.gegenseite}</p>}
            {p.umsatz.zweck && <p className="break-words text-gedaempft">{p.umsatz.zweck}</p>}
            <p className="mt-1">Vorschlag: {VORSCHLAG_ART_TEXT[p.vorschlag.art]}</p>
            {p.befund && <p className="mt-1 font-medium text-warnung">{p.befund}</p>}
          </div>
        </FormularAbschnitt>

        <FormularAbschnitt titel="Gewählte Buchungen">
          <div className="flex flex-col gap-3">
            {gewaehlt.length === 0 && <p className="text-sm text-gedaempft">Noch keine Buchung gewählt – unten suchen und hinzufügen.</p>}
            <ul className="flex flex-col gap-3">
              {gewaehlt.map((g, i) => {
                const zuViel = (cent[i] ?? 0) > g.b.restCent;
                return (
                  <li key={g.b.id} data-verknuepft-mit={g.b.id} className="rounded-lg border border-rand p-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <BuchungText b={g.b} />
                      <Button groesse="icon" variante="geist" aria-label={`${g.b.text} vom ${formatiereDatum(g.b.datum)} entfernen`} onClick={() => setGewaehlt(rechne(gewaehlt.filter((_, j) => j !== i)))}>
                        <X aria-hidden />
                      </Button>
                    </div>
                    <div className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-2">
                      <Formularfeld
                        id={`${basis}-anteil-${g.b.id}`}
                        beschriftung="Anteil dieses Umsatzes"
                        className="w-40"
                        fehler={zuViel ? `Höchstens ${euroText(g.b.restCent)}.` : undefined}
                      >
                        <Eingabefeld
                          inputMode="decimal"
                          className="tabular-nums"
                          value={g.betrag}
                          onChange={(e) => setGewaehlt(gewaehlt.map((x, j) => (j === i ? { ...x, betrag: e.target.value, vonHand: true } : x)))}
                        />
                      </Formularfeld>
                      <p className="pb-2 text-xs text-gedaempft tabular-nums" data-rest-buchung>
                        Buchung {euroText(g.b.betragCent)} · noch {euroText(g.b.restCent)} offen
                        {!zuViel && cent[i] ? ` · danach ${euroText(g.b.restCent - cent[i]!)}` : ""}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
            {gewaehlt.some((g) => g.vonHand) && (
              <div>
                <Button groesse="klein" variante="geist" onClick={() => setGewaehlt(rechne(gewaehlt.map((g) => ({ ...g, vonHand: false }))))}>
                  Anteile neu ausrechnen
                </Button>
              </div>
            )}
            {gewaehlt.length > 0 && (
              <p data-rest role="status" className={offen === 0 ? "text-sm font-medium text-erfolg tabular-nums" : "text-sm font-medium text-fehler tabular-nums"}>
                {offen === 0 ? `Summe passt (${euroText(betrag)})` : offen > 0 ? `Noch ${euroText(offen)} von ${euroText(betrag)} ohne Buchung` : `${euroText(-offen)} zu viel`}
              </p>
            )}
            {gewaehlt.length > 0 && offen > 0 && (
              <label className="flex items-start gap-2.5 text-sm">
                <input type="checkbox" checked={ohneRest} onChange={(e) => setOhneRest(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
                <span>
                  Geprüft: {euroText(offen)} bleiben ohne Buchung
                  <span className="mt-0.5 block text-xs text-gedaempft">Zum Beispiel, wenn nur die Zinsen einer Rate erfasst sind. Besser: die fehlende Buchung dazuwählen oder die vorhandene berichtigen.</span>
                </span>
              </label>
            )}
            {p.merkbar && (
              <label className="flex items-start gap-2.5 text-sm">
                <input type="checkbox" checked={merken} onChange={(e) => setMerken(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-akzent" />
                <span>
                  Zuordnung merken
                  <span className="mt-0.5 block text-xs text-gedaempft">IBAN bzw. Vertragsnummer oder Kassenzeichen gehört künftig zum Ziel des Vorschlags.</span>
                </span>
              </label>
            )}
          </div>
        </FormularAbschnitt>

        <FormularAbschnitt titel="Buchung suchen">
          <div className="flex flex-col gap-3">
            <div className="felder-raster">
              <Formularfeld id={`${basis}-ort`} beschriftung="Ort">
                <Ortsauswahl value={filter.ort} onWahl={(ort) => suche({ ...filter, ort })} optionen={p.orte} leer="Alle Orte" titel="Ort wählen" />
              </Formularfeld>
              <Formularfeld id={`${basis}-kategorie`} beschriftung="Kategorie">
                <Auswahl
                  value={filter.kategorie}
                  onChange={(e) => suche({ ...filter, kategorie: e.target.value })}
                  leer="Alle Kategorien"
                  optionen={kategorienFuerArt(p.umsatz.betragCent > 0 ? "EINNAHME" : "AUSGABE").map((k) => ({ wert: k, text: KATEGORIE_BEZEICHNUNG[k] }))}
                />
              </Formularfeld>
              <Formularfeld id={`${basis}-jahr`} beschriftung="Jahr">
                <Auswahl value={filter.jahr} onChange={(e) => suche({ ...filter, jahr: e.target.value })} leer="Alle Jahre" optionen={p.jahre.map((j) => ({ wert: String(j), text: String(j) }))} />
              </Formularfeld>
              <Formularfeld id={`${basis}-suche`} beschriftung="Beschreibung oder Betrag">
                <Eingabefeld
                  value={filter.suche}
                  maxLength={100}
                  onChange={(e) => setFilter({ ...filter, suche: e.target.value })}
                  onBlur={() => suche(filter)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    suche(filter);
                  }}
                />
              </Formularfeld>
            </div>
            <ul className="divide-y divide-rand" aria-label="Gefundene Buchungen" aria-busy={sucht} data-treffer>
              {treffer.eintraege
                .filter((b) => !gewaehlt.some((g) => g.b.id === b.id))
                .map((b) => (
                  <li key={b.id} data-buchung={b.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm">
                    <BuchungText b={b} />
                    <div className="ml-auto flex items-center gap-3">
                      <span className="text-right tabular-nums">
                        {euroText(b.betragCent)}
                        {b.restCent !== b.betragCent && <span className="block text-xs text-gedaempft">noch {euroText(b.restCent)} offen</span>}
                      </span>
                      <Button groesse="klein" variante="sekundaer" aria-label={`${b.text} vom ${formatiereDatum(b.datum)} hinzufügen`} onClick={() => setGewaehlt(rechne([...gewaehlt, { b, betrag: "", vonHand: false }]))}>
                        <Plus aria-hidden />
                        Hinzufügen
                      </Button>
                    </div>
                  </li>
                ))}
            </ul>
            {treffer.gesamt === 0 && <p className="text-sm text-gedaempft">Keine Buchung mit offenem Rest gefunden. Bitte den Filter weiter fassen.</p>}
            {treffer.gesamt > treffer.eintraege.length && (
              <p className="text-xs text-gedaempft">
                Die neuesten {treffer.eintraege.length} von {treffer.gesamt} Buchungen – bitte den Filter enger fassen.
              </p>
            )}
          </div>
        </FormularAbschnitt>

        <div className="formular-knoepfe flex flex-wrap justify-end gap-2">
          <Button variante="sekundaer" onClick={seite.abbrechen}>
            Abbrechen
          </Button>
          <Button type="submit" disabled={laeuft || !bereit}>
            Verknüpfen
          </Button>
        </div>
      </form>
    </FormularSeitenRahmen>
  );
}
