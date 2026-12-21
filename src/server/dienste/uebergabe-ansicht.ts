// Daten der Protokoll-Ansicht (Druckansicht, Ansicht nach Abschluss, Mieter-Bereich) – eine Stelle, die bestimmt, was
// ein Übergabeprotokoll zeigt. Der Folgeschritt „Protokoll als PDF“ nimmt dieselben Daten (`ladeUebergabeAnsicht`
// bzw. `protokollAnsicht`); Fotos und Unterschriften liest er über `ladeUebergabeFoto`/`ladeUebergabeUnterschrift`.

import { formatiereDatum } from "@/lib/datum";
import { UEBERGABE_ART_BEZEICHNUNG, ZUSTAND_BEZEICHNUNG, type RaumZustand, type UebergabeArt } from "@/lib/uebergabe";
import { formatiereStand, ZAEHLER_ART_BEZEICHNUNG, type ZaehlerArt } from "@/lib/zaehler";
import type { Akteur } from "@/server/access/regeln";
import { holeUebergabeprotokoll, type ProtokollRoh } from "./uebergabeprotokolle";

export interface FotoAnsicht {
  id: string;
  beschriftung: string | null;
  dateiname: string;
}

export interface ProtokollAnsicht {
  id: string;
  mietverhaeltnisId: string;
  art: UebergabeArt;
  titel: string;
  status: "ENTWURF" | "ABGESCHLOSSEN";
  datum: string;
  abgeschlossenAm: Date | null;
  anwesende: string | null;
  bemerkungen: string | null;
  objekt: { name: string; anschrift: string };
  wohnung: { bezeichnung: string; lage: string | null };
  mieter: string[];
  /** Vermieter laut Eigentümern bzw. Betreiber (Paket „eigentuemer“; nur im PDF gesetzt) */
  vermieter?: string;
  keineZaehler: boolean;
  zaehler: { zaehlerId: string; art: string; nummer: string; einheit: string; lage: string | null; stand: string; notiz: string | null }[];
  schluessel: { art: string; anzahl: number; notiz: string | null }[];
  raeume: {
    index: number;
    name: string;
    zustand: RaumZustand;
    zustandText: string;
    beschreibung: string | null;
    fotos: FotoAnsicht[];
  }[];
  fotosAllgemein: FotoAnsicht[];
  unterschriften: { rolle: "vermieter" | "mieter"; titel: string; name: string | null; vorhanden: boolean }[];
  /** Unterschriften liegen auf Papier vor (statt gezeichneter Unterschriften); Dokument = Scan, falls angegeben und vorhanden. */
  papier: { am: string; hinweis: string; dokument: { id: string; titel: string } | null } | null;
  /** Dokument mit dem PDF des abgeschlossenen Protokolls (fehlt bei Entwürfen, alten Protokollen oder gelöschtem Dokument). */
  dokumentId: string | null;
}

/** Reine Umsetzung der gelesenen Daten. Zähler-Angaben abgeschlossener Protokolle kommen aus dem festgehaltenen Stand. */
export function protokollAnsicht(p: ProtokollRoh): ProtokollAnsicht {
  const o = p.mietverhaeltnis.wohnung.wohnobjekt;
  const zaehlerNachId = new Map(p.zaehler.map((z) => [z.id, z]));
  const foto = (f: ProtokollRoh["fotos"][number]): FotoAnsicht => ({ id: f.id, beschriftung: f.beschriftung, dateiname: f.dateiname });
  return {
    id: p.id,
    mietverhaeltnisId: p.mietverhaeltnisId,
    art: p.art,
    titel: `Übergabeprotokoll ${UEBERGABE_ART_BEZEICHNUNG[p.art]}`,
    status: p.status,
    datum: formatiereDatum(p.datum),
    abgeschlossenAm: p.abgeschlossenAm,
    anwesende: p.anwesende,
    bemerkungen: p.bemerkungen,
    objekt: { name: o.name, anschrift: `${o.strasse}, ${o.plz} ${o.ort}` },
    wohnung: { bezeichnung: p.mietverhaeltnis.wohnung.bezeichnung, lage: p.mietverhaeltnis.wohnung.lage },
    mieter: p.mietverhaeltnis.mieter.map((m) => m.name),
    keineZaehler: p.keineZaehler,
    zaehler: p.zaehlerangaben.map((a) => {
      const z = zaehlerNachId.get(a.zaehlerId);
      const art = (a.art ?? z?.art ?? "SONSTIGE") as ZaehlerArt;
      return {
        zaehlerId: a.zaehlerId,
        art: ZAEHLER_ART_BEZEICHNUNG[art] ?? art,
        nummer: a.nummer ?? z?.nummer ?? "–",
        einheit: a.einheit ?? z?.einheit ?? "",
        lage: a.lage !== undefined ? a.lage : (z?.lage ?? null),
        stand: formatiereStand(a.stand),
        notiz: a.notiz,
      };
    }),
    schluessel: p.schluessel,
    raeume: p.raeume.map((r, index) => ({
      index,
      name: r.name,
      zustand: r.zustand,
      zustandText: ZUSTAND_BEZEICHNUNG[r.zustand],
      beschreibung: r.beschreibung,
      fotos: p.fotos.filter((f) => f.raumIndex === index).map(foto),
    })),
    fotosAllgemein: p.fotos.filter((f) => f.raumIndex === null || f.raumIndex >= p.raeume.length).map(foto),
    unterschriften: [
      { rolle: "vermieter", titel: "Vermieter", name: p.unterschriftVermieterName, vorhanden: !!p.unterschriftVermieterSha },
      { rolle: "mieter", titel: "Mieter", name: p.unterschriftMieterName, vorhanden: !!p.unterschriftMieterSha },
    ],
    papier: p.papierUnterschriftHinweis
      ? {
          am: formatiereDatum(p.papierUnterschriftAm ?? p.datum),
          hinweis: p.papierUnterschriftHinweis,
          dokument: p.papierDokument ?? null,
        }
      : null,
    dokumentId: p.dokumentId,
  };
}

/** Ansicht eines Protokolls für die Verwaltung (ab VIEWER). */
export async function ladeUebergabeAnsicht(akteur: Akteur, id: string): Promise<ProtokollAnsicht> {
  return protokollAnsicht(await holeUebergabeprotokoll(akteur, id));
}
