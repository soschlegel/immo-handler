"use client";

import { Plus } from "lucide-react";
import { useId, useState } from "react";
import { legeZaehlerInAufnahmeAnAktion } from "@/app/(app)/uebergaben/aktionen";
import { ART_OPTIONEN } from "@/components/zaehler/felder";
import { Button } from "@/components/ui/button";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { Meldung } from "@/components/ui/meldung";
import { cn } from "@/lib/cn";
import { formatiereStand, istNiedriger, leseStand, verbrauch, ZAEHLER_ART_BEZEICHNUNG, type ZaehlerArt } from "@/lib/zaehler";
import { GROSS, GrosseEingabe, GrosserText, GrossesFeld, SchrittTitel } from "./aufnahme-teile";
import type { AufnahmeZaehler } from "./typen";

export type ZaehlerWerte = Record<string, { stand: string; notiz: string }>;

function ZaehlerAnlegen({ wohnungId, onAngelegt }: { wohnungId: string; onAngelegt: (z: AufnahmeZaehler) => void }) {
  const id = useId();
  const [offen, setOffen] = useState(false);
  const [art, setArt] = useState("STROM");
  const [nummer, setNummer] = useState("");
  const [lage, setLage] = useState("");
  const [fehler, setFehler] = useState<{ meldung: string; felder: Record<string, string> } | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  if (!offen) {
    return (
      <Button variante="sekundaer" className={cn(GROSS, "w-full")} onClick={() => setOffen(true)}>
        <Plus aria-hidden /> Zähler anlegen
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-rand bg-flaeche p-4">
      <p className="font-medium">Neuer Zähler in dieser Wohnung</p>
      {fehler && <Meldung>{fehler.meldung}</Meldung>}
      <GrossesFeld id={`${id}-art`} beschriftung="Art" fehler={fehler?.felder.art}>
        <select id={`${id}-art`} value={art} onChange={(e) => setArt(e.target.value)} className={cn(FELD_KLASSEN, GROSS)}>
          {ART_OPTIONEN.map((o) => (
            <option key={o.wert} value={o.wert}>
              {o.text}
            </option>
          ))}
        </select>
      </GrossesFeld>
      <GrossesFeld id={`${id}-nummer`} beschriftung="Zählernummer" fehler={fehler?.felder.nummer}>
        <GrosseEingabe id={`${id}-nummer`} value={nummer} onChange={(e) => setNummer(e.target.value)} autoComplete="off" />
      </GrossesFeld>
      <GrossesFeld id={`${id}-lage`} beschriftung="Lage (optional)">
        <GrosseEingabe id={`${id}-lage`} value={lage} onChange={(e) => setLage(e.target.value)} placeholder="z. B. Bad, Keller" />
      </GrossesFeld>
      <div className="flex gap-2">
        <Button variante="sekundaer" className={cn(GROSS, "flex-1")} onClick={() => setOffen(false)} disabled={laeuft}>
          Abbrechen
        </Button>
        <Button
          className={cn(GROSS, "flex-1")}
          disabled={laeuft}
          onClick={async () => {
            setLaeuft(true);
            const r = await legeZaehlerInAufnahmeAnAktion(wohnungId, { art, nummer, lage }).catch(() => null);
            setLaeuft(false);
            if (!r) return setFehler({ meldung: "Keine Verbindung. Bitte erneut versuchen.", felder: {} });
            if (!r.ok) return setFehler({ meldung: r.meldung, felder: r.feldFehler ?? {} });
            const z = r.wert!;
            onAngelegt({ ...z, artText: ZAEHLER_ART_BEZEICHNUNG[z.art as ZaehlerArt], letzter: null });
            setFehler(null);
            setNummer("");
            setLage("");
            setOffen(false);
          }}
        >
          {laeuft ? "Bitte warten …" : "Anlegen"}
        </Button>
      </div>
    </div>
  );
}

/** Schritt „Zähler“: je Zähler der Wohnung ein Feld, letzter Stand als Hinweis; Notiz, wenn niedriger als zuvor. */
export function SchrittZaehler({
  zaehler,
  werte,
  setWerte,
  keineZaehler,
  setKeineZaehler,
  feldFehler,
  wohnungId,
  onZaehlerAngelegt,
}: {
  zaehler: AufnahmeZaehler[];
  werte: ZaehlerWerte;
  setWerte: (f: (w: ZaehlerWerte) => ZaehlerWerte) => void;
  keineZaehler: boolean;
  setKeineZaehler: (v: boolean) => void;
  feldFehler: Record<string, string>;
  wohnungId: string;
  onZaehlerAngelegt: (z: AufnahmeZaehler) => void;
}) {
  const id = useId();
  return (
    <div>
      <SchrittTitel titel="Zählerstände" text="Stände ablesen und eintragen. Leere Felder werden nicht übernommen." />
      <div className="flex flex-col gap-4">
        {zaehler.map((z, i) => {
          const w = werte[z.id] ?? { stand: "", notiz: "" };
          const gelesen = leseStand(w.stand);
          const niedriger = !!(gelesen && z.letzter && istNiedriger(gelesen, z.letzter.stand));
          const diff = gelesen && z.letzter && !niedriger ? verbrauch(z.letzter.stand, gelesen) : null;
          const setze = (teil: Partial<{ stand: string; notiz: string }>) => setWerte((alt) => ({ ...alt, [z.id]: { ...w, ...teil } }));
          return (
            <div key={z.id} className="rounded-xl border border-rand bg-flaeche p-4">
              <GrossesFeld
                id={`${id}-${z.id}`}
                beschriftung={
                  <span>
                    {z.artText} · <span className="break-all">{z.nummer}</span>
                    {z.lage && <span className="font-normal text-gedaempft"> ({z.lage})</span>}
                  </span>
                }
                hinweis={
                  z.letzter
                    ? `Zuletzt ${formatiereStand(z.letzter.stand)} ${z.einheit} am ${z.letzter.datum}${diff ? ` · Verbrauch seitdem ${formatiereStand(diff)} ${z.einheit}` : ""}`
                    : "Noch kein früherer Stand."
                }
                fehler={feldFehler[`zaehlerangaben.${i}.stand`] ?? feldFehler[`zaehlerangaben.${i}.zaehlerId`]}
              >
                <div className="flex items-center gap-2">
                  <GrosseEingabe
                    id={`${id}-${z.id}`}
                    inputMode="decimal"
                    autoComplete="off"
                    disabled={keineZaehler}
                    value={w.stand}
                    onChange={(e) => setze({ stand: e.target.value })}
                    placeholder="Stand"
                    className="text-lg tabular-nums"
                  />
                  <span className="shrink-0 text-sm text-gedaempft">{z.einheit}</span>
                </div>
              </GrossesFeld>
              {(niedriger || w.notiz || feldFehler[`zaehlerangaben.${i}.notiz`]) && (
                <GrossesFeld
                  id={`${id}-${z.id}-notiz`}
                  className="mt-3"
                  beschriftung={niedriger ? "Notiz (Pflicht: Stand niedriger als zuvor)" : "Notiz"}
                  hinweis={niedriger ? "z. B. Zählertausch oder Überlauf" : undefined}
                  fehler={feldFehler[`zaehlerangaben.${i}.notiz`]}
                >
                  <GrosserText id={`${id}-${z.id}-notiz`} value={w.notiz} onChange={(e) => setze({ notiz: e.target.value })} rows={2} />
                </GrossesFeld>
              )}
            </div>
          );
        })}
        {zaehler.length === 0 && <p className="text-sm text-gedaempft">Für diese Wohnung ist noch kein Zähler angelegt.</p>}
        <ZaehlerAnlegen wohnungId={wohnungId} onAngelegt={onZaehlerAngelegt} />
        <label className="flex min-h-12 items-center gap-3 rounded-xl border border-rand bg-flaeche px-4 text-base">
          <input type="checkbox" className="size-5 accent-akzent" checked={keineZaehler} onChange={(e) => setKeineZaehler(e.target.checked)} />
          Keine Zähler in dieser Wohnung
        </label>
      </div>
    </div>
  );
}
