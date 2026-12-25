// Gleichzeitige teure Arbeiten je Prozess begrenzen (Paket „sicher“): Sammel-PDF und ZIP-Export der Jahresmappe, TIFF-
// Vorschau. Kein Warten in einer Schlange: Ist kein Platz frei, kommt sofort 429 mit Retry-After und verständlicher
// Meldung – so stauen sich keine Anfragen (und kein Speicher) an, während schon zwei große Exporte laufen.

import { ZuVieleAnfragenFehler } from "@/server/access/fehler";

export class Plaetze {
  private belegt = 0;

  constructor(
    readonly anzahl: number,
    private readonly meldung: string,
    private readonly wartenSekunden = 30,
  ) {}

  get frei(): number {
    return this.anzahl - this.belegt;
  }

  /** Belegt einen Platz und liefert die Freigabe (mehrfaches Aufrufen gibt nur einmal frei); voll → 429. */
  belege(): () => void {
    if (this.belegt >= this.anzahl) throw new ZuVieleAnfragenFehler(this.wartenSekunden, this.meldung);
    this.belegt += 1;
    let frei = false;
    return () => {
      if (frei) return;
      frei = true;
      this.belegt -= 1;
    };
  }

  /** Führt `arbeit` mit einem Platz aus und gibt ihn danach in jedem Fall frei. */
  async mit<T>(arbeit: () => Promise<T>): Promise<T> {
    const freigeben = this.belege();
    try {
      return await arbeit();
    } finally {
      freigeben();
    }
  }
}

/** Gibt den Platz frei, sobald der Strom zu Ende gelesen, abgebrochen oder fehlgeschlagen ist. */
export function strom<T>(quelle: ReadableStream<T>, freigeben: () => void): ReadableStream<T> {
  const leser = quelle.getReader();
  return new ReadableStream<T>({
    async pull(c) {
      try {
        const { done, value } = await leser.read();
        if (done) {
          freigeben();
          c.close();
        } else c.enqueue(value);
      } catch (fehler) {
        freigeben();
        c.error(fehler);
      }
    },
    async cancel(grund) {
      freigeben();
      await leser.cancel(grund);
    },
  });
}

const globalFuerPlaetze = globalThis as unknown as { immoPlaetze?: { export: Plaetze; vorschau: Plaetze; fotos: Plaetze; meldungen: Plaetze; interessenten: Plaetze } };

/** Höchstens 2 Exporte (Sammel-PDF, ZIP), 4 TIFF-Vorschauen und 2 Foto-PDFs (Paket „fotos“) gleichzeitig je Prozess. */
export const plaetze = (globalFuerPlaetze.immoPlaetze ??= {
  export: new Plaetze(2, "Gerade laufen schon zwei Exporte. Bitte in einer halben Minute erneut versuchen."),
  vorschau: new Plaetze(4, "Gerade werden viele Vorschauen erzeugt. Bitte gleich erneut versuchen.", 5),
  fotos: new Plaetze(2, "Gerade werden schon andere Fotos zu PDFs zusammengefügt. Bitte gleich erneut versuchen.", 10),
  // Paket „schaeden“: eigene Plätze für Fotos aus dem Mieterbereich, damit sie die Verwaltung nie blockieren
  meldungen: new Plaetze(2, "Gerade werden schon andere Fotos verarbeitet. Bitte gleich erneut versuchen.", 10),
  // Paket „interessenten“: eigene Plätze für Unterlagen aus den öffentlichen Formularen
  interessenten: new Plaetze(2, "Gerade werden schon andere Dateien geprüft. Bitte gleich erneut versuchen.", 10),
});
