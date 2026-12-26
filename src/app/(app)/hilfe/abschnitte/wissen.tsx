// Hilfe-Abschnitt „Wissen“ (Paket „wissen“; Liste und Reihenfolge: ./index.ts).

import { Verweis } from "@/components/ui/verweis";
import type { HilfeAbschnitt } from "./typ";

export const WissenAbschnitt: HilfeAbschnitt = {
  id: "wissen",
  gruppe: "erste-schritte",
  titel: "Wissen: Fachartikel und eigene Notizen",
  kurz: "Rechtslage und Abläufe beim Vermieten nachlesen und eigene Notizen dazu festhalten, etwa örtliche Tabellen.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Die Hilfe erklärt die Bedienung der App. Unter <Verweis imText href="/wissen">Wissen</Verweis> steht das Fachliche: kurze Artikel zu Leistungsbeziehern
        und Wohngeld, Vertrag und Kündigung, Mieterhöhung, Nebenkosten und Kaution. Jeder Artikel nennt seinen Stand und am Ende die Quellen mit dem Tag, an dem
        sie gelesen wurden. Er ist eine Einordnung, keine Rechtsberatung; prüfen Sie bei wichtigen Schritten den aktuellen Gesetzestext.
      </p>
      <p>
        <strong>Eigene Notizen.</strong> Was nur bei Ihnen gilt – das zuständige Amt, örtliche Obergrenzen, die Verordnung Ihres Landes –, schreiben Sie als Notiz
        unter den Artikel oder ohne Artikel unter „Sonstige Notizen“. Mit <strong>Gilt bis / prüfen am</strong> erscheint nach diesem Tag ein Hinweis am Artikel;
        eine Erinnerung gibt es dafür nicht. Internetadressen werden zu Links. Tragen Sie dort nichts zu einzelnen Mietern ein: Alle Personen der Verwaltung
        lesen die Notizen, auch mit eingeschränktem Zugriff.
      </p>
      <p>
        Anlegen, ändern und löschen können Bearbeiter und Administratoren mit uneingeschränktem Zugriff. Updates der App ändern Ihre Notizen nicht; entfällt ein
        Artikel, stehen sie unter „Sonstige Notizen“. Die <Verweis imText href="#suche">Suche</Verweis> findet Artikel und Notizen. Mieter sehen den Bereich nicht, und
        in der Ansicht „Eigenheim“ fehlt er im Menü.
      </p>
    </>
  ),
};
