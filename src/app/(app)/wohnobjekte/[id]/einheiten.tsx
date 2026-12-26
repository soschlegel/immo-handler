// Einheiten des Wohnobjekts: als Tabelle (Reiter „Einheiten“, beim Kaufkandidaten auf der Übersicht) und als kurze Karte.

import { DoorOpen } from "lucide-react";
import { FormularLink } from "@/components/formular/formular-link";
import { dezimal } from "@/components/stammdaten/werte";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { KurzTabelle } from "@/components/ui/kurz-tabelle";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { KARTE_UNTEN, KopfZelle, Zeile, Zelle } from "@/components/ui/tabelle";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { formatiereDatum } from "@/lib/datum";
import { formularSeite } from "@/lib/formular/adresse";
import { euroText, formatiereEuro } from "@/lib/geld";
import { SICHTBAR, SICHTBAR_HAUPTLISTE } from "@/lib/kurzliste";
import { einheitText } from "@/lib/nutzung";
import { objektReiterHref } from "@/lib/objekt-reiter";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import type { Objekt, ObjektAngaben } from "./objekt";

type Einheit = Objekt["wohnungen"][number];

function EinheitAnlegen({ objektId }: { objektId: string }) {
  return (
    <FormularLink href={formularSeite("/wohnungen/neu", { wohnobjekt: objektId })} icon="plus">
      Einheit anlegen
    </FormularLink>
  );
}

/** Mieter bzw. „selbst genutzt“ oder „leer“. */
function Nutzung({ w, mitMieter }: { w: Einheit; mitMieter: boolean }) {
  const mv = w.aktuellesMietverhaeltnis;
  if (mv) return <>{mitMieter ? mv.mieter.map((m) => m.name).join(", ") : "vermietet"}</>;
  if (w.nutzung === "selbst") return <Abzeichen>selbst genutzt{w.selbstSeit && ` seit ${formatiereDatum(w.selbstSeit)}`}</Abzeichen>;
  return <Abzeichen ton="warnung">leer</Abzeichen>;
}

export function EinheitenTabelle({ akteur, objekt, rechte }: ObjektAngaben) {
  const sichtbar = sichtbarFuer(akteur);
  const mitMieter = sichtbar("mietverhaeltnisse");
  const mitMiete = sichtbar("mietkonto");
  // Neutraler Begriff „Einheit“: Wohnung, Haus oder Stellplatz (Paket „Häuser“).
  const anlegen = rechte.schreiben ? <EinheitAnlegen objektId={objekt.id} /> : null;
  return (
    <section aria-labelledby="einheiten-titel" className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 id="einheiten-titel" className="text-base font-semibold tracking-tight">
          Einheiten
        </h2>
        {objekt.wohnungen.length > 0 && anlegen}
      </div>
      {objekt.wohnungen.length === 0 ? (
        <LeererZustand icon={DoorOpen} titel="Noch keine Einheit" aktion={anlegen} className="py-10" />
      ) : (
        <KurzTabelle
          grenze={SICHTBAR_HAUPTLISTE}
          kopf={
            <tr>
              <KopfZelle>Einheit</KopfZelle>
              <KopfZelle className={spalte("einheitenAmObjekt", "flaeche")}>Fläche</KopfZelle>
              <KopfZelle>{mitMieter ? "Mieter" : "Nutzung"}</KopfZelle>
              {mitMiete && (
                <KopfZelle rechts className={spalte("einheitenAmObjekt", "kaltmiete")}>
                  Kaltmiete
                </KopfZelle>
              )}
            </tr>
          }
          zeilen={objekt.wohnungen.map((w) => {
            const mv = w.aktuellesMietverhaeltnis;
            return (
              <Zeile key={w.id}>
                <Zelle>
                  <ZeilenLink href={`/wohnungen/${w.id}`}>{w.bezeichnung}</ZeilenLink>
                  <span className="block text-xs text-gedaempft">
                    {einheitText(w.art)}
                    {w.lage && ` · ${w.lage}`}
                  </span>
                </Zelle>
                <Zelle className={`${spalte("einheitenAmObjekt", "flaeche")} text-gedaempft`}>{w.wohnflaecheQm ? `${dezimal(w.wohnflaecheQm)} m²` : "–"}</Zelle>
                <Zelle className={KARTE_UNTEN}>
                  <Nutzung w={w} mitMieter={mitMieter} />
                  {mv && mitMiete && <span className={`${stattSpalte("einheitenAmObjekt", "kaltmiete")} block text-xs text-gedaempft tabular-nums`}>{formatiereEuro(mv.kaltmieteCent)}</span>}
                </Zelle>
                {mitMiete && (
                  <Zelle rechts className={spalte("einheitenAmObjekt", "kaltmiete")}>
                    {mv ? formatiereEuro(mv.kaltmieteCent) : "–"}
                  </Zelle>
                )}
              </Zeile>
            );
          })}
        />
      )}
    </section>
  );
}

/** Kurz auf der Übersicht: Zahlen und die ersten Einheiten, der Rest im Reiter. */
export function EinheitenKarte({ akteur, objekt, rechte }: ObjektAngaben) {
  const sichtbar = sichtbarFuer(akteur);
  const alle = objekt.wohnungen;
  const vermietet = alle.filter((w) => w.aktuellesMietverhaeltnis);
  const selbst = alle.filter((w) => !w.aktuellesMietverhaeltnis && w.nutzung === "selbst").length;
  const leer = alle.length - vermietet.length - selbst;
  const miete = vermietet.reduce((summe, w) => summe + w.aktuellesMietverhaeltnis!.kaltmieteCent, 0);
  return (
    <Karte data-testid="objekt-einheiten">
      <KarteKopf
        titel={alle.length > 0 ? `Einheiten (${alle.length})` : "Einheiten"}
        beschreibung={
          alle.length > 0
            ? [vermietet.length > 0 && `${vermietet.length} vermietet`, selbst > 0 && `${selbst} selbst genutzt`, leer > 0 && `${leer} leer`, miete > 0 && sichtbar("mietkonto") && `${euroText(miete)} Kaltmiete im Monat`].filter(Boolean).join(" · ")
            : undefined
        }
        aktionen={alle.length > SICHTBAR && <Verweis href={objektReiterHref(objekt.id, "einheiten")} scroll={false} className="text-sm">Alle {alle.length}</Verweis>}
      />
      {alle.length === 0 ? (
        <KarteInhalt>
          <LeererZustand icon={DoorOpen} titel="Noch keine Einheit" aktion={rechte.schreiben ? <EinheitAnlegen objektId={objekt.id} /> : null} className="py-6" />
        </KarteInhalt>
      ) : (
        <ul className="divide-y divide-rand">
          {alle.slice(0, SICHTBAR).map((w) => (
            <li key={w.id} data-linkzeile className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-2.5 text-sm">
              <ZeilenLink href={`/wohnungen/${w.id}`}>{w.bezeichnung}</ZeilenLink>
              <span className="min-w-0 truncate text-gedaempft">
                <Nutzung w={w} mitMieter={sichtbar("mietverhaeltnisse")} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Karte>
  );
}
