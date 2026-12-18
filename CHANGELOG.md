# Änderungsprotokoll

Alle nennenswerten Änderungen, neueste zuerst.

## 0.2.1 – 18.12.2026

Stammdaten: Der Bestand lässt sich vollständig erfassen.

### Neu

- Hausverwaltungen: Liste, Anlegen, Detailseite mit Kontaktdaten und betreuten Wohnobjekten.
- Wohnobjekte: Karten mit Adresse, Hausverwaltung und Zahl der vermieteten und leeren Wohnungen; Detailseite mit Wohnungen, aktuellem Mieter und Miete.
- Wohnungen: Reiter Überblick, Kauf (Kaufdatum, Kaufpreis, Notar, Grundbuch) und Mietverhältnisse als Zeitstrahl mit sichtbarem Leerstand.
- Mietverhältnisse mit mehreren Mietern (E-Mail, Telefon), Kaltmiete, Nebenkosten-Vorauszahlung und Kaution; Bearbeiten und Beenden. Überschneidende Zeiträume werden abgelehnt.
- Übersicht mit echten Kennzahlen: Wohnobjekte, Wohnungen, vermietet/leer, Kaltmiete im Monat.
- Beträge in Euro im deutschen Format („1.234,56“), Datumsangaben als TT.MM.JJJJ.
- Gleichzeitige Änderungen werden erkannt („Wurde inzwischen geändert“); Löschen nur für Administratoren und nur, wenn nichts mehr daran hängt.
- Hilfe: Abschnitt „Bestand erfassen“.

### Geändert

- Bereiche, die noch entstehen, zeigen „Folgt in einer späteren Version“ statt interner Paketnummern.

## 0.2.0 – 18.12.2026

Neuaufbau als Paket 0 „Fundament“. Der bisherige Stand (Express-Backend, Vite-Frontend, Passwort-Anmeldung) ist entfernt.

### Neu

- Anmeldung mit GitHub oder Google; nur freigeschaltete, beim Anbieter bestätigte E-Mail-Adressen.
- Rollen Betrachter, Bearbeiter und Administrator; die Rolle wird bei jeder Anmeldung abgeglichen.
- Neue Oberfläche mit Seitenleiste, mobilem Menü sowie hellem und dunklem Erscheinungsbild.
- Seiten Übersicht und Hilfe; die übrigen Bereiche sind vorbereitet und folgen in den nächsten Paketen.
- Vollständiges Datenmodell für Wohnobjekte, Wohnungen, Mietverhältnisse, Abrechnungen, Dokumente und E-Mails.
- Änderungsprotokoll aller schreibenden Aktionen (AuditLog).
- Healthcheck unter `/api/health` und Betrieb als Docker-Stack.
