// Zusammenfassung eines Imports (Paket „konto“): Zahlen, automatisch gebuchte Umsätze mit „Zurücknehmen“ und der
// Weg zur Prüfliste dieses Imports.

import type { Metadata } from "next";
import Link from "next/link";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { formatiereDatum, formatiereZeitpunkt } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { VORSCHLAG_ART_TEXT } from "@/lib/kontoabgleich/typen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfUnterangabeLoeschen } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { holeKontoimport } from "@/server/dienste/kontoabgleich";
import { zuruecknehmenAktion } from "../../aktionen";

export const metadata: Metadata = { title: "Kontoauszug eingelesen" };

function zahl(n: number, eins: string, viele: string) {
  return `${n} ${n === 1 ? eins : viele}`;
}

export default async function ImportSeite({ params }: PageProps<"/kontoabgleich/import/[id]">) {
  const akteur = await akteurFuerSeite();
  const { id } = await params;
  const i = await oder404(holeKontoimport(akteur, id));
  const zuruecknehmen = darfUnterangabeLoeschen(akteur);
  const gesamt = i.zeilen;
  return (
    <>
      <Seitenkopf
        vorzeile={<Link href="/kontoabgleich?reiter=importe">Kontoabgleich › Importe</Link>}
        titel={i.dateiname}
        beschreibung={`Eingelesen ${formatiereZeitpunkt(i.erstelltAm)}${i.vonDatum && i.bisDatum ? ` · Umsätze vom ${formatiereDatum(i.vonDatum)} bis ${formatiereDatum(i.bisDatum)}` : ""}${i.kontoMaske ? ` · Konto ${i.kontoMaske}` : ""}`}
      />
      <Karte className="mb-6">
        <KarteInhalt>
          <p className="text-base font-medium" data-zusammenfassung>
            {zahl(gesamt, "Zeile", "Zeilen")}: {i.gebucht} gebucht, {i.bekannt} schon bekannt, {i.pruefung} zur Prüfung, {i.uebergangen} übergangen
            {i.fehlerhaft > 0 ? `, ${i.fehlerhaft} nicht lesbar` : ""}
          </p>
          {/* Paket „konto2“: Fälle, die nicht gebucht wurden, weil sie möglicherweise schon gebucht sind */}
          {i.befunde.monat + i.befunde.jahresbetrag + i.befunde.doppelzahlung > 0 && (
            <p className="mt-1 text-sm text-warnung" data-befunde>
              Davon nicht automatisch gebucht, weil möglicherweise schon gebucht:{" "}
              {[
                i.befunde.monat > 0 && `${i.befunde.monat} mit Buchung im selben Monat`,
                i.befunde.jahresbetrag > 0 && `${i.befunde.jahresbetrag} mit erfasstem Jahresbetrag`,
                i.befunde.doppelzahlung > 0 && `${i.befunde.doppelzahlung} mögliche Doppelzahlung${i.befunde.doppelzahlung === 1 ? "" : "en"}`,
              ]
                .filter(Boolean)
                .join(", ")}
              {"."}
            </p>
          )}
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
        <KarteKopf titel={`Automatisch gebucht (${i.automatisch.filter((u) => u.status === "GEBUCHT").length})`} beschreibung="Sichere Treffer: bekannte IBAN und passender Betrag, im selben Monat nichts derselben Art schon gebucht. Einzeln zurücknehmen löscht die dabei angelegten Buchungen." />
        <KarteInhalt>
          {i.automatisch.length === 0 ? (
            <p className="text-sm text-gedaempft">Keine automatischen Buchungen.</p>
          ) : (
            <ul className="divide-y divide-rand">
              {i.automatisch.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm" data-automatisch={u.id}>
                  <div className="min-w-0">
                    <span className="tabular-nums text-gedaempft">{formatiereDatum(u.datum)}</span>{" "}
                    <span className="font-medium tabular-nums">{euroText(u.betragCent)}</span>{" "}
                    {u.vorschlag && <Abzeichen ton="akzent">{VORSCHLAG_ART_TEXT[u.vorschlag.art]}</Abzeichen>}{" "}
                    <span className="text-gedaempft">{[u.ziele.mietverhaeltnis, u.ziele.darlehen, u.ziele.mietverhaeltnis ? undefined : u.ziele.wohnung].filter(Boolean).map((x) => x!.text).join(" · ")}</span>
                    {/* Paket „aufteilen“: Orte und Beträge der aufgeteilten Buchung */}
                    {u.ziele.zeilen && (
                      <span className="block text-gedaempft tabular-nums" data-aufteilung-zeilen>
                        {u.ziele.zeilen.map((z) => `${z.ort.text}: ${z.betragCent === null ? "–" : euroText(z.betragCent)}`).join(" · ")}
                      </span>
                    )}
                    {u.status !== "GEBUCHT" && <Abzeichen className="ml-2">zurückgenommen</Abzeichen>}
                  </div>
                  {zuruecknehmen && u.status === "GEBUCHT" && (
                    <LoeschenDialog
                      aktion={zuruecknehmenAktion}
                      id={u.id}
                      was="Buchung"
                      knopf="Zurücknehmen"
                      titel="Automatische Buchung zurücknehmen?"
                      text={u.vorschlag?.art === "AUFTEILUNG" ? `Alle ${u.ziele.zeilen?.length ?? ""} dabei angelegten Buchungen werden gelöscht; der Umsatz kommt wieder in die Prüfliste.` : u.vorschlag?.art === "DARLEHEN" ? "Die dabei angelegten Buchungen werden gelöscht; der Umsatz kommt wieder in die Prüfliste. Die Restschuld des Darlehens bleibt auf dem Stand laut Kontoauszug." : "Die dabei angelegten Buchungen werden gelöscht; der Umsatz kommt wieder in die Prüfliste."}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
          {!zuruecknehmen && i.automatisch.length > 0 && <Meldung ton="hinweis" className="mt-3">Zurücknehmen geht nur in der Web-Oberfläche mit Bearbeitungsrecht.</Meldung>}
        </KarteInhalt>
      </Karte>
    </>
  );
}
