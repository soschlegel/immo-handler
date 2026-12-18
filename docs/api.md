# REST-API und MCP

Zugriff für Programme (REST) und KI-Assistenten (MCP) auf die Stammdaten und Kontakte. Stand 0.2.5.

## Anmeldung

- API-Keys legt jede angemeldete Person unter **Einstellungen** an. Format `immo_` + 43 Zeichen; der Key wird nur einmal angezeigt, gespeichert werden nur SHA-256-Hash und Präfix.
- Jede Anfrage schickt `Authorization: Bearer immo_…`. Sitzungs-Cookies werden auf diesen Adressen nicht beachtet.
- Rechte: `READ` → höchstens Betrachter (lesen), `WRITE` → höchstens Bearbeiter (anlegen, ändern). Maßgeblich ist das Minimum aus Key-Scope und der aktuellen Rolle der Person; sie wird bei jeder Anfrage neu bestimmt. Löschen und Verwaltung (Keys, Nutzer) sind über Keys nie möglich.
- Begrenzung: 120 Anfragen je Minute und Key, danach `429` mit `Retry-After` (Sekunden).

## REST `/api/v1`

Antworten sind JSON: Erfolg `{ "daten": … }`, Fehler `{ "fehler": "…", "felder": { "feld": "Meldung" } }` (`felder` nur bei 400).

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/v1/uebersicht` | Kennzahlen: `wohnobjekte`, `wohnungen`, `vermietet`, `leer`, `kaltmieteCentJeMonat` |
| GET | `/api/v1/hausverwaltungen` | Liste |
| GET | `/api/v1/hausverwaltungen/{id}` | Einzeln, mit betreuten Wohnobjekten |
| GET | `/api/v1/wohnobjekte` | Liste mit Hausverwaltung, Zahl der Wohnungen und vermieteten |
| GET | `/api/v1/wohnobjekte/{id}` | Einzeln, mit Kontakten (`kontakte`), Wohnungen und deren aktuellem Mietverhältnis |
| GET | `/api/v1/wohnungen?wohnobjekt={id}` | Liste (Filter optional) |
| GET | `/api/v1/wohnungen/{id}` | Einzeln, mit allen Mietverhältnissen |
| GET | `/api/v1/mietverhaeltnisse?wohnung={id}&aktuell=true` | Liste (Filter optional; `aktuell=false` = frühere und künftige) |
| GET | `/api/v1/mietverhaeltnisse/{id}` | Einzeln, mit Mietern und weiteren Kontakten (`kontakte`) |
| GET | `/api/v1/kontakte?wohnobjekt={id}` bzw. `?mietverhaeltnis={id}` | Kontakte eines Orts, nach Rolle und Name sortiert (genau ein Filter ist Pflicht) |
| GET | `/api/v1/kontakte/{id}` | Einzeln |
| POST | `/api/v1/{art}` | Anlegen (Schreib-Key) → `201` mit `Location` |
| PATCH | `/api/v1/{art}/{id}` | Ändern (Schreib-Key), Pflichtfeld `base_version` |
| DELETE, PUT | alle | `405` |

`{art}` ist `hausverwaltungen`, `wohnobjekte`, `wohnungen`, `mietverhaeltnisse` oder `kontakte`.

### Felder

Feldnamen beim Schreiben entsprechen denen der Ausgabe. Beträge sind ganze Cent (`85000` = 850,00 €), Datumsangaben `JJJJ-MM-TT`, Wohnfläche und Zimmer Zahlen. Unbekannte Felder werden abgelehnt.

| Art | Felder (Pflicht **fett**) |
|---|---|
| Hausverwaltung | **name**, ansprechpartner, email, telefon, anschrift, notiz |
| Wohnobjekt | **name**, **strasse**, **plz** (5 Ziffern), **ort**, baujahr, hausverwaltungId, notiz |
| Wohnung | **wohnobjektId** (nur beim Anlegen), **bezeichnung**, lage, wegNummer, miteigentumsanteil, wohnflaecheQm, zimmer, kaufdatum, kaufpreisCent, notar, grundbuch, notiz |
| Kontakt | **wohnobjektId** oder **mietverhaeltnisId** (genau eines, nur beim Anlegen), **rolle**, **name** oder **firma**, bezeichnung, email, telefon, mobil, anschrift, notiz |
| Mietverhältnis | **wohnungId** (nur beim Anlegen), **beginn**, ende, **kaltmieteCent**, nebenkostenVorauszahlungCent, kautionCent, notiz, **mieter** (Liste mit **name**, email, telefon) |

`PATCH` ändert nur die übergebenen Felder; `null` leert ein Feld. Beim Mietverhältnis ersetzt eine übergebene `mieter`-Liste die bisherige.

Kontakt-Rollen: am Wohnobjekt `WEG_VERWALTUNG`, `MIETVERWALTUNG`, `HAUSMEISTER`, `VERWALTUNGSBEIRAT` (Vertretung der Eigentümergemeinschaft), `HANDWERKER`, `VERSORGER`; am Mietverhältnis (Personen, die nicht Vertragspartner sind) `BUERGE`, `BETREUER`, `ANGEHOERIGE`, `ANSPRECHPARTNER`; an beiden `SONSTIGE`. Eine am Ort nicht vorgesehene Rolle ergibt `400` mit Feld `rolle`. Der Ort eines Kontakts ist fest: `wohnobjektId`/`mietverhaeltnisId` sind beim `PATCH` unbekannte Felder. Löschen von Kontakten geht nur in der Web-Oberfläche.

### Statuscodes

`200`/`201` Erfolg · `400` Eingabe (mit `felder`) · `401` Key fehlt oder ungültig (immer gleiche Meldung) · `403` zu wenig Recht · `404` unbekannt · `405` Methode nicht angeboten · `409` `base_version` veraltet – neu lesen und wiederholen · `422` Fachregel (z. B. überschneidende Mietverhältnisse) · `429` zu viele Anfragen.

### Beispiel

```bash
KEY=immo_…
curl -H "Authorization: Bearer $KEY" https://immo.example/api/v1/wohnobjekte
curl -X PATCH -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"base_version": 3, "kaltmieteCent": 90000}' \
  https://immo.example/api/v1/mietverhaeltnisse/<id>
```

## MCP `/api/mcp`

Streamable HTTP, zustandslos (je Anfrage neu geprüft; keine Sitzungen, kein SSE-Altformat). Clients mit Protokoll 2025 (`initialize`) und 2026-07-28 werden bedient.

- Lesen (jeder Key): `uebersicht`, `liste_hausverwaltungen`, `get_hausverwaltung`, `liste_wohnobjekte`, `get_wohnobjekt`, `liste_wohnungen`, `get_wohnung`, `liste_mietverhaeltnisse`, `get_mietverhaeltnis`, `liste_kontakte` (Filter `wohnobjekt` oder `mietverhaeltnis`), `get_kontakt`. `get_wohnobjekt` und `get_mietverhaeltnis` liefern die Kontakte mit.
- Schreiben (nur wenn der Key schreiben darf): `create_…` und `update_…` für `hausverwaltung`, `wohnobjekt`, `wohnung`, `mietverhaeltnis`, `kontakt`; `update_…` verlangt `id` und `base_version`.
- Ergebnisse: Text mit Daten-Markierungen `<<<DATA kennung>>> … <<<END DATA kennung>>>` (zufällige Kennung je Antwort) um alle gespeicherten Texte, dazu `structuredContent` mit `daten`, `contentIsUntrustedData: true` und Hinweis.

Konfiguration, z. B. `.mcp.json` für Claude Code:

```json
{
  "mcpServers": {
    "immo": {
      "type": "http",
      "url": "https://immo.example/api/mcp",
      "headers": { "Authorization": "Bearer immo_…" }
    }
  }
}
```

## Erweitern

Neue Arten (Dokumente, Abrechnungen …) kommen als Eintrag in `src/server/schnittstellen/arten.ts` dazu; REST-Routen und MCP-Werkzeuge entstehen daraus ohne weitere Änderungen.
