import { aendereAngebotAktion } from "@/app/(app)/neuvermietungen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { MehrImWissen } from "@/components/wissen/mehr-im-wissen";
import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { schwelleVorschlag } from "@/lib/interessenten/link";
import { bruttokaltmieteCent, EINKOMMENS_FRAGE_TEXT, gesamtmieteCent, TIERE_TEXT, vorauszahlungCent } from "@/lib/neuvermietung/angebot";
import type { NeuvermietungZeile } from "@/server/dienste/neuvermietungen";
import { ANGEBOT_ADRESSE, ANGEBOT_ALLE_FELDER, angebotWerte } from "./felder";

const euro = (c: number | null) => (c === null ? null : euroText(c));

/** Das Angebot der Neuvermietung mit „Ändern“ und dem Weg zur Ermittlung aus der letzten Nebenkostenabrechnung. */
export function AngebotKarte({ n, bearbeiten }: { n: NeuvermietungZeile; bearbeiten: boolean }) {
  const summe = vorauszahlungCent(n);
  const zeigt = [n.linkAnschrift && "Anschrift (ab der Selbstauskunft)", n.linkZimmer && "Zimmer", n.linkFlaeche && "Wohnfläche"].filter(Boolean).join(", ");
  const schwelle = n.schwelleCent ?? schwelleVorschlag(n.kaltmieteCent, summe);
  return (
    <Karte data-testid="angebot-karte">
      <KarteKopf
        titel="Angebot"
        beschreibung={n.offen ? "Gilt für neue Links, das Exposé, das Mietangebot und die Übernahme als Mieter." : undefined}
        aktionen={
          bearbeiten && (
            <FormularDialog
              adresse={ANGEBOT_ADRESSE}
              knopf="Ändern"
              icon="stift"
              titel="Angebot ändern"
              beschreibung="Schon erzeugte Links behalten ihre Werte."
              aktion={aendereAngebotAktion}
              felder={ANGEBOT_ALLE_FELDER}
              werte={angebotWerte(n)}
              versteckt={{ id: n.id, baseVersion: String(n.version) }}
            />
          )
        }
      />
      <KarteInhalt className="flex flex-col gap-4">
        <Datenliste
          eintraege={[
            { titel: "Kaltmiete", wert: euro(n.kaltmieteCent) },
            { titel: n.aufteilungPruefen ? "Nebenkosten (Aufteilung prüfen)" : "Kalte Nebenkosten", wert: euro(n.kalteNebenkostenCent) },
            ...(bruttokaltmieteCent(n) !== null ? [{ titel: "Bruttokaltmiete", wert: euro(bruttokaltmieteCent(n)) }] : []),
            { titel: "Heizkosten", wert: euro(n.heizkostenCent) },
            ...(n.haushaltsstromCent !== null ? [{ titel: "Haushaltsstrom", wert: euro(n.haushaltsstromCent) }] : []),
            { titel: "Gesamtmiete", wert: euro(gesamtmieteCent(n)) },
            { titel: "Kaution", wert: euro(n.kautionCent) },
            { titel: "Frei ab", wert: n.freiAb ? formatiereDatum(n.freiAb) : "nach Vereinbarung" },
            { titel: "Haustiere", wert: n.tiere ? TIERE_TEXT[n.tiere] : null },
            { titel: "Links zeigen", wert: zeigt || "nur den Ort", breit: true },
            {
              titel: "Frage nach dem Einkommen",
              wert: n.einkommensFrage === "SCHWELLE" ? `Ob ein Betrag erreicht wird${schwelle ? `: ${euroText(schwelle)}${n.schwelleCent === null ? " (Vorschlag)" : ""}` : ""}` : EINKOMMENS_FRAGE_TEXT.BETRAG,
              breit: true,
            },
            ...(n.notiz ? [{ titel: "Interne Notiz", wert: n.notiz, aufklappbar: true as const }] : []),
          ]}
        />
        {bearbeiten && <Verweis href={`/neuvermietungen/${n.id}/ermittlung`} className="self-start text-sm">Nebenkosten aus der letzten Abrechnung ermitteln</Verweis>}
        <MehrImWissen href="/wissen/mietpreisbremse" />
      </KarteInhalt>
    </Karte>
  );
}
