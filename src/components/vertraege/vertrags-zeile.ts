// Angaben eines Vertrags für die Tabelle im Browser (`VertragsTabelle`): nur, was die Zeile zeigt. Was nur der Dialog „Vertrag bearbeiten“ und die
// Knöpfe zum Kündigungstermin brauchen, geht nur mit Schreibrecht mit (`bearbeiten`).

import { formatiereDatum } from "@/lib/datum";
import type { VertragsKategorie, VertragsStand } from "@/lib/vertraege";
import { monateText, vertragWerte } from "./felder";

export interface VertragZeile {
  id: string;
  version: number;
  kategorie: VertragsKategorie;
  name: string;
  anbieter: string | null;
  vertragsnummer: string | null;
  beginn: Date | null;
  ende: Date | null;
  kuendigungsfristMonate: number | null;
  verlaengerungMonate: number | null;
  jahreskostenCent: number | null;
  umlagefaehig: boolean;
  sollWeiterlaufen: boolean;
  notiz: string | null;
  dokumentId: string | null;
  wohnobjektId: string | null;
  wohnungId: string | null;
  wohnobjekt: { name: string } | null;
  wohnung: { bezeichnung: string; wohnobjekt: { name: string } } | null;
  dokument: { id: string; titel: string } | null;
  stand: VertragsStand;
}

export interface TabellenVertrag extends Pick<VertragZeile, "id" | "kategorie" | "name" | "anbieter" | "vertragsnummer" | "jahreskostenCent" | "notiz" | "wohnobjektId" | "wohnungId" | "wohnobjekt" | "wohnung" | "dokument"> {
  /** Laufzeit, Frist und Verlängerung in Worten; leer, wenn nichts davon eingetragen ist */
  laufzeit: string;
  umlagefaehig?: true;
  stand: Omit<VertragsStand, "naechstesEnde">;
  /** nur mit Schreibrecht: Version und die Felder des Dialogs, die nicht schon in der Zeile stehen */
  bearbeiten?: Pick<VertragZeile, "version" | "beginn" | "ende" | "kuendigungsfristMonate" | "verlaengerungMonate" | "sollWeiterlaufen" | "dokumentId">;
}

function laufzeitText(v: VertragZeile): string {
  const teile: string[] = [];
  if (v.beginn || v.stand.naechstesEnde) {
    teile.push(`${formatiereDatum(v.beginn) || "…"} – ${formatiereDatum(v.stand.naechstesEnde) || "unbefristet"}`);
  }
  if (v.kuendigungsfristMonate !== null) teile.push(`Frist ${monateText(v.kuendigungsfristMonate)}`);
  if (v.verlaengerungMonate) teile.push(`verlängert sich um ${monateText(v.verlaengerungMonate)}`);
  return teile.join(" · ");
}

export function tabellenVertrag(v: VertragZeile, schreiben: boolean): TabellenVertrag {
  const { kuendigungBis, handeln, entscheidung, beendet } = v.stand;
  return {
    id: v.id,
    kategorie: v.kategorie,
    name: v.name,
    anbieter: v.anbieter,
    vertragsnummer: v.vertragsnummer,
    jahreskostenCent: v.jahreskostenCent,
    notiz: v.notiz,
    wohnobjektId: v.wohnobjektId,
    wohnungId: v.wohnungId,
    wohnobjekt: v.wohnobjekt && { name: v.wohnobjekt.name },
    wohnung: v.wohnung && { bezeichnung: v.wohnung.bezeichnung, wohnobjekt: { name: v.wohnung.wohnobjekt.name } },
    dokument: v.dokument && { id: v.dokument.id, titel: v.dokument.titel },
    laufzeit: laufzeitText(v),
    ...(v.umlagefaehig && { umlagefaehig: true as const }),
    // Den Termin nur, wenn ihn die Zeile nennt; bei „läuft weiter“ und „beendet“ steht er nirgends.
    stand: { kuendigungBis: handeln || entscheidung === "termin" || (!entscheidung && !beendet) ? kuendigungBis : null, handeln, entscheidung, beendet },
    ...(schreiben && {
      bearbeiten: {
        version: v.version,
        beginn: v.beginn,
        ende: v.ende,
        kuendigungsfristMonate: v.kuendigungsfristMonate,
        verlaengerungMonate: v.verlaengerungMonate,
        sollWeiterlaufen: v.sollWeiterlaufen,
        dokumentId: v.dokumentId,
      },
    }),
  };
}

/** Vorbelegung des Dialogs „Vertrag bearbeiten“ */
export function vertragDialogWerte(v: TabellenVertrag): Record<string, string> {
  return v.bearbeiten ? vertragWerte({ ...v, ...v.bearbeiten, umlagefaehig: v.umlagefaehig ?? false }) : {};
}
