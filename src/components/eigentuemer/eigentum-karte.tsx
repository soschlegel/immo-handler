// Karte „Eigentümer“ an Wohnobjekt und Einheit (Paket „eigentuemer“): wirksame Eigentümer mit Anteil, an der
// Einheit mit Herkunft (vom Objekt oder abweichend festgelegt). Bearbeiten nur ADMIN (Dialog mit allen Anteilen des Ortes).

import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { ZeilenLink } from "@/components/ui/verweis";
import { formatiereAnteil, prozentText } from "@/lib/eigentum";
import type { Akteur } from "@/server/access/regeln";
import { darfVerwalten } from "@/server/access/regeln";
import { holeEigentumAmOrt } from "@/server/dienste/eigentum";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { AnteileDialog } from "./anteile-dialog";

const anteilEingabe = (bp: number) => prozentText(bp).replace(/\.00$/, "").replace(".", ",");

export async function EigentumKarte({ akteur, ort }: { akteur: Akteur; ort: { wohnobjektId: string } | { wohnungId: string } }) {
  const admin = darfVerwalten(akteur);
  const [e, alle] = await Promise.all([holeEigentumAmOrt(akteur, ort), admin ? listeEigentuemer(akteur) : Promise.resolve([])]);
  const einheit = "wohnungId" in ort;
  const beschreibung = einheit
    ? e.herkunft === "einheit"
      ? "Eigene Anteile dieser Einheit (statt der des Wohnobjekts)."
      : e.herkunft === "objekt"
        ? "Vom Wohnobjekt übernommen."
        : "Weder an der Einheit noch am Wohnobjekt zugeordnet."
    : "Gilt für alle Einheiten ohne eigene Anteile.";

  return (
    <Karte className="self-start" data-testid="eigentum-karte">
      <KarteKopf
        titel="Eigentümer"
        beschreibung={beschreibung}
        aktionen={
          admin && (
            <AnteileDialog
              ort={ort}
              stand={e.stand}
              // An einer Einheit ohne eigene Anteile startet der Dialog mit denen des Wohnobjekts als Vorlage.
              start={(e.eigene.length > 0 ? e.eigene : einheit ? e.wirksam : []).map((a) => ({ eigentuemerId: a.eigentuemerId, anteil: anteilEingabe(a.basispunkte) }))}
              eigentuemer={alle.map((x) => ({ id: x.id, name: x.name }))}
              zuruecksetzen={einheit && e.herkunft === "einheit"}
              knopf={einheit && e.herkunft !== "einheit" ? "Abweichend festlegen" : "Bearbeiten"}
            />
          )
        }
      />
      <KarteInhalt>
        {e.wirksam.length === 0 ? (
          <p className="text-sm text-gedaempft">
            Kein Eigentümer zugeordnet – in Dokumenten gelten die Angaben des Betreibers (Einstellungen).
          </p>
        ) : (
          <ul className="flex flex-col">
            {e.wirksam.map((a) => (
              <li key={a.eigentuemerId} data-linkzeile className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-1 text-sm">
                <ZeilenLink href={`/eigentuemer/${a.eigentuemerId}`} className="block min-w-0 truncate">{a.name}</ZeilenLink>
                <span className="flex shrink-0 items-center gap-2">
                  {/* „Vom Wohnobjekt übernommen.“ steht schon in der Beschreibung der Karte. */}
                  {einheit && e.herkunft === "einheit" && <Abzeichen>abweichend</Abzeichen>}
                  <span className="font-medium tabular-nums">{formatiereAnteil(a.basispunkte)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </KarteInhalt>
    </Karte>
  );
}
