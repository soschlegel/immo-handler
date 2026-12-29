// Wie weit der Mietvertrag eines Mietverhältnisses ist (Paket „gefuehrt“), für den Schritt „Mietvertrag“ der Neuvermietung. Die Zustände selbst kommen
// aus src/lib/mietvertrag/unterschrift.ts; hier steht nur, was als Nächstes zu tun ist. Reine Funktion.
//
// Fertig ist er mit einem von beiden Seiten unterschriebenen Exemplar, mit einem Dokument „Mietvertrag“ ohne Entwurf der App (extern erstellt) oder
// wenn jemand am erzeugten Vertrag „Erinnerung abschalten“ gewählt hat (wird nicht unterschrieben, anderer Vertrag gilt).

import { geltenderVertrag, massgeblicherVertrag, type GeltendKandidat } from "@/lib/mietvertrag/unterschrift";

export type VertragsWeg =
  | { stand: "fehlt" }
  | { stand: "entwurf" | "erzeugt" | "gesendet"; id: string }
  | { stand: "fertig"; id: string | null; grund: "unterschrieben" | "dokument" | "abgeschaltet" };

export interface VertragsLage {
  /** neueste zuerst; wer nicht ändern darf, bekommt keine Entwürfe */
  entwuerfe: readonly { id: string; status: "ENTWURF" | "ERZEUGT"; erzeugtAm: Date | null; erinnerungAus: boolean; gesendet: boolean }[];
  unterschriften: readonly (GeltendKandidat & { mietvertragsentwurfId: string | null })[];
  /** Dokument der Kategorie „Mietvertrag“, das weder erzeugt noch verknüpft ist */
  dokumentVorhanden: boolean;
}

export function vertragsWeg(l: VertragsLage): VertragsWeg {
  const geltend = geltenderVertrag(l.unterschriften);
  if (geltend) return { stand: "fertig", id: geltend.mietvertragsentwurfId, grund: "unterschrieben" };
  const erzeugt = massgeblicherVertrag(l.entwuerfe.flatMap((e) => (e.status === "ERZEUGT" && e.erzeugtAm ? [{ ...e, erzeugtAm: e.erzeugtAm }] : [])));
  if (erzeugt) return erzeugt.erinnerungAus ? { stand: "fertig", id: erzeugt.id, grund: "abgeschaltet" } : { stand: erzeugt.gesendet ? "gesendet" : "erzeugt", id: erzeugt.id };
  const entwurf = l.entwuerfe[0];
  if (entwurf) return { stand: "entwurf", id: entwurf.id };
  return l.dokumentVorhanden ? { stand: "fertig", id: null, grund: "dokument" } : { stand: "fehlt" };
}
