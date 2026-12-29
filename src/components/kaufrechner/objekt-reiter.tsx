import { ReiterLeiste, type LeistenReiter } from "@/components/ui/reiter-leiste";
import { OBJEKT_REITER, objektReiterHref, type ObjektBereich } from "@/lib/objekt-reiter";
import { istKandidat } from "@/lib/objekt-status";
import { EIGENE_SEITEN, reiterText, type EigeneSeite } from "@/lib/reiter";
import type { Akteur } from "@/server/access/regeln";
import { kaufInhaltAmObjekt } from "@/server/dienste/kauf-reiter";
import { zaehleObjektReiter } from "@/server/dienste/objekt-reiter";

export type ObjektReiterId = ObjektBereich | EigeneSeite;

/**
 * Reiter am Wohnobjekt, Namen und Reihenfolge aus `src/lib/reiter.ts`. Im Bestand (Paket „objektseite“) Kaufrechner, Vorschläge,
 * Besichtigung und Unterlagen nur mit Inhalt oder wenn der Reiter offen ist (Paket „schnell“). Kaufkandidaten und
 * verworfene Objekte behalten ihre Reiter (Pakete „kaufrechner“, „kauf2“, „kauf3“); ihre wenigen Einträge stehen auf der Übersicht.
 * Wer nur einzelne Einheiten sieht (Hülle, `eintraege={false}`), bekommt Übersicht und Einheiten; die übrigen Seiten antworten ihm mit 404.
 */
export async function ObjektReiter({
  akteur,
  wohnobjektId,
  aktiv,
  eintraege = true,
  status,
}: {
  akteur: Akteur;
  wohnobjektId: string;
  aktiv: ObjektReiterId;
  /** Einträge am Objekt lesbar (nicht nur Hülle) */
  eintraege?: boolean;
  /** Status des Objekts (`src/lib/objekt-status.ts`) */
  status: string;
}) {
  const kandidat = istKandidat(status);
  const bestand = status === "BESTAND";
  const [inhalt, zahlen] = await Promise.all([eintraege && !kandidat ? kaufInhaltAmObjekt(akteur, wohnobjektId) : null, bestand ? zaehleObjektReiter(akteur, wohnobjektId) : null]);
  const zeigen = (id: "rechner" | "vorschlaege" | "besichtigung" | "unterlagen") => !inhalt || inhalt[id] || aktiv === id;
  const da = (id: ObjektReiterId) => {
    switch (id) {
      case "uebersicht":
        return true;
      case "einheiten":
        return bestand;
      case "rechner":
      case "vorschlaege":
      case "besichtigung":
      case "unterlagen":
        return eintraege && zeigen(id);
      // Paket „kauf3“: Zustand und Sanierung (auch im Bestand)
      case "zustand":
        return eintraege;
      default:
        return bestand && eintraege;
    }
  };
  const zahl: Partial<Record<ObjektReiterId, number>> = { einheiten: zahlen?.einheiten, dokumente: zahlen?.dokumenteUndPost, vorgaenge: zahlen?.offeneVorgaenge, zaehler: zahlen?.zaehler };
  const reiter: LeistenReiter[] = [
    ...OBJEKT_REITER.filter(da).map((id) => ({ id, ...reiterText(id), href: objektReiterHref(wohnobjektId, id), zahl: zahl[id] })),
    ...EIGENE_SEITEN.filter(da).map((id) => ({ id, ...(id === "vorschlaege" && kandidat ? { text: "Exposé" } : reiterText(id)), href: `/wohnobjekte/${wohnobjektId}/${id}` })),
  ];
  if (reiter.length < 2) return null;
  return <ReiterLeiste name="Bereiche des Wohnobjekts" reiter={reiter} aktiv={aktiv} />;
}
