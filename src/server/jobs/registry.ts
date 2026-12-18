// Job-Arten als Registry (Typ → Funktion). Spätere Pakete (z. B. Gmail) melden hier eigene Arten an.

export interface AbgeholterJob {
  id: string;
  typ: string;
  nutzlast: unknown;
  versuche: number;
  erstelltAm: Date;
}

export interface JobArt {
  /** Führt den Job aus. Wirft bei Fehlern; `EndgueltigerFehler` beendet ohne weitere Versuche. */
  ausfuehren(job: AbgeholterJob): Promise<void>;
  /** Wird aufgerufen, wenn der Job endgültig gescheitert ist (z. B. Status am Objekt setzen). */
  endgueltigGescheitert?(job: AbgeholterJob, meldung: string): Promise<void>;
}

/** Fehler, bei dem eine Wiederholung nichts bringt (Datei fehlt, Schlüssel fehlt, ungültige Antwort). */
export class EndgueltigerFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EndgueltigerFehler";
  }
}

/**
 * Gegenstelle vorübergehend nicht erreichbar (Netz, Zeitlimit, 5xx, 429): Der Job wird zurückgestellt,
 * ohne einen Versuch zu verbrauchen – höchstens bis 24 h nach dem Anlegen, danach endgültig FEHLER.
 */
export class ZurueckstellenFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ZurueckstellenFehler";
  }
}

const arten = new Map<string, JobArt>();

export function registriereJobArt(typ: string, art: JobArt): void {
  arten.set(typ, art);
}

export function jobArt(typ: string): JobArt | undefined {
  return arten.get(typ);
}
