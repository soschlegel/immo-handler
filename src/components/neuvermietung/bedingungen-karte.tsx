import { FormularLink } from "@/components/formular/formular-link";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { umlageKurz } from "@/lib/mietvertrag/umlage";
import type { vertragsbedingungenStand } from "@/server/dienste/vertragsbedingungen";

const ZUSTAND = { RENOVIERT: "renoviert", UNRENOVIERT: "unrenoviert", BESCHREIBUNG: "mit Beschreibung", "": null } as const;

/** Kurzfassung der Vertragsbedingungen an der Neuvermietung. */
export function BedingungenKarte({ id, stand, bearbeiten }: { id: string; stand: Awaited<ReturnType<typeof vertragsbedingungenStand>>; bearbeiten: boolean }) {
  const a = stand.angaben;
  return (
    <Karte data-testid="bedingungen-karte">
      <KarteKopf
        titel="Vertragsbedingungen"
        beschreibung={stand.gespeichert ? "Grundlage für Entwurf fürs Amt und Mietvertrag." : "Noch nicht festgelegt. Der Entwurf entsteht mit den Standardwerten der Vorlage."}
        aktionen={
          <FormularLink href={`/neuvermietungen/${id}/bedingungen`} icon={bearbeiten ? "stift" : undefined}>
            {!bearbeiten ? "Ansehen" : stand.gespeichert ? "Ändern" : "Festlegen"}
          </FormularLink>
        }
      />
      {stand.gespeichert && (
        <KarteInhalt>
          <Datenliste
            eintraege={[
              { titel: "Zustand bei Übergabe", wert: ZUSTAND[a.zustand.art] },
              { titel: "Schönheitsreparaturen", wert: a.schoenheitsreparaturen === "MIETER" ? "Mieter, nach Bedarf" : "Vermieter (Gesetz)" },
              { titel: "Kleinreparaturen", wert: a.kleinreparaturen.aktiv ? `Mieter, bis ${a.kleinreparaturen.einzel} € je Fall` : "Vermieter" },
              { titel: "Umlageschlüssel", wert: umlageKurz(a.betriebskosten), breit: true },
              ...(a.strom.aktiv ? [{ titel: "Strom der Wohnung", wert: "aus einer Anlage des Hauses, in der Vorauszahlung auf Betriebskosten enthalten", breit: true }] : []),
              ...(a.betriebskosten.sonstige.trim() ? [{ titel: "Sonstige Betriebskosten", wert: a.betriebskosten.sonstige, breit: true }] : []),
            ]}
          />
        </KarteInhalt>
      )}
    </Karte>
  );
}
