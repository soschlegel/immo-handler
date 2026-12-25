import type { Metadata } from "next";
import Link from "next/link";
import { Abschnitt, Abschnitte } from "@/components/einstellungen/abschnitt";
import { GeraetMitteilungen } from "@/components/erinnerungen/geraet-mitteilungen";
import { DatenFormular } from "@/components/formular/daten-formular";
import type { FeldDefinition } from "@/components/formular/typen";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { ANLASS_SCHALTER, SCHALTER_TEXT } from "@/lib/erinnerungen/anlaesse";
import { MIETER_ANLASS } from "@/lib/erinnerungen/mieter-anlaesse";
import { VORLAUF_MAX } from "@/lib/erinnerungen/einstellungen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { holeErinnerungsEinstellungen } from "@/server/dienste/erinnerungen";
import { holeMitteilungsZustand } from "@/server/dienste/erinnerungen-geraete";
import { setzeMieterMitteilungenErlaubtAktion, setzeMitteilungenErlaubtAktion, speichereErinnerungsEinstellungenAktion } from "./aktionen";

export const metadata: Metadata = { title: "Erinnerungen · Einstellungen" };

const STUNDEN = Array.from({ length: 24 }, (_, i) => ({ wert: String(i), text: `${String(i).padStart(2, "0")}:00 Uhr` }));
const janein = (b: boolean) => (b ? "ja" : "nein");

/** Bereich „Erinnerungen“ (alle Rollen der Verwaltung, nur die eigene Person; Schalter der Installation nur ADMIN). */
export default async function EinstellungenErinnerungenSeite() {
  const akteur = await akteurFuerSeite();
  const admin = darfVerwalten(akteur);
  const [e, mitteilungen] = await Promise.all([holeErinnerungsEinstellungen(akteur), holeMitteilungsZustand(akteur)]);

  const felder: FeldDefinition[] = [
    ...ANLASS_SCHALTER.map((a): FeldDefinition => ({ name: a, beschriftung: SCHALTER_TEXT[a].titel, hinweis: SCHALTER_TEXT[a].hinweis, typ: "schalter" })),
    { name: "vertragVorlaufTage", beschriftung: "Vorlauf für Kündigungstermine (Tage)", typ: "zahl", hinweis: `1 bis ${VORLAUF_MAX} Tage vor dem Termin.` },
    { name: "mitteilungen", beschriftung: "Mitteilungen am Gerät", typ: "schalter", hinweis: "Neue Hinweise zusätzlich als Mitteilung an die Geräte, auf denen Sie es unten einschalten.", breit: true },
    {
      name: "einzelheiten",
      beschriftung: "Mitteilungen mit Einzelheiten",
      typ: "schalter",
      hinweis: "Sonst neutral („Ein Mietverhältnis ist im Rückstand“). Mit Einzelheiten stehen Namen von Mietern, Beträge und Titel auf dem Sperrbildschirm und laufen verschlüsselt über den Push-Dienst des Browser-Herstellers.",
      breit: true,
    },
    { name: "ruheVon", beschriftung: "Ruhezeit von", typ: "auswahl", optionen: STUNDEN, hinweis: "In der Ruhezeit kommt nichts; danach gebündelt. Gleiche Uhrzeiten: keine Ruhezeit." },
    { name: "ruheBis", beschriftung: "Ruhezeit bis", typ: "auswahl", optionen: STUNDEN },
  ];
  const werte: Record<string, string> = {
    ...Object.fromEntries(ANLASS_SCHALTER.map((a) => [a, janein(e.anlaesse[a])])),
    vertragVorlaufTage: String(e.vertragVorlaufTage),
    mitteilungen: janein(e.mitteilungen),
    einzelheiten: janein(e.einzelheiten),
    ruheVon: String(e.ruheVon),
    ruheBis: String(e.ruheBis),
  };

  return (
    <Abschnitte>
      <Abschnitt
        id="anlaesse"
        titel="Woran die App erinnert"
        beschreibung={
          <>
            Gilt nur für Sie und nur für Objekte, die Sie sehen. Die Hinweise stehen unter{" "}
            <Link href="/was-steht-an" className="underline underline-offset-4">
              Was steht an
            </Link>{" "}
            (Glocke); die App prüft alle 15 Minuten.
          </>
        }
      >
        <Karte>
          <KarteInhalt>
            <DatenFormular aktion={speichereErinnerungsEinstellungenAktion} felder={felder} werte={werte} rueckmeldung="Gespeichert" />
          </KarteInhalt>
        </Karte>
      </Abschnitt>

      <Abschnitt
        id="geraete"
        titel="Mitteilungen auf diesem Gerät"
        beschreibung="Die Mitteilung läuft verschlüsselt über den Push-Dienst des Browser-Herstellers (Google, Apple, Mozilla oder Microsoft). Auf dem iPhone nur in der installierten App."
      >
        <GeraetMitteilungen erlaubt={mitteilungen.erlaubt} schluessel={mitteilungen.schluessel} geraete={mitteilungen.geraete} />
      </Abschnitt>

      {admin && (
        <Abschnitt
          id="installation"
          titel="Für die ganze Installation"
          beschreibung="Nur Administratoren. Ausgeschaltet geht keine Mitteilung mehr an einen Push-Dienst und kein Gerät lässt sich anmelden; Hinweise in der App bleiben."
        >
          <Karte>
            <KarteInhalt>
              <DatenFormular
                aktion={setzeMitteilungenErlaubtAktion}
                felder={[{ name: "erlaubt", beschriftung: "Mitteilungen am Gerät erlauben", typ: "schalter", breit: true }]}
                werte={{ erlaubt: janein(mitteilungen.erlaubt) }}
                rueckmeldung="Gespeichert"
              />
            </KarteInhalt>
          </Karte>
          <Karte className="mt-4" data-testid="mieter-mitteilungen-schalter">
            <KarteInhalt>
              <DatenFormular
                aktion={setzeMieterMitteilungenErlaubtAktion}
                felder={[
                  {
                    name: "mieterErlaubt",
                    beschriftung: "Mieter per Push über Neues zu Schadensmeldungen benachrichtigen",
                    typ: "schalter",
                    breit: true,
                    hinweis: `Nur Mieter, die es in ihrem Bereich unter „Konto“ einschalten. Der Text ist immer derselbe und nennt nichts aus der Meldung: „${MIETER_ANLASS["schaden-neues"].titel}“ – „${MIETER_ANLASS["schaden-neues"].text}“ Mehrere Änderungen kurz nacheinander ergeben eine Mitteilung; zwischen ${MIETER_ANLASS["schaden-neues"].ruheVon} und ${MIETER_ANLASS["schaden-neues"].ruheBis} Uhr kommt keine, sie folgt am Morgen. Ausgeschaltet bleibt nur der Hinweis im Mieterbereich.${mitteilungen.erlaubt ? "" : " Wirkt erst, wenn Mitteilungen am Gerät oben erlaubt sind."}`,
                  },
                ]}
                werte={{ mieterErlaubt: janein(mitteilungen.mieterErlaubt) }}
                rueckmeldung="Gespeichert"
              />
            </KarteInhalt>
          </Karte>
        </Abschnitt>
      )}
    </Abschnitte>
  );
}
