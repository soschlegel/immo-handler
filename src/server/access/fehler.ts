// Fehlerklassen für Zugriffsfälle. Dienste werfen sie, Route-Handler setzen sie über `antwort.ts` um.

export class ZugriffsFehler extends Error {
  constructor(
    message: string,
    readonly status: 401 | 403 | 404,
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
