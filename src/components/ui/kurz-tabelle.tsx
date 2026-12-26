import { useId, type ReactNode } from "react";
import { kuerze } from "@/lib/kurzliste";
import { KlappTabelle } from "./klapp-tabelle";
import { Tabelle, TabellenKopf, TabellenRumpf, WEITERE_ZEILEN } from "./tabelle";

/**
 * Tabelle, von der nur die ersten `grenze` Zeilen offen stehen (Paket „objektseite“); der Rest klappt an Ort und Stelle auf.
 * Ohne `grenze` (Seiten mit Filter und Blättern) steht alles offen. `kopf` und `zeilen` sind fertige `<tr>`.
 */
export function KurzTabelle({ kopf, zeilen, fuss, grenze, karten = true, className }: { kopf: ReactNode; zeilen: ReactNode[]; fuss?: ReactNode; grenze?: number; karten?: boolean; className?: string }) {
  const rumpfId = useId();
  const { sichtbar, weitere } = kuerze(zeilen.length, grenze);
  const tabelle = (
    <Tabelle karten={karten} className={className}>
      <TabellenKopf>{kopf}</TabellenKopf>
      <TabellenRumpf>{zeilen.slice(0, sichtbar)}</TabellenRumpf>
      {weitere > 0 && (
        <TabellenRumpf id={rumpfId} className={WEITERE_ZEILEN}>
          {zeilen.slice(sichtbar)}
        </TabellenRumpf>
      )}
      {fuss}
    </Tabelle>
  );
  if (weitere === 0) return tabelle;
  return (
    <KlappTabelle rumpfId={rumpfId} weitere={weitere}>
      {tabelle}
    </KlappTabelle>
  );
}
