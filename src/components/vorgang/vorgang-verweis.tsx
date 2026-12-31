import { Verweis } from "@/components/ui/verweis";
import { vorgangText, type VorgangAngabe } from "@/lib/vorgang/vorgang";

/** Kleine Angabe an einer Zeile (Postfach, „Alle Dokumente“): zu welchem Vorgang der Eintrag gehört */
export function VorgangVerweis({ v }: { v: Pick<VorgangAngabe, "art" | "titel" | "href"> }) {
  return (
    <span className="mt-0.5 block min-w-0 text-xs" data-vorgang={v.art}>
      <Verweis kurz href={v.href}>
        {vorgangText(v)}
      </Verweis>
    </span>
  );
}
