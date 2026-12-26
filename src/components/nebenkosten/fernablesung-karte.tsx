// Karte „Verbrauchserfassung fernablesbar?“ im Reiter „Geld“ des Wohnobjekts (Paket „stichtage“): Antwort, Quelle, monatliche
// Verbrauchsinformation und, auf Knopfdruck, eine Aufgabe „Messdienst fragen“. Die Karte erinnert nicht selbst.

import { legeAufgabeAnAktion } from "@/app/(app)/aufgaben/aktionen";
import { setzeFernablesungAktion } from "@/app/(app)/wohnobjekte/aktionen";
import { AufgabeDialog } from "@/components/aufgaben/aufgabe-dialog";
import { aufgabenOptionen } from "@/components/aufgaben/felder";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { datumZuEingabe, formatiereDatum, heute as heuteBerechnen } from "@/lib/datum";
import { FERNABLESBAR_ANTWORTEN, FERNABLESBAR_TEXT, fernablesungLage, fernablesungOffen, WEG_ZUSATZ } from "@/lib/nebenkosten/fernablesung";
import type { Akteur } from "@/server/access/regeln";
import { aufgabenAuswahl } from "@/server/dienste/aufgaben";
import { holeFernablesung } from "@/server/dienste/fernablesung";

export async function FernablesungKarte({ akteur, wohnobjektId, schreiben }: { akteur: Akteur; wohnobjektId: string; schreiben: boolean }) {
  const o = await holeFernablesung(akteur, wohnobjektId);
  const heute = heuteBerechnen();
  const offen = fernablesungOffen(o.fernablesbar);
  const lage = fernablesungLage(o, heute);
  const auswahl = schreiben && offen ? await aufgabenAuswahl(akteur, { art: "wohnobjekt", id: o.id }) : null;
  return (
    <Karte className="self-start" data-testid="fernablesung-karte">
      <KarteKopf
        titel="Verbrauchserfassung fernablesbar?"
        beschreibung="Zähler und Heizkostenverteiler bei zentraler Heizung oder Warmwasserversorgung."
        aktionen={
          schreiben && (
            <FormularDialog
              adresse="verbrauchserfassung"
              knopf={o.fernablesbar ? "Ändern" : "Beantworten"}
              icon="stift"
              titel="Verbrauchserfassung fernablesbar?"
              beschreibung="„Nicht nötig“ passt, wenn es keine zentrale Heizung oder Warmwasserversorgung gibt oder eine Ausnahme greift; den Grund bitte in die Notiz."
              aktion={setzeFernablesungAktion}
              felder={[
                { name: "fernablesbar", beschriftung: "Aus der Ferne ablesbar?", typ: "auswahl", leer: "nicht beantwortet", optionen: FERNABLESBAR_ANTWORTEN.map((a) => ({ wert: a, text: FERNABLESBAR_TEXT[a] })), breit: true },
                { name: "fernablesbarAm", beschriftung: "Stand", typ: "datum" },
                { name: "fernablesbarQuelle", beschriftung: "Quelle", platzhalter: "z. B. laut Messdienst" },
                {
                  name: "verbrauchsinfo",
                  beschriftung: "Monatliche Verbrauchsinformation",
                  typ: "auswahl",
                  leer: "nicht angegeben",
                  optionen: [
                    { wert: "ja", text: "wird verschickt" },
                    { wert: "nein", text: "wird nicht verschickt" },
                  ],
                  hinweis: "§ 6a HeizkostenV: mit fernablesbaren Geräten jeden Monat",
                  nurWenn: { feld: "fernablesbar", werte: ["JA"] },
                },
                { name: "verbrauchsinfoVon", beschriftung: "Verschickt von", platzhalter: "z. B. Messdienst per App", nurWenn: { feld: "fernablesbar", werte: ["JA"] } },
                { name: "fernablesbarNotiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
              ]}
              werte={{
                fernablesbar: o.fernablesbar ?? "",
                fernablesbarAm: datumZuEingabe(o.fernablesbar ? o.fernablesbarAm : heute),
                fernablesbarQuelle: o.fernablesbarQuelle ?? "",
                fernablesbarNotiz: o.fernablesbarNotiz ?? "",
                verbrauchsinfo: o.verbrauchsinfo === null ? "" : o.verbrauchsinfo ? "ja" : "nein",
                verbrauchsinfoVon: o.verbrauchsinfoVon ?? "",
              }}
              versteckt={{ id: o.id, baseVersion: String(o.version) }}
            />
          )
        }
      />
      <KarteInhalt className="space-y-3 text-sm">
        <Datenliste
          eintraege={[
            { titel: "Antwort", wert: o.fernablesbar ? FERNABLESBAR_TEXT[o.fernablesbar] : "nicht beantwortet" },
            { titel: "Stand", wert: o.fernablesbarAm ? formatiereDatum(o.fernablesbarAm) : null },
            { titel: "Quelle", wert: o.fernablesbarQuelle, breit: true },
            ...(o.fernablesbar === "JA"
              ? [{ titel: "Monatliche Verbrauchsinformation", wert: o.verbrauchsinfo === null ? "nicht angegeben" : o.verbrauchsinfo ? `wird verschickt${o.verbrauchsinfoVon ? ` (${o.verbrauchsinfoVon})` : ""}` : "wird nicht verschickt", breit: true }]
              : []),
            { titel: "Notiz", wert: o.fernablesbarNotiz, aufklappbar: true, breit: true },
          ]}
        />
        {lage && <p className="lesebreite text-warnung">{lage}</p>}
        {lage && o.weg && <p className="lesebreite text-gedaempft">{WEG_ZUSATZ}</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {auswahl && (
            <AufgabeDialog
              adresse="verbrauchserfassung-aufgabe"
              knopf="Aufgabe „Messdienst fragen“ anlegen"
              icon="plus"
              titel="Aufgabe anlegen"
              beschreibung="am Wohnobjekt (nicht einer Einheit zugeordnet)"
              aktion={legeAufgabeAnAktion}
              optionen={aufgabenOptionen(auswahl)}
              ortFest={`wohnobjekt:${o.id}`}
              werte={{
                titel: o.weg ? "Hausverwaltung oder Messdienst fragen: Geräte fernablesbar?" : "Messdienst fragen: Geräte fernablesbar?",
                kategorie: "Heizung",
                beschreibung: "Sind alle Zähler und Heizkostenverteiler aus der Ferne ablesbar (§ 5 Abs. 3 HeizkostenV)? Wenn nein: Wann werden sie getauscht? Wer verschickt die monatliche Verbrauchsinformation (§ 6a HeizkostenV)?",
              }}
              absenden="Anlegen"
            />
          )}
          <Verweis href="/wissen/heizkosten">Mehr im Wissen</Verweis>
        </div>
      </KarteInhalt>
    </Karte>
  );
}
