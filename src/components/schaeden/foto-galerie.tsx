import { DateiVerweis } from "@/components/ui/datei-verweis";
import type { ReactNode } from "react";

/** Fotos eines Schadens als Kacheln; Antippen öffnet das Bild in voller Größe. `basis` ist die Route mit Rechteprüfung. */
export function FotoGalerie({ basis, fotos }: { basis: string; fotos: { id: string; text?: string; aktion?: ReactNode }[] }) {
  if (fotos.length === 0) return null;
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3" data-testid="schaden-fotos">
      {fotos.map((f, i) => (
        <li key={f.id} className="min-w-0">
          <DateiVerweis art="schlicht" href={`${basis}/${f.id}`} className="block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${basis}/${f.id}?klein=1`} alt={`Foto ${i + 1}`} loading="lazy" decoding="async" className="aspect-square w-full rounded-lg border border-rand bg-flaeche-2 object-cover" />
          </DateiVerweis>
          {(f.text || f.aktion) && (
            <div className="mt-1 flex items-center justify-between gap-1 text-xs text-gedaempft">
              <span className="min-w-0 truncate">{f.text}</span>
              {f.aktion}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
