// Hilfe-Abschnitt „Datenschutz, Nutzungsbedingungen und Impressum“ (Liste und Reihenfolge: ./index.ts).

import Link from "next/link";
import type { HilfeAbschnitt } from "./typ";

const LINK = "underline underline-offset-4 hover:text-akzent";

export const Rechtliches: HilfeAbschnitt = {
  id: "rechtliches",
  gruppe: "einrichtung",
  titel: "Datenschutz, Nutzungsbedingungen und Impressum",
  kurz: "Öffentliche Seiten ohne Anmeldung; Angaben zum Betreiber kommen aus Einstellungen › Allgemein › Vermieter.",
  klasse: "space-y-3 text-sm leading-relaxed",
  inhalt: (
    <>
      <p>
        Drei Seiten sind ohne Anmeldung erreichbar:{" "}
        <Link href="/datenschutz" className={LINK}>
          Datenschutz
        </Link>
        ,{" "}
        <Link href="/nutzungsbedingungen" className={LINK}>
          Nutzungsbedingungen
        </Link>{" "}
        und{" "}
        <Link href="/impressum" className={LINK}>
          Impressum
        </Link>
        . Verlinkt sind sie auf der Anmeldeseite, unten in der Seitenleiste und im Mieter-Bereich. Suchmaschinen werden
        gebeten, sie nicht aufzunehmen.
      </p>
      <p>
        Die Texte beschreiben, was diese Installation tatsächlich tut, und passen sich dem Stand an: welche Anmeldewege
        eingerichtet sind, ob Gmail verbunden ist (bzw. früher abgerufene E-Mails gespeichert sind) und ob eine KI
        wirksam ist – dann nur, ob es ein fremder Dienst oder ein Rechner im eigenen Netz ist, nie Name oder Adresse.
      </p>
      <p>
        <strong>Betreiber:</strong> Als Betreiber erscheinen die Vermieter-Angaben <em>für alle Wohnobjekte</em> unter{" "}
        <Link href="/einstellungen#vermieter" className={LINK}>
          Einstellungen › Allgemein › Vermieter
        </Link>{" "}
        – Name, Anschrift, vertreten durch, E-Mail und Telefon, nie die Bankverbindung. Ohne diese Angaben steht im
        Impressum „Die Angaben zum Betreiber wurden noch nicht hinterlegt“, und Administratoren sehen in den
        Einstellungen einen Hinweis; dasselbe gilt, wenn die E-Mail-Adresse fehlt. Ändern können die Angaben nur
        Administratoren.
      </p>
      <p>
        <strong>Google:</strong> Für den OAuth-Zustimmungsbildschirm (Anmeldung mit Google, Gmail verbinden) verlangt
        Google die Adressen der Datenschutzerklärung und der Nutzungsbedingungen: <code>…/datenschutz</code> und{" "}
        <code>…/nutzungsbedingungen</code> unter der öffentlichen Adresse der App.
      </p>
      <p className="text-gedaempft">
        Die Texte sind keine Rechtsberatung. Für ihre Richtigkeit auf dieser Installation ist der Betreiber
        verantwortlich.
      </p>
    </>
  ),
};
