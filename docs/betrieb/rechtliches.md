# Datenschutz, Nutzungsbedingungen und Impressum

Die App bringt drei öffentliche Seiten mit, die ohne Anmeldung erreichbar sind (ab 0.2.21):

| Seite | Adresse |
|---|---|
| Datenschutzerklärung | `<AUTH_URL>/datenschutz` |
| Nutzungsbedingungen | `<AUTH_URL>/nutzungsbedingungen` |
| Impressum | `<AUTH_URL>/impressum` |

## Google-Zustimmungsbildschirm

Google verlangt für den OAuth-Zustimmungsbildschirm (Anmeldung mit Google, „Gmail verbinden“) Links zur
Datenschutzerklärung und zu den Nutzungsbedingungen: In der Google Cloud Console unter **OAuth-Zustimmungsbildschirm ›
Branding** bei „Link zur Datenschutzerklärung“ `<AUTH_URL>/datenschutz` und bei „Link zu den Nutzungsbedingungen“
`<AUTH_URL>/nutzungsbedingungen` eintragen (öffentliche Adresse, also mit `https://`). Die Startseite der App ist
`<AUTH_URL>`. Die Seiten sind für Suchmaschinen gesperrt (`noindex`, `robots.txt`), für Menschen und Googles Prüfer
aber ohne Anmeldung lesbar.

## Angaben zum Betreiber

Betreiber sind die Vermieter-Angaben **für alle Wohnobjekte** unter **Einstellungen › Allgemein › Vermieter** (nur
Administratoren): Name, Anschrift, vertreten durch, E-Mail, Telefon – die Bankverbindung erscheint nie. Die Angaben
liegen nur in der Datenbank, nicht im Repository und nicht in Umgebungsvariablen. Ohne Angaben steht im Impressum
„Die Angaben zum Betreiber wurden noch nicht hinterlegt“; für ein vollständiges Impressum auch die E-Mail-Adresse
eintragen.

## Was die Texte sagen

Die Texte beschreiben, was diese Installation tut, und passen sich an: eingerichtete Anmeldewege, ob Gmail verbunden
ist (oder früher abgerufene E-Mails gespeichert sind) und ob eine KI wirksam ist (nur die Art: fremder Dienst oder
eigenes Netz). Wer etwas anderes betreibt als die App selbst (zum Beispiel Protokolle im Reverse Proxy, eine eigene
Sicherung des Hosts mit langer Aufbewahrung), prüft, ob die Texte dazu passen.

**Keine Rechtsberatung.** Die Texte sind ein sorgfältiger Ausgangspunkt, ersetzen aber keine rechtliche Prüfung. Für
ihre Richtigkeit auf der eigenen Installation ist der Betreiber verantwortlich.
