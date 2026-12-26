import { quellenVom, type WissenArtikel } from "../typ";

const { bgb } = quellenVom("2026-12-26");

export const nebenkostenAbrechnung: WissenArtikel = {
  id: "nebenkosten-abrechnung",
  thema: "nebenkosten",
  titel: "Nebenkostenabrechnung: Fristen und Folgen",
  kurz: "Über Vorauszahlungen rechnen Sie einmal im Jahr ab. Kommt die Abrechnung später als zwölf Monate nach dem Ende des Zeitraums an, bekommen Sie in der Regel keine Nachzahlung mehr.",
  stand: "2026-12-26",
  abschnitte: [
    {
      id: "was-gilt",
      titel: "Was gilt",
      text: `**Nur mit Vereinbarung.** Der Mieter trägt Betriebskosten nur, wenn das vereinbart ist (§ 556 Abs. 1 Satz 1 BGB) – als Vorauszahlung mit Abrechnung oder als Pauschale (Abs. 2).

**Zwölf Monate für Sie.** Die Abrechnung muss dem Mieter spätestens zwölf Monate nach Ende des Abrechnungszeitraums mitgeteilt sein. Beispiel: Kalenderjahr 2027 – Zugang bis 31.12.2028. Danach ist eine Nachforderung ausgeschlossen, außer Sie haben die Verspätung nicht zu vertreten (§ 556 Abs. 3 Satz 2 und 3 BGB).

**Zwölf Monate für den Mieter.** Einwendungen muss er bis zum Ablauf des zwölften Monats nach Zugang mitteilen (Satz 5 und 6).

**Verteilung.** Ohne andere Vereinbarung nach Wohnfläche, bei erfasstem Verbrauch nach Verbrauch (§ 556a Abs. 1 BGB). Bei einer vermieteten Eigentumswohnung gilt ohne andere Vereinbarung der Schlüssel der Eigentümergemeinschaft (§ 556a Abs. 3 BGB).

**Belege.** Auf Verlangen müssen Sie Einsicht gewähren; Sie dürfen die Belege elektronisch bereitstellen (§ 556 Abs. 4 BGB).

**Vorauszahlung anpassen.** Nach einer Abrechnung kann jede Seite sie in Textform auf eine angemessene Höhe ändern (§ 560 Abs. 4 BGB).`,
    },
    {
      id: "fuer-mich",
      titel: "Was heißt das für mich",
      text: `- Es zählt, wann die Abrechnung **beim Mieter ankommt**. Planen Sie Puffer ein und halten Sie den Zugang fest.
- Ein Guthaben des Mieters müssen Sie auch nach Ablauf der Frist auszahlen: Ausgeschlossen ist nur Ihre Nachforderung.
- Warten Sie als Wohnungseigentümer nicht untätig auf die Hausgeldabrechnung. Fragen Sie rechtzeitig nach und heben Sie den Schriftwechsel auf. Ob Sie eine Verspätung der Verwaltung entschuldigt, ist nicht sicher.
- Zieht der Mieter mitten im Jahr aus, müssen Sie nicht vorzeitig abrechnen: Zu Teilabrechnungen sind Sie nicht verpflichtet (Satz 4).`,
    },
    {
      id: "app",
      titel: "Was die App dazu kann",
      text: `Unter [Abrechnungen › Nebenkosten](/abrechnungen?art=NEBENKOSTEN) führt die App durch Zeitraum, Kosten, Verteilung und Schreiben und zeigt offene Fristen; „Was steht an“ erinnert daran ([Hilfe](/hilfe#nebenkostenabrechnung)).`,
    },
    {
      id: "offen",
      titel: "Was offen ist, wo Rat nötig ist",
      text: `- Wann Sie eine Verspätung „nicht zu vertreten“ haben, entscheiden Gerichte nach dem Einzelfall.
- Welche Angaben eine Abrechnung formell braucht, steht nicht im Gesetz, sondern ergibt sich aus der Rechtsprechung (hier nicht nachgelesen).
- Bei einer Pauschale wird nicht abgerechnet. Erhöhen lässt sie sich nur, wenn der Vertrag das vorsieht (§ 560 Abs. 1 BGB).`,
    },
  ],
  quellen: [
    bgb("556", "Vereinbarungen über Betriebskosten", "Abs. 1 Satz 1, Abs. 2, Abs. 3 Satz 1–6, Abs. 4"),
    bgb("556a", "Abrechnungsmaßstab für Betriebskosten", "Abs. 1 und 3"),
    bgb("560", "Veränderungen von Betriebskosten", "Abs. 1 und 4"),
  ],
};
