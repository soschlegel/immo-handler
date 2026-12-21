"use client";

// Ein Bauteil in „Zustand und Sanierung“ (Paket „kauf3“): Zustand, Vorschlag aus dem Alter, Spanne; Bearbeiten klappt
// das Formular auf (Zustand, Erneuerungsjahr, Menge, eigener Betrag, Gemeinschaftseigentum, Notiz). Speichern ruft die
// Server Action mit der gezeigten Version (Konflikt → Meldung). Nur einfache Werte als Props.

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { setzeZustandAktion } from "@/app/(app)/kaufkandidaten/sanierung-aktionen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { ZUSTAND_TON } from "./zustand-ton";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { Klapptext } from "@/components/ui/klapptext";
import { Meldung } from "@/components/ui/meldung";
import { Textbereich } from "@/components/ui/textbereich";
import { cn } from "@/lib/cn";
import { centZuEingabe, leseEuro } from "@/lib/geld";
import { formatiereCent } from "@/lib/kaufrechner/format";
import { ZUSTAENDE, ZUSTAND_TEXT, type Zustand } from "@/lib/sanierung/schaetzung";

export interface ZustandKarteDaten {
  bauteil: string;
  bezeichnung: string;
  bezugsgroesse: string;
  mengeEinheit: string;
  lebensdauer: string;
  richtwert: string;
  hinweis: string;
  zustand: Zustand;
  vorschlag: Zustand | null;
  erneuertJahr: number | null;
  mengeHundertstel: number | null;
  mengeVorbelegt: number;
  eigenerBetragCent: number | null;
  gemeinschaft: boolean | null;
  gemeinschaftWirksam: boolean;
  gemeinschaftVorgabe: boolean;
  notiz: string | null;
  version: number;
  spanne: { vonCent: number; bisCent: number; ansatzCent: number } | null;
  weg: boolean;
}


const menge = (h: number) => (h / 100).toLocaleString("de-DE", { maximumFractionDigits: 2 });
const leseMenge = (t: string): number | null => {
  const s = t.trim().replace(/\./g, "").replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : NaN;
};

export function ZustandKarte({ d, wohnobjektId, schreiben }: { d: ZustandKarteDaten; wohnobjektId: string; schreiben: boolean }) {
  const router = useRouter();
  const id = useId();
  const [offen, setOffen] = useState(false);
  const [zustand, setZustand] = useState<Zustand>(d.zustand);
  const [jahr, setJahr] = useState(d.erneuertJahr ? String(d.erneuertJahr) : "");
  const [mengeText, setMengeText] = useState(d.mengeHundertstel ? menge(d.mengeHundertstel) : "");
  const [betrag, setBetrag] = useState(d.eigenerBetragCent !== null ? centZuEingabe(d.eigenerBetragCent) : "");
  const [gemeinschaft, setGemeinschaft] = useState(d.gemeinschaft ?? d.gemeinschaftVorgabe);
  const [notiz, setNotiz] = useState(d.notiz ?? "");
  const [meldung, setMeldung] = useState<string | null>(null);
  const [laeuft, starte] = useTransition();

  const speichern = () => {
    const m = leseMenge(mengeText);
    const b = betrag.trim() ? leseEuro(betrag) : null;
    const j = jahr.trim() ? Number(jahr) : null;
    if (Number.isNaN(m)) return setMeldung("Bitte eine Menge größer 0 angeben, z. B. 75,5.");
    if (betrag.trim() && b === null) return setMeldung("Bitte einen Betrag wie 4.500 oder 4.500,00 angeben.");
    if (j !== null && (!Number.isInteger(j) || j < 1800 || j > 2200)) return setMeldung("Bitte ein Jahr wie 2015 angeben.");
    starte(async () => {
      const r = await setzeZustandAktion(wohnobjektId, d.bauteil, d.version, {
        zustand,
        erneuertJahr: j,
        mengeHundertstel: m,
        eigenerBetragCent: b,
        gemeinschaft: d.weg && gemeinschaft !== d.gemeinschaftVorgabe ? gemeinschaft : d.weg ? (d.gemeinschaft === null ? null : gemeinschaft) : null,
        notiz: notiz.trim() || null,
      });
      if (r.ok) {
        setMeldung(null);
        setOffen(false);
        router.refresh();
      } else setMeldung(r.meldung);
    });
  };

  return (
    <li className="rounded-xl border border-rand bg-flaeche p-3 shadow-karte" data-bauteil={d.bauteil}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {d.bezeichnung}
            <Abzeichen ton={ZUSTAND_TON[d.zustand]}>{ZUSTAND_TEXT[d.zustand]}</Abzeichen>
            {d.weg && d.gemeinschaftWirksam && <Abzeichen>Gemeinschaftseigentum</Abzeichen>}
          </p>
          <p className="text-xs text-gedaempft">
            {d.erneuertJahr ? `erneuert ${d.erneuertJahr} · ` : ""}
            {menge(d.mengeHundertstel ?? d.mengeVorbelegt)} {d.mengeEinheit}
            {d.mengeHundertstel === null ? " (vorbelegt)" : ""} · Richtwert {d.richtwert} {d.bezugsgroesse} · Lebensdauer {d.lebensdauer}
          </p>
          {d.vorschlag && d.vorschlag !== d.zustand && (
            <p className="text-xs text-gedaempft">
              Vorschlag aus dem Alter: <span className="font-medium">{ZUSTAND_TEXT[d.vorschlag]}</span> (nur Vorschlag)
            </p>
          )}
          {d.notiz && !offen && <Klapptext text={d.notiz} className="mt-1 text-xs" />}
        </div>
        <div className="flex items-center gap-3">
          {d.spanne && (
            <p className="text-right text-sm tabular-nums">
              <span className="font-semibold">{formatiereCent(d.spanne.ansatzCent)}</span>
              <span className="block text-xs text-gedaempft">
                {d.spanne.vonCent === d.spanne.bisCent ? "eigener Betrag" : `${formatiereCent(d.spanne.vonCent)} – ${formatiereCent(d.spanne.bisCent)}`}
              </span>
            </p>
          )}
          {schreiben && (
            <Button variante="sekundaer" groesse="klein" onClick={() => setOffen(!offen)} aria-expanded={offen} aria-controls={`${id}-form`}>
              {offen ? "Schließen" : "Bearbeiten"}
            </Button>
          )}
        </div>
      </div>
      {offen && (
        <div id={`${id}-form`} className="mt-3 flex flex-col gap-3 border-t border-rand pt-3">
          <div role="radiogroup" aria-label={`Zustand ${d.bezeichnung}`} className="flex flex-wrap gap-1.5">
            {ZUSTAENDE.map((z) => (
              <button
                key={z}
                type="button"
                role="radio"
                aria-checked={zustand === z}
                onClick={() => setZustand(z)}
                className={cn("min-h-10 rounded-full px-3 text-sm ring-1 ring-inset ring-rand", zustand === z ? "bg-akzent text-akzent-text ring-akzent" : "text-gedaempft hover:text-text")}
              >
                {ZUSTAND_TEXT[z]}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Formularfeld id={`${id}-jahr`} beschriftung="Letzte Erneuerung (Jahr)">
              <Eingabefeld id={`${id}-jahr`} inputMode="numeric" value={jahr} onChange={(e) => setJahr(e.target.value)} placeholder="z. B. 2012" />
            </Formularfeld>
            <Formularfeld id={`${id}-menge`} beschriftung={`Menge (${d.mengeEinheit})`} hinweis={`leer = ${menge(d.mengeVorbelegt)} (vorbelegt)`}>
              <Eingabefeld id={`${id}-menge`} inputMode="decimal" value={mengeText} onChange={(e) => setMengeText(e.target.value)} />
            </Formularfeld>
            <Formularfeld id={`${id}-betrag`} beschriftung="Eigener Betrag (€)" hinweis="z. B. aus einem Angebot; ersetzt die Schätzung">
              <Eingabefeld id={`${id}-betrag`} inputMode="decimal" value={betrag} onChange={(e) => setBetrag(e.target.value)} />
            </Formularfeld>
          </div>
          {d.weg && (
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" checked={gemeinschaft} onChange={(e) => setGemeinschaft(e.target.checked)} className="mt-0.5 size-4 accent-akzent" />
              <span>
                Gemeinschaftseigentum<span className="block text-xs text-gedaempft">zahlt die Gemeinschaft über Rücklage oder Sonderumlage; Vorgabe: {d.gemeinschaftVorgabe ? "ja" : "nein"}</span>
              </span>
            </label>
          )}
          <Formularfeld id={`${id}-notiz`} beschriftung="Notiz">
            <Textbereich id={`${id}-notiz`} value={notiz} onChange={(e) => setNotiz(e.target.value)} rows={2} />
          </Formularfeld>
          <p className="text-xs text-gedaempft">{d.hinweis}</p>
          {meldung && <Meldung>{meldung}</Meldung>}
          <div>
            <Button onClick={speichern} disabled={laeuft}>
              {laeuft ? "Speichert …" : "Speichern"}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
