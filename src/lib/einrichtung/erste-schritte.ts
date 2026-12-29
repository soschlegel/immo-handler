// Geführter Einstieg für den ersten Tag (Paket „einstieg“). Reine Funktion über wenige Zahlen; die Schritte führen nur

import { einheitReiterHref } from "@/lib/einheit-reiter";
import { objektReiterHref } from "@/lib/objekt-reiter";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
// zu den vorhandenen Seiten und Dialogen (kein eigenes Formular).
//
// Regeln:
// 1. Schritte in fester Reihenfolge: Wohnobjekt anlegen → Einheit anlegen → vermietet oder selbst genutzt →
//    Mietverhältnis mit Mieter → erste Mietzahlung.
// 2. Erledigt: es gibt (in der Sicht der Person, nur Bestand) mindestens ein Wohnobjekt / eine Einheit / ein
//    Mietverhältnis oder eine Selbstnutzung / ein Mietverhältnis / eine Mietzahlung an einem Mietverhältnis.
// 3. Wird nur selbst genutzt (keine Mietverhältnisse, aber eine Selbstnutzung), entfallen die Schritte 4 und 5.
// 4. Der nächste Schritt ist der erste offene; sein Link führt zur Stelle mit dem passenden Knopf (erstes Objekt,
//    erste Einheit, erstes Mietverhältnis), ohne Objekt zur Liste der Wohnobjekte.
// 5. Fertig, wenn kein Schritt mehr offen ist.

export interface ErsteSchritteEingabe {
  objektId: string | null;
  wohnungId: string | null;
  selbstnutzung: boolean;
  mietverhaeltnisId: string | null;
  mietzahlung: boolean;
}

export interface Schritt {
  id: "objekt" | "einheit" | "nutzung" | "mietverhaeltnis" | "mietzahlung";
  titel: string;
  text: string;
  href: string;
  /** Beschriftung des Links */
  knopf: string;
  stand: "erledigt" | "offen" | "entfaellt";
}

export function ersteSchritte(e: ErsteSchritteEingabe): { schritte: Schritt[]; fertig: boolean; naechster: Schritt | null } {
  const nurSelbst = e.selbstnutzung && !e.mietverhaeltnisId;
  const objekt = e.objektId ? objektReiterHref(e.objektId, "einheiten") : "/wohnobjekte";
  const einheit = e.wohnungId ? einheitReiterHref(e.wohnungId, "vermietung") : objekt;
  const mv = e.mietverhaeltnisId ? mvAbschnittHref(e.mietverhaeltnisId, "mietkonto") : einheit;
  const schritte: Schritt[] = [
    {
      id: "objekt",
      titel: "Wohnobjekt anlegen",
      text: "Das Haus bzw. die Anlage mit Anschrift; dabei bewusst wählen, ob es eine Eigentümergemeinschaft (WEG) gibt. Ein selbstständiges Haus geht mit „Haus anlegen“ in einem Schritt.",
      href: "/wohnobjekte",
      knopf: "Zu den Wohnobjekten",
      stand: e.objektId ? "erledigt" : "offen",
    },
    {
      id: "einheit",
      titel: "Einheit anlegen",
      text: "Im Wohnobjekt mit „Einheit anlegen“ jede eigene Wohnung, jedes Haus und jeden Stellplatz – mit Wohnfläche.",
      href: objekt,
      knopf: "Zum Wohnobjekt",
      stand: e.wohnungId ? "erledigt" : "offen",
    },
    {
      id: "nutzung",
      titel: "Vermietet oder selbst genutzt?",
      text: "In der Einheit im Reiter „Vermietung“ ein Mietverhältnis anlegen oder „Selbstnutzung eintragen“.",
      href: einheit,
      knopf: "Zur Einheit",
      stand: e.mietverhaeltnisId || e.selbstnutzung ? "erledigt" : "offen",
    },
    {
      id: "mietverhaeltnis",
      titel: "Mietverhältnis mit Mieter",
      text: "Beginn, Miete, Kaution und mindestens ein Mieter mit E-Mail-Adresse.",
      href: einheit,
      knopf: "Zur Einheit",
      stand: e.mietverhaeltnisId ? "erledigt" : nurSelbst ? "entfaellt" : "offen",
    },
    {
      id: "mietzahlung",
      titel: "Erste Mietzahlung erfassen",
      text: "Am Mietverhältnis mit „Mietzahlung erfassen“ – das Mietkonto zeigt dann, was offen ist. Bei älteren Mietverhältnissen „Konto geführt ab“ setzen.",
      href: mv,
      knopf: "Zum Mietkonto",
      stand: e.mietzahlung ? "erledigt" : nurSelbst ? "entfaellt" : "offen",
    },
  ];
  const naechster = schritte.find((s) => s.stand === "offen") ?? null;
  return { schritte, fertig: naechster === null, naechster };
}
