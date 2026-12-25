"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { ergebnis, fuehreAus } from "@/server/aktion";
import { speicherePersoenliches } from "@/server/dienste/persoenlich";

// Persönliche Einstellungen (Paket „ansicht“). Rechte prüft der Dienst: nur die eigene Person, nur Web-Sitzung.

export async function setzeAnsichtAktion(ansicht: string): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => speicherePersoenliches(akteur, { ansicht })));
}

export async function setzeZuschnittVorschlagenAktion(an: boolean): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => speicherePersoenliches(akteur, { zuschnittVorschlagen: an ? "ja" : "nein" })));
}
