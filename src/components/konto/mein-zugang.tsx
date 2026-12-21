// „Sie sehen: …“ auf dem Konto für Personen mit eingeschränkter Sicht (Paket „zugang“).

import Link from "next/link";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { SICHT_TEXT } from "@/lib/zugang";
import type { Akteur } from "@/server/access/regeln";
import { meinZugang } from "@/server/dienste/zugang";

export async function MeinZugangKarte({ akteur }: { akteur: Akteur }) {
  const z = await meinZugang(akteur);
  if (!z) return null;
  return (
    <Karte className="self-start">
      <KarteKopf
        titel="Ihr Zugriff"
        beschreibung={`Sie sehen nur eigene und für Sie freigegebene Objekte – ${z.zusammenfassung.replace(/^sieht/, "Sie sehen")}.`}
      />
      <ul className="divide-y divide-rand text-sm">
        {z.objekte.map((o) => (
          <li key={o.id}>
            <Link href={`/wohnobjekte/${o.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-flaeche-2/50">
              <span className="min-w-0 truncate">{o.name}</span>
              <Abzeichen ton={o.art === "eigen" ? "akzent" : "neutral"}>{SICHT_TEXT[o.art]}</Abzeichen>
            </Link>
          </li>
        ))}
      </ul>
      <p className="px-5 py-3 text-xs text-gedaempft">Änderungen an Ihrem Zugriff nimmt ein Administrator vor.</p>
    </Karte>
  );
}
