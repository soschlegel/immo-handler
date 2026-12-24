// Formularfelder und Vorbelegung für Eigentümer (Paket „eigentuemer“).

import type { FeldDefinition } from "@/components/formular/typen";
import { formatiereIban } from "@/lib/iban";

export function eigentuemerFelder(steuerIdHinterlegt: boolean): FeldDefinition[] {
  return [
    { name: "name", beschriftung: "Name oder Firma", pflicht: true, breit: true },
    { name: "anschrift", beschriftung: "Anschrift", typ: "textbereich", pflicht: true, breit: true, platzhalter: "Straße Nr., PLZ Ort" },
    { name: "vertretenDurch", beschriftung: "Vertreten durch", hinweis: "z. B. Geschäftsführer oder Bevollmächtigte", breit: true },
    { name: "email", beschriftung: "E-Mail", typ: "email" },
    { name: "telefon", beschriftung: "Telefon", typ: "tel" },
    {
      name: "iban",
      beschriftung: "IBAN",
      hinweis: "Konto, auf das die Mieter zahlen. Steht in Mahnung, Zahlungserinnerung, Nebenkosten- und Kautionsabrechnung und im Mietvertrag. Ein anderes Konto für ein einzelnes Objekt oder eine Einheit tragen Sie dort ein. Die Prüfziffer wird geprüft.",
    },
    { name: "kontoinhaber", beschriftung: "Kontoinhaber" },
    { name: "bank", beschriftung: "Bank", breit: true },
    {
      name: "steuerId",
      beschriftung: "Steuer-ID bzw. Steuernummer",
      hinweis: steuerIdHinterlegt
        ? "Hinterlegt. Leer lassen, um sie zu behalten; eine Eingabe ersetzt sie. Wird verschlüsselt gespeichert."
        : "Optional. Wird verschlüsselt gespeichert und nur Administratoren auf dieser Seite gezeigt.",
      autoVervollstaendigen: "off",
    },
    ...(steuerIdHinterlegt
      ? [{ name: "steuerIdEntfernen", beschriftung: "Hinterlegte Steuer-ID entfernen", typ: "schalter" as const }]
      : []),
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  ];
}

type Text = string | null;

export function eigentuemerWerte(e: {
  name: string;
  anschrift: string;
  vertretenDurch: Text;
  email: Text;
  telefon: Text;
  iban: Text;
  kontoinhaber: Text;
  bank: Text;
  notiz: Text;
}): Record<string, string> {
  return {
    name: e.name,
    anschrift: e.anschrift,
    vertretenDurch: e.vertretenDurch ?? "",
    email: e.email ?? "",
    telefon: e.telefon ?? "",
    iban: e.iban ? formatiereIban(e.iban) : "",
    kontoinhaber: e.kontoinhaber ?? "",
    bank: e.bank ?? "",
    steuerId: "",
    notiz: e.notiz ?? "",
  };
}
