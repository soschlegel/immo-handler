// Art „eigentuemer“ für REST und MCP (nur lesen; Paket „eigentuemer“): liste_eigentuemer (blättert), get_eigentuemer
// mit seinen Anteilen. Anlegen, Ändern und Zuordnen nur ADMIN in der Web-Oberfläche – Teil 2 hängt Zugriffsrechte an
// diese Zuordnung, deshalb ändert sie kein Key.
//
// Ausgegeben: Name, Anschrift, vertreten durch, Kontakt und Bankverbindung (Entscheidung des Agents: Assistenten
// schreiben Briefe an Mieter, z. B. mit dem Konto für die Miete; die Bankverbindung steht ohnehin im Mietvertrag).
// Nie: Steuer-ID (auch nicht, ob sie hinterlegt ist).

import { holeEigentuemer, listeEigentuemer } from "@/server/dienste/eigentuemer";
import type { Art } from "./arten";
import { alsSeite, leseSeitenWahl } from "./seiten";

type Grund = Awaited<ReturnType<typeof listeEigentuemer>>[number];

function eigentuemerAus(e: Omit<Grund, "anteile">) {
  return {
    id: e.id,
    version: e.version,
    name: e.name,
    // Paket „nacharbeit3“: PERSON, GESELLSCHAFT oder null (nicht angegeben, dann entscheidet der Name über „ich“/„wir“)
    personenart: e.personenart,
    anschrift: e.anschrift,
    vertretenDurch: e.vertretenDurch,
    email: e.email,
    telefon: e.telefon,
    iban: e.iban,
    kontoinhaber: e.kontoinhaber,
    bank: e.bank,
    notiz: e.notiz,
    geaendertAm: e.geaendertAm.toISOString(),
  };
}

export const eigentuemer: Art = {
  name: "eigentuemer",
  einzahl: "eigentuemer",
  bezeichnung: "Eigentümer (Vermieter; nur lesen, ohne Steuer-ID)",
  filter: [],
  blaettern: true,
  liste: async (a, f) => {
    const seite = leseSeitenWahl(f);
    const alle = await listeEigentuemer(a);
    const eintraege = alle.slice(seite.offset, seite.offset + seite.anzahl).map((e) => ({ ...eigentuemerAus(e), anzahlAnteile: e.anteile }));
    return alsSeite(eintraege, alle.length, seite, "Eigentümer");
  },
  hole: async (a, id) => {
    const e = await holeEigentuemer(a, id);
    return {
      ...eigentuemerAus(e),
      anteile: [
        ...e.objekte.map((o) => ({ wohnobjektId: o.wohnobjekt.id, wohnungId: null, ort: o.wohnobjekt.name, anteilProzent: o.basispunkte / 100 })),
        ...e.einheiten.map((x) => ({
          wohnobjektId: x.wohnung.wohnobjekt.id,
          wohnungId: x.wohnung.id,
          ort: `${x.wohnung.wohnobjekt.name} · ${x.wohnung.bezeichnung}`,
          anteilProzent: x.basispunkte / 100,
        })),
      ],
    };
  },
};
