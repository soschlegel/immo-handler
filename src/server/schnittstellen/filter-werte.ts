// Filterwerte für REST und MCP gleich prüfen (Paket „pflege3“): Texte und Ids getrimmt und nicht leer, Wahrheitswerte
// (REST auch „true/false/1/0“), Zahlen ganz und ≥ 0 (höchstens neun Stellen); Meldungen auf Deutsch.

import { EingabeFehler } from "@/server/access/fehler";
import type { Filter, FilterDef } from "./arten";

/** Prüft einen Wert nach seiner Definition; liefert den Wert oder eine Meldung. */
export function pruefeFilterWert(def: FilterDef, wert: unknown): { wert: string | boolean | number } | { fehler: string } {
  if (def.typ === "boolean") {
    if (typeof wert === "boolean") return { wert };
    if (typeof wert === "string" && ["true", "false", "1", "0"].includes(wert.trim())) return { wert: wert.trim() === "true" || wert.trim() === "1" };
    return { fehler: "Bitte true oder false angeben." };
  }
  if (def.typ === "zahl") {
    if (typeof wert === "number" && Number.isInteger(wert) && wert >= 0 && wert <= 999_999_999) return { wert };
    if (typeof wert === "string" && /^\d{1,9}$/.test(wert.trim())) return { wert: Number(wert.trim()) };
    return { fehler: "Bitte eine ganze Zahl ≥ 0 angeben." };
  }
  if (typeof wert === "string" && wert.trim()) return { wert: wert.trim() };
  return { fehler: def.typ === "id" ? "Bitte eine Id angeben." : "Bitte einen Wert angeben." };
}

/** Prüft alle Werte; Unbekanntes ist ein Fehler, `undefined` gilt als nicht angegeben. */
export function leseFilterWerte(defs: FilterDef[], eingabe: Iterable<[string, unknown]>): Filter {
  const filter: Filter = {};
  const fehler: Record<string, string> = {};
  for (const [name, wert] of eingabe) {
    if (wert === undefined) continue;
    const def = defs.find((f) => f.name === name);
    if (!def) {
      fehler[name] = "Unbekannter Filter.";
      continue;
    }
    const r = pruefeFilterWert(def, wert);
    if ("fehler" in r) fehler[name] = r.fehler;
    else filter[name] = r.wert;
  }
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler);
  return filter;
}
