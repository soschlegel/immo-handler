import { ReiterLeiste, type LeistenReiter } from "@/components/ui/reiter-leiste";
import { objektReiterHref, type ObjektBereich } from "@/lib/objekt-reiter";
import { istKandidat } from "@/lib/objekt-status";
import type { Akteur } from "@/server/access/regeln";
import { kaufInhaltAmObjekt } from "@/server/dienste/kauf-reiter";
import { zaehleObjektReiter } from "@/server/dienste/objekt-reiter";

export type ObjektReiterId = ObjektBereich | "rechner" | "vorschlaege" | "zustand" | "besichtigung" | "unterlagen";

/**
 * Reiter am Wohnobjekt. Im Bestand (Paket „objektseite“): Übersicht, Einheiten, Dokumente, Geld, Vorgänge und Zustand; Kaufrechner,
 * Vorschläge, Besichtigung und Unterlagen nur mit Inhalt oder wenn der Reiter offen ist (Paket „schnell“). Kaufkandidaten und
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
  const bereich = (id: ObjektBereich, text: string, da: boolean, zahl?: number) => ({ id, text, href: objektReiterHref(wohnobjektId, id), da, zahl });
  const seite = (id: string, text: string, da: boolean) => ({ id, text, href: `/wohnobjekte/${wohnobjektId}/${id}`, da });
  const alle: (LeistenReiter & { da: boolean })[] = [
    bereich("uebersicht", "Übersicht", true),
    bereich("einheiten", "Einheiten", bestand, zahlen?.einheiten),
    bereich("dokumente", "Dokumente", bestand && eintraege, zahlen?.dokumente),
    bereich("geld", "Geld", bestand && eintraege),
    bereich("vorgaenge", "Vorgänge", bestand && eintraege, zahlen?.offeneVorgaenge),
    seite("rechner", "Kaufrechner", eintraege && zeigen("rechner")),
    seite("vorschlaege", kandidat ? "Exposé" : "Vorschläge", eintraege && zeigen("vorschlaege")),
    // Paket „kauf3“: Zustand und Sanierung (auch im Bestand)
    seite("zustand", "Zustand", eintraege),
    seite("besichtigung", "Besichtigung", eintraege && zeigen("besichtigung")),
    seite("unterlagen", "Unterlagen", eintraege && zeigen("unterlagen")),
  ];
  const reiter = alle.filter((r) => r.da).map(({ id, text, href, zahl }) => ({ id, text, href, zahl }));
  if (reiter.length < 2) return null;
  return <ReiterLeiste name="Bereiche des Wohnobjekts" reiter={reiter} aktiv={aktiv} />;
}
