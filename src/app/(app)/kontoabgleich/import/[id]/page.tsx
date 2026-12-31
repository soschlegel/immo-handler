// Zusammenfassung eines Imports (Paket „konto“): Zahlen, erledigte Umsätze (Paket „konto3“: automatisch und von Hand
// bestätigt, verknüpft, aufgeteilt) mit „Zurücknehmen“ und der Weg zur Prüfliste dieses Imports.

import type { Metadata } from "next";
import Link from "next/link";
import { ImportZusammenfassung } from "@/components/kontoabgleich/import-zusammenfassung";
import { ZuruecknehmenDialog } from "@/components/kontoabgleich/zuruecknehmen-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { formatiereDatum, formatiereZeitpunkt } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { VORSCHLAG_ART_TEXT } from "@/lib/kontoabgleich/typen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { holeKontoimport } from "@/server/dienste/kontoabgleich";

export const metadata: Metadata = { title: "Kontoauszug eingelesen" };

export default async function ImportSeite({ params }: PageProps<"/kontoabgleich/import/[id]">) {
  const akteur = await akteurFuerSeite();
  const { id } = await params;
  const i = await oder404(holeKontoimport(akteur, id));
  // Paket „konto3“: Zurücknehmen mit denselben Rechten wie Bestätigen
  const schreiben = darfSchreiben(akteur);
  return (
    <>
      <Seitenkopf
        vorzeile={<Verweis imText href="/kontoabgleich?reiter=importe">Kontoabgleich › Importe</Verweis>}
        titel={i.dateiname}
        beschreibung={`Eingelesen ${formatiereZeitpunkt(i.erstelltAm)}${i.vonDatum && i.bisDatum ? ` · Umsätze vom ${formatiereDatum(i.vonDatum)} bis ${formatiereDatum(i.bisDatum)}` : ""}${i.kontoMaske ? ` · Konto ${i.kontoMaske}` : ""}`}
      />
      <Karte className="mb-6">
        <KarteInhalt>
          <ImportZusammenfassung i={i} />
          <div className="mt-3 flex flex-wrap gap-2">
            {i.pruefung > 0 && (
              <Link href={`/kontoabgleich?import=${i.id}`} className={buttonKlassen("primaer", "klein")}>
                Zur Prüfliste
              </Link>
            )}
            <Link href="/kontoabgleich" className={buttonKlassen("sekundaer", "klein")}>
              Weiteren Kontoauszug einlesen
            </Link>
          </div>
        </KarteInhalt>
      </Karte>
      <Karte>
        <KarteKopf
          titel={`Erledigt (${i.erledigt.length})`}
          beschreibung="Gebuchte und verknüpfte Umsätze dieses Imports – automatisch (sichere Treffer) oder in der Prüfliste bestätigt. Zurücknehmen löscht die Buchungen, die der Umsatz angelegt hat; vorher vorhandene, nur verknüpfte bleiben."
        />
        <KarteInhalt>
          {i.erledigt.length === 0 ? (
            <p className="text-sm text-gedaempft">Noch nichts gebucht oder verknüpft.</p>
          ) : (
            <ul className="divide-y divide-rand">
              {i.erledigt.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm" data-erledigt={u.id} {...(u.automatisch ? { "data-automatisch": u.id } : {})}>
                  <div className="min-w-0">
                    <span className="tabular-nums text-gedaempft">{formatiereDatum(u.datum)}</span>{" "}
                    <span className="font-medium tabular-nums">{euroText(u.betragCent)}</span>{" "}
                    {u.vorschlag && <Abzeichen ton="akzent">{VORSCHLAG_ART_TEXT[u.vorschlag.art]}</Abzeichen>}{" "}
                    <Abzeichen>{u.status === "VERKNUEPFT" ? (u.automatisch ? "automatisch verknüpft" : "verknüpft") : u.automatisch ? "automatisch" : "bestätigt"}</Abzeichen>{" "}
                    <span className="text-gedaempft">{[u.ziele.mietverhaeltnis, u.ziele.darlehen, u.ziele.mietverhaeltnis ? undefined : u.ziele.wohnung].filter(Boolean).map((x) => x!.text).join(" · ")}</span>
                    {/* Paket „abgleich“: verknüpfte Buchungen mit ihrem Anteil */}
                    {u.status === "VERKNUEPFT" && u.anteile.length > 0 && (
                      <span className="block text-gedaempft tabular-nums" data-anteile>
                        {u.anteile.map((a, j) => (
                          <span key={a.id}>
                            {j > 0 && " · "}
                            {euroText(a.anteilCent)} aus{" "}
                            <Verweis imText href={a.href}>
                              {a.text} vom {formatiereDatum(a.datum)}
                            </Verweis>
                            {a.anteilCent !== a.betragCent && ` (${euroText(a.betragCent)}, noch ${euroText(a.restCent)} offen)`}
                          </span>
                        ))}
                      </span>
                    )}
                    {/* Paket „aufteilen“: Orte und Beträge der aufgeteilten Buchung */}
                    {u.ziele.zeilen && (
                      <span className="block text-gedaempft tabular-nums" data-aufteilung-zeilen>
                        {u.ziele.zeilen.map((z) => `${z.ort.text}: ${z.betragCent === null ? "–" : euroText(z.betragCent)}`).join(" · ")}
                      </span>
                    )}
                  </div>
                  {schreiben && <ZuruecknehmenDialog id={u.id} beschreibung={`${formatiereDatum(u.datum)} · ${euroText(u.betragCent)}${u.vorschlag ? ` · ${VORSCHLAG_ART_TEXT[u.vorschlag.art]}` : ""}`} />}
                </li>
              ))}
            </ul>
          )}
        </KarteInhalt>
      </Karte>
    </>
  );
}
