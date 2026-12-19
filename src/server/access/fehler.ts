// Fehlerklassen für Zugriffsfälle. Dienste werfen sie, Route-Handler setzen sie über `antwort.ts` um.

export class ZugriffsFehler extends Error {
  constructor(
    message: string,
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** 401: nicht angemeldet bzw. kein gültiger Key. */
export class NichtAngemeldetFehler extends ZugriffsFehler {
  constructor(message = "Nicht angemeldet.") {
    super(message, 401);
  }
}

/** 403: angemeldet, aber zu wenig Recht. */
export class VerbotenFehler extends ZugriffsFehler {
  constructor(message = "Dafür fehlt die Berechtigung.") {
    super(message, 403);
  }
}

/** 404: Objekt unbekannt (oder bewusst nicht offengelegt). */
export class NichtGefundenFehler extends ZugriffsFehler {
  constructor(message = "Nicht gefunden.") {
    super(message, 404);
  }
}

/** 409: `baseVersion` passt nicht zur gespeicherten Version – jemand anderes hat inzwischen geändert. */
export class KonfliktFehler extends ZugriffsFehler {
  constructor(message = "Wurde inzwischen geändert. Bitte die Seite neu laden und die Änderung wiederholen.") {
    super(message, 409);
  }
}

/** 400: ungültige Eingabe, mit Meldungen je Feld (Schlüssel = Feldname, bei Listen „mieter.0.name“). */
export class EingabeFehler extends ZugriffsFehler {
  constructor(
    readonly feldFehler: Record<string, string>,
    message = "Bitte die markierten Felder prüfen.",
  ) {
    super(message, 400);
  }
}

/** 422: Eingabe an sich gültig, verstößt aber gegen eine Fachregel (Überschneidung, Löschsperre). */
export class RegelFehler extends ZugriffsFehler {
  constructor(
    message: string,
    readonly feld?: string,
  ) {
    super(message, 422);
  }
}

/** 429: zu viele Anfragen mit einem API-Key; `wartenSekunden` geht als `Retry-After` zurück. */
export class ZuVieleAnfragenFehler extends ZugriffsFehler {
  constructor(
    readonly wartenSekunden: number,
    message = "Zu viele Anfragen. Bitte kurz warten.",
  ) {
    super(message, 429);
  }
}

/** 413: Anfrage zu groß (z. B. Upload über die REST-API). */
export class AnfrageZuGrossFehler extends ZugriffsFehler {
  constructor(message = "Die Anfrage ist zu groß.") {
    super(message, 413);
  }
}