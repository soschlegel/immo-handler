// Beispieldaten, Teil Übergabe und Mieter: ein auf Papier unterschriebenes Einzugsprotokoll (abgeschlossen), ein
// Entwurf mit Mängeln, ein Mietvertragsentwurf und ein Zugang für die Mieterin Erika Mustermann.

import type { Akteur } from "@/server/access/regeln";
import { loeseMieterEinladungEin } from "@/server/anmeldung/mieter-einladung";
import { erzeugeMieterEinladung } from "@/server/dienste/mieter-zugang";
import { legeMietvertragsentwurfAn } from "@/server/dienste/mietvertraege";
import { legeUebergabeprotokollAn, schliesseUebergabeAb } from "@/server/dienste/uebergabeprotokolle";
import type { Bestand } from "./bestand";

/** Passwort der Beispiel-Mieterin (nur Entwicklungs-Datenbank). */
export const MIETERIN = { email: "erika.mustermann@example.com", passwort: "Erika wohnt gern im Lindenhof" };

export async function legeUebergabenAn(a: Akteur, b: Bestand) {
  const einzug = await legeUebergabeprotokollAn(a, b.mvErika.id, {
    art: "EINZUG",
    datum: "2022-04-01",
    anwesende: "Anna Beispiel (Vermieterin), Erika und Max Mustermann",
    raeume: [
      { name: "Flur", zustand: "IN_ORDNUNG" },
      { name: "Wohnzimmer", zustand: "GEBRAUCHSSPUREN", beschreibung: "Kleine Kratzer im Parkett vor dem Fenster." },
      { name: "Schlafzimmer", zustand: "IN_ORDNUNG" },
      { name: "Küche", zustand: "IN_ORDNUNG" },
      { name: "Bad", zustand: "IN_ORDNUNG" },
    ],
    schluessel: [
      { art: "Wohnungstür", anzahl: 3 },
      { art: "Haustür", anzahl: 2 },
      { art: "Briefkasten", anzahl: 2 },
    ],
    zaehlerangaben: [
      { zaehlerId: b.zaehler.kalt.id, stand: "12,4" },
      { zaehlerId: b.zaehler.warm.id, stand: "4,9" },
      { zaehlerId: b.zaehler.strom.id, stand: "3105" },
    ],
    bemerkungen: "Wohnung frisch gestrichen übergeben.",
  });
  await schliesseUebergabeAb(a, einzug.id, einzug.version, {
    hinweis: "Von Vermieterin und beiden Mietern bei der Übergabe auf Papier unterschrieben.",
  });

  const entwurf = await legeUebergabeprotokollAn(a, b.mvLena.id, {
    art: "EINZUG",
    datum: "2025-01-01",
    anwesende: "Anna Beispiel (Vermieterin), Lena Probst",
    raeume: [
      { name: "Flur", zustand: "IN_ORDNUNG" },
      { name: "Wohnzimmer", zustand: "IN_ORDNUNG" },
      { name: "Schlafzimmer", zustand: "GEBRAUCHSSPUREN", beschreibung: "Dübellöcher an der Fensterwand." },
      { name: "Küche", zustand: "MANGEL", beschreibung: "Dichtung am Spülbecken undicht; Hausmeister informiert." },
      { name: "Bad", zustand: "IN_ORDNUNG" },
    ],
    schluessel: [
      { art: "Wohnungstür", anzahl: 2 },
      { art: "Haustür", anzahl: 2 },
      { art: "Keller", anzahl: 1 },
    ],
    keineZaehler: true,
  });

  const vertrag = await legeMietvertragsentwurfAn(a, b.mvLena.id);

  const { pfad } = await erzeugeMieterEinladung(a, b.erika.id);
  const r = await loeseMieterEinladungEin(pfad.split("/").pop() as string, MIETERIN.passwort, MIETERIN.passwort);
  if (r.status !== "ok") throw new Error(`Zugang für die Beispiel-Mieterin: ${r.status}`);

  return { einzug, entwurf, vertrag };
}
