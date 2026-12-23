import Link from "next/link";
import { Abzeichen } from "@/components/ui/abzeichen";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { formatiereEuro } from "@/lib/geld";
import { abrechnungTitel, STATUS } from "./felder";
import { einheitAbschnittHref } from "@/lib/einheit-reiter";

export interface AbrechnungsZeile {
  id: string;
  art: string;
  jahr: number;
  status: string;
  gesamtCent: number | null;
  ergebnisCent: number | null;
  wohnung: { id: string; bezeichnung: string; wohnobjekt: { name: string } };
  mietverhaeltnis: { mieter: { name: string }[] } | null;
}

/** Abrechnungen als Tabelle; `mitWohnung` zeigt Wohnobjekt und Wohnung (in Listen über alle Wohnungen). */
export function AbrechnungsTabelle({ abrechnungen, mitWohnung = false }: { abrechnungen: AbrechnungsZeile[]; mitWohnung?: boolean }) {
  return (
    <Tabelle>
      <TabellenKopf>
        <tr>
          <KopfZelle>Abrechnung</KopfZelle>
          {mitWohnung && <KopfZelle className="hidden md:table-cell">Einheit</KopfZelle>}
          <KopfZelle className="hidden sm:table-cell">Status</KopfZelle>
          <KopfZelle rechts className="hidden lg:table-cell">
            Gesamt
          </KopfZelle>
          <KopfZelle rechts>Ergebnis</KopfZelle>
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {abrechnungen.map((a) => {
          const status = STATUS[a.status];
          const mieter = a.mietverhaeltnis?.mieter.map((m) => m.name).join(", ");
          return (
            <Zeile key={a.id}>
              <Zelle>
                <Link href={`/abrechnungen/${a.id}`} className="font-medium underline-offset-4 hover:text-akzent hover:underline">
                  {abrechnungTitel(a)}
                </Link>
                {mieter && <span className="block text-xs text-gedaempft">an {mieter}</span>}
                {mitWohnung && (
                  <span className="block text-xs text-gedaempft md:hidden">
                    {a.wohnung.wohnobjekt.name} · {a.wohnung.bezeichnung}
                  </span>
                )}
                <span className="mt-1 block sm:hidden">
                  <Abzeichen ton={status.ton}>{status.text}</Abzeichen>
                </span>
              </Zelle>
              {mitWohnung && (
                <Zelle className="hidden text-gedaempft md:table-cell">
                  <Link href={einheitAbschnittHref(a.wohnung.id, "abrechnungen")} className="underline-offset-4 hover:underline">
                    {a.wohnung.wohnobjekt.name} · {a.wohnung.bezeichnung}
                  </Link>
                </Zelle>
              )}
              <Zelle className="hidden sm:table-cell">
                <Abzeichen ton={status.ton}>{status.text}</Abzeichen>
              </Zelle>
              <Zelle rechts className="hidden lg:table-cell">
                {formatiereEuro(a.gesamtCent) || "–"}
              </Zelle>
              <Zelle rechts className={a.ergebnisCent !== null && a.ergebnisCent < 0 ? "text-erfolg" : undefined}>
                {formatiereEuro(a.ergebnisCent) || "–"}
              </Zelle>
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
