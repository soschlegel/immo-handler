import { Abzeichen } from "@/components/ui/abzeichen";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenLink } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { abrechnungTitel, STATUS } from "./felder";

export interface AbrechnungsZeile {
  id: string;
  art: string;
  jahr: number;
  status: string;
  zeitraumVon: Date;
  zeitraumBis: Date;
  vorauszahlungenCent: number | null;
  gesamtCent: number | null;
  ergebnisCent: number | null;
  wohnung: { id: string; bezeichnung: string; wohnobjekt: { name: string } };
  mietverhaeltnis: { mieter: { name: string }[] } | null;
}

/** Abrechnungen als Tabelle; `mitWohnung` zeigt Wohnobjekt und Wohnung (in Listen über alle Wohnungen). */
export function AbrechnungsTabelle({ abrechnungen, mitWohnung = false }: { abrechnungen: AbrechnungsZeile[]; mitWohnung?: boolean }) {
  return (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          <KopfZelle>Abrechnung</KopfZelle>
          {mitWohnung && <KopfZelle className="hidden @2xl:table-cell">Einheit</KopfZelle>}
          {mitWohnung && <KopfZelle className="hidden @6xl:table-cell">Mieter</KopfZelle>}
          <KopfZelle className="hidden @6xl:table-cell">Zeitraum</KopfZelle>
          <KopfZelle className="hidden @lg:table-cell">Status</KopfZelle>
          <KopfZelle rechts className="hidden @3xl:table-cell">
            Gesamt
          </KopfZelle>
          <KopfZelle rechts className="hidden @6xl:table-cell">
            Vorauszahlungen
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
                <ZeilenLink href={`/abrechnungen/${a.id}`}>{abrechnungTitel(a)}</ZeilenLink>
                {mieter && <span className={cn("block text-xs text-gedaempft", mitWohnung && "@6xl:hidden")}>an {mieter}</span>}
                {mitWohnung && (
                  <span className="block text-xs text-gedaempft @2xl:hidden">
                    {a.wohnung.wohnobjekt.name} · {a.wohnung.bezeichnung}
                  </span>
                )}
                <span className="mt-1 block @lg:hidden">
                  <Abzeichen ton={status.ton}>{status.text}</Abzeichen>
                </span>
              </Zelle>
              {mitWohnung && (
                <Zelle className="hidden text-gedaempft @2xl:table-cell">
                  {a.wohnung.wohnobjekt.name} · {a.wohnung.bezeichnung}
                </Zelle>
              )}
              {mitWohnung && <Zelle className="hidden text-gedaempft @6xl:table-cell">{mieter || "–"}</Zelle>}
              <Zelle className="hidden whitespace-nowrap text-gedaempft tabular-nums @6xl:table-cell">
                {formatiereDatum(a.zeitraumVon)} – {formatiereDatum(a.zeitraumBis)}
              </Zelle>
              <Zelle className="hidden @lg:table-cell">
                <Abzeichen ton={status.ton}>{status.text}</Abzeichen>
              </Zelle>
              <Zelle rechts className="hidden @3xl:table-cell">
                {formatiereEuro(a.gesamtCent) || "–"}
              </Zelle>
              <Zelle rechts className="hidden @6xl:table-cell">
                {formatiereEuro(a.vorauszahlungenCent) || "–"}
              </Zelle>
              <Zelle rechts className={cn("whitespace-nowrap", a.ergebnisCent !== null && a.ergebnisCent < 0 && "text-erfolg")}>
                {formatiereEuro(a.ergebnisCent) || "–"}
              </Zelle>
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
