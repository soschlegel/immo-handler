"use client";

// Vorschlag „Aufgabe Wohnungsgeberbestätigung ausstellen“ beim Anlegen eines Mietverhältnisses (Paket „interessenten“): erscheint,
// solange die Frist von zwei Wochen nach dem Mietbeginn nicht vorbei ist; abwählbar. Ohne Anzeige schickt er nichts mit.

import { useFeldWert } from "@/components/formular/feld-wert";
import { formatiereDatum, heute as heuteBerechnen, leseDatum } from "@/lib/datum";
import { wgbAufgabeVorschlagen, wgbFrist } from "@/lib/wohnungsgeber/regeln";

export function EinzugAufgabe() {
  const [ref, beginnText] = useFeldWert<HTMLDivElement>("beginn");
  const beginn = beginnText ? leseDatum(beginnText) : null;
  return (
    <div ref={ref} className="empty:hidden">
      {beginn && wgbAufgabeVorschlagen("WOHNUNG", beginn, heuteBerechnen()) && (
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" name="wgbAufgabe" value="ja" defaultChecked className="mt-0.5 size-4 shrink-0 accent-akzent" />
          <span>
            <span className="font-medium">Aufgabe „Wohnungsgeberbestätigung ausstellen“ anlegen</span>
            <span className="mt-0.5 block text-xs text-gedaempft">Fällig am {formatiereDatum(wgbFrist(beginn))}: Der Einzug ist innerhalb von zwei Wochen zu bestätigen (§ 19 BMG).</span>
          </span>
        </label>
      )}
    </div>
  );
}
