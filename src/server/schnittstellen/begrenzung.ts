// Einfache Anfrage-Begrenzung je Key im Speicher (feste Minutenfenster). Bei mehreren Instanzen
// gilt die Grenze je Instanz; für eine Instanz mit wenigen Nutzern reicht das.

export const ANFRAGEN_JE_MINUTE = 120;
const FENSTER_MS = 60_000;

export type BegrenzungsErgebnis = { erlaubt: true } | { erlaubt: false; wartenSekunden: number };

export class Begrenzung {
  private readonly fenster = new Map<string, { start: number; anzahl: number }>();

  constructor(
    private readonly grenze = ANFRAGEN_JE_MINUTE,
    private readonly fensterMs = FENSTER_MS,
  ) {}

  pruefe(schluessel: string, jetzt: number = Date.now()): BegrenzungsErgebnis {
    if (this.fenster.size > 10_000) this.aufraeumen(jetzt);
    let f = this.fenster.get(schluessel);
    if (!f || jetzt - f.start >= this.fensterMs) {
      f = { start: jetzt, anzahl: 0 };
      this.fenster.set(schluessel, f);
    }
    if (f.anzahl >= this.grenze) {
      return { erlaubt: false, wartenSekunden: Math.max(1, Math.ceil((f.start + this.fensterMs - jetzt) / 1000)) };
    }
    f.anzahl += 1;
    return { erlaubt: true };
  }

  /** true, wenn die Grenze im laufenden Fenster schon erreicht ist (ohne mitzuzählen). */
  istErschoepft(schluessel: string, jetzt: number = Date.now()): boolean {
    const f = this.fenster.get(schluessel);
    return !!f && jetzt - f.start < this.fensterMs && f.anzahl >= this.grenze;
  }

  /** Vergisst alle Zähler (für Tests). */
  leeren(): void {
    this.fenster.clear();
  }

  private aufraeumen(jetzt: number) {
    for (const [k, f] of this.fenster) if (jetzt - f.start >= this.fensterMs) this.fenster.delete(k);
  }
}

const globalFuerBegrenzung = globalThis as unknown as { immoBegrenzung?: Begrenzung };

/** Gemeinsame Begrenzung des Prozesses (überlebt Hot Reload in der Entwicklung). */
export const keyBegrenzung = (globalFuerBegrenzung.immoBegrenzung ??= new Begrenzung());
