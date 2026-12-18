# Änderungsprotokoll

Alle nennenswerten Änderungen, neueste zuerst.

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
