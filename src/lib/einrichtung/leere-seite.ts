// Leere Listen-Seiten und erster Tag (Paket „einstieg2“): was die Person in einer frischen Installation bzw. ohne
// Objekte als Nächstes tun kann. Reine Funktionen über den geführten Einstieg (`ersteSchritte`, ./erste-schritte.ts) und
// das Recht zum Anlegen (`ladeErsteSchritte` im Dienst einrichtung.ts).
//
// Regeln:
// 1. Kann die Person nichts anlegen und fehlt das Nötige (kein Wohnobjekt, bei Mietern und Abrechnungen keine
//    Einheit), erklärt jede leere Seite dasselbe wie die
//    Übersicht: warum (kein Schreibrecht bzw. eingeschränkter Zugriff ohne Eigentümer) und wer es behebt (ein
//    Administrator unter Einstellungen › Zugang › Zugriff).
// 2. Sonst nennt die Seite die Reihenfolge: Einheiten brauchen ein Wohnobjekt, Mietverhältnisse und Abrechnungen eine
//    Einheit („Erst ein Wohnobjekt anlegen“) – mit Link zur Stelle, an der es weitergeht.
// 3. Ist die Voraussetzung da, zeigt die Seite ihren eigenen Text und Knopf.

import type { Schritt } from "./erste-schritte";

export type Anlegen = "ja" | "ohne-eigentuemer" | "nur-lesen";

export interface StartLage {
  anlegen: Anlegen;
  eingeschraenkt: boolean;
  schritte: Schritt[];
}

export type Voraussetzung = "objekt" | "einheit";

export type LeereSeite =
  | { art: "ohne-anlegen"; text: string }
  | { art: "voraussetzung"; text: string; href: string; knopf: string }
  | { art: "eigene" };

const erledigt = (l: StartLage, id: Schritt["id"]) => l.schritte.find((s) => s.id === id)?.stand === "erledigt";

/** Regel 1: warum die Person nichts anlegen kann und wer es behebt; null, wenn sie anlegen darf. */
export function ohneAnlegenText(l: Pick<StartLage, "anlegen" | "eingeschraenkt">): string | null {
  if (l.anlegen === "ohne-eigentuemer") {
    return "Neue Wohnobjekte legen Personen an, die für einen Eigentümer handeln – sie gehören dann diesem Eigentümer. Bitten Sie einen Administrator, Ihren Zugang unter Einstellungen › Zugang › Zugriff mit einem Eigentümer zu verknüpfen oder Ihnen ein Wohnobjekt freizugeben.";
  }
  if (l.anlegen === "nur-lesen") {
    return `Sie können lesen, aber nichts anlegen. ${
      l.eingeschraenkt
        ? "Sobald ein Administrator Ihnen Wohnobjekte freigibt (Einstellungen › Zugang › Zugriff), erscheinen sie hier."
        : "Sobald jemand mit Schreibrecht den Bestand erfasst, erscheint er hier."
    }`;
  }
  return null;
}

/** Regeln 1–3 für eine leere Liste mit ihrer Voraussetzung (null = keine, z. B. die Wohnobjekte selbst). */
export function leereSeite(l: StartLage, voraussetzung: Voraussetzung | null): LeereSeite {
  const ohne = ohneAnlegenText(l);
  const fehlt = !erledigt(l, "objekt") || (voraussetzung === "einheit" && !erledigt(l, "einheit"));
  if (ohne && fehlt) return { art: "ohne-anlegen", text: ohne };
  if (voraussetzung && !erledigt(l, "objekt")) {
    return { art: "voraussetzung", text: "Erst ein Wohnobjekt anlegen – darin dann die Einheiten.", href: "/wohnobjekte", knopf: "Zu den Wohnobjekten" };
  }
  if (voraussetzung === "einheit" && !erledigt(l, "einheit")) {
    const schritt = l.schritte.find((s) => s.id === "einheit");
    return { art: "voraussetzung", text: "Erst eine Einheit anlegen – im Wohnobjekt mit „Einheit anlegen“.", href: schritt?.href ?? "/wohnobjekte", knopf: "Zum Wohnobjekt" };
  }
  return { art: "eigene" };
}
