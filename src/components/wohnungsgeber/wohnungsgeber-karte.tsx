import { erzeugeAuszugsbestaetigungAktion, erzeugeWgbAktion, setzeWgbStandAktion } from "@/app/(app)/mietverhaeltnisse/wohnungsgeber-aktionen";
import { KopierKnopf } from "@/components/einstellungen/api-keys";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { SchreibenSendenKnopf, VersandVermerke } from "@/components/mail/mail-am-dokument";
import type { FeldDefinition } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { unterschriftTeile } from "@/components/unterschrift/felder";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import type { UnterschriftWahl } from "@/lib/unterschrift/arten";
import { WGB_WEG_TEXT } from "@/lib/wohnungsgeber/regeln";
import type { MailStand } from "@/server/dienste/mail-listen";
import type { WohnungsgeberAnsicht } from "@/server/dienste/wohnungsgeber";

const TON = { ausgestellt: "erfolg", offen: "warnung", unbekannt: "neutral", entfaellt: "neutral" } as const;

const erzeugenFelder = (w: WohnungsgeberAnsicht): FeldDefinition[] => [
  { name: "einzug", beschriftung: "Einzugsdatum", typ: "datum", pflicht: true, hinweis: "Der Tag des tatsächlichen Einzugs; vorbelegt ist der Mietbeginn." },
  { name: "datum", beschriftung: "Datum der Bescheinigung", typ: "datum" },
  { name: "weiterePersonen", beschriftung: "Weitere einziehende Personen", typ: "textbereich", breit: true, hinweis: `Je Zeile ein voller Name, zum Beispiel Kinder. Die Mieter (${w.personen.join(", ")}) stehen schon darin. Diese Namen gehen nur in die Bescheinigung.` },
  { name: "eigentuemer", beschriftung: "Name des Eigentümers, falls er nicht der Wohnungsgeber ist", breit: true, hinweis: w.quelle === "betreiber" ? "Dem Objekt ist kein Eigentümer zugeordnet; als Wohnungsgeber steht der Betreiber da. Gehört die Wohnung jemand anderem, bitte hier eintragen." : undefined },
  { name: "beauftragt", beschriftung: "Es unterschreibt eine beauftragte Person", breit: true, hinweis: "Leer lassen, wenn der Wohnungsgeber selbst unterschreibt." },
  { name: "festhalten", beschriftung: "Als „auf Papier ausgestellt“ festhalten", typ: "schalter", breit: true },
];

const PAPIER = ["PAPIER", "ELEKTRONISCH"] as const;
const STAND_FELDER: FeldDefinition[] = [
  { name: "ausgestelltAm", beschriftung: "Ausgestellt am", typ: "datum", hinweis: "leer = noch offen" },
  { name: "weg", beschriftung: "Weg", typ: "auswahl", leer: "–", optionen: PAPIER.map((p) => ({ wert: p, text: WGB_WEG_TEXT[p] })) },
  { name: "zuordnungsmerkmal", beschriftung: "Zuordnungsmerkmal", breit: true, nurWenn: { feld: "weg", werte: ["ELEKTRONISCH"] }, hinweis: "Bekommen Sie vom Onlinedienst; bitte dem Mieter mitteilen, er braucht es bei der Anmeldung." },
];

/** Wohnungsgeberbestätigung am Mietverhältnis: Stand, PDF, Angaben für den Onlinedienst, freiwillige Bestätigung des Auszugs. */
export function WohnungsgeberKarte({
  mietverhaeltnisId,
  w,
  schreiben,
  heute,
  mail,
  unterschrift,
}: {
  mietverhaeltnisId: string;
  w: WohnungsgeberAnsicht;
  schreiben: boolean;
  heute: string;
  mail: MailStand;
  /** nur für die Bestätigung des Auszugs; die Wohnungsgeberbestätigung wird eigenhändig unterschrieben */
  unterschrift: UnterschriftWahl | null;
}) {
  const u = unterschriftTeile(unterschrift, "AUSZUGSBESTAETIGUNG");
  if (w.stand.art === "entfaellt") return null;
  // die zuletzt erzeugte Bestätigung als PDF
  const { dokumentId } = w;
  return (
    <Karte data-testid="wohnungsgeber-karte">
      <KarteKopf titel="Wohnungsgeberbestätigung" beschreibung="Für die Anmeldung bei der Meldebehörde nach dem Einzug (§ 19 BMG)." />
      <KarteInhalt className="flex flex-col gap-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Abzeichen ton={TON[w.stand.art]}>{w.stand.text}</Abzeichen>
          {w.weg && <span className="text-gedaempft">{WGB_WEG_TEXT[w.weg]}</span>}
        </div>
        {w.zuordnungsmerkmal && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-gedaempft">Zuordnungsmerkmal:</span>
            <span className="font-mono break-all">{w.zuordnungsmerkmal}</span>
            <KopierKnopf text={w.zuordnungsmerkmal} />
          </div>
        )}
        {dokumentId && <VersandVermerke dokumentId={dokumentId} stand={mail} />}
        {!w.vollstaendig && <p className="lesebreite text-gedaempft">Name und Anschrift des Vermieters fehlen. Bitte dem Objekt Eigentümer zuordnen oder unter Einstellungen die Angaben des Betreibers eintragen.</p>}
        {schreiben && (
          <div className="flex flex-wrap gap-2">
            {w.vollstaendig && (
              <FormularDialog
                adresse="wohnungsgeber-neu"
                knopf="PDF erzeugen"
                titel="Wohnungsgeberbestätigung erzeugen"
                beschreibung="Eine Bescheinigung mit genau den Angaben, die das Gesetz verlangt. Bitte erst ausstellen, wenn der Einzug feststeht: Wer einen Einzug bestätigt, der nicht stattfindet, handelt ordnungswidrig."
                aktion={erzeugeWgbAktion}
                felder={erzeugenFelder(w)}
                werte={{ einzug: datumZuEingabe(w.einzug), datum: heute, festhalten: "ja" }}
                versteckt={{ mietverhaeltnisId }}
                absenden="PDF erzeugen"
              />
            )}
            <FormularDialog
              knopf="Ausstellung festhalten"
              titel="Ausstellung festhalten"
              aktion={setzeWgbStandAktion}
              felder={STAND_FELDER}
              werte={{ ausgestelltAm: datumZuEingabe(w.ausgestelltAm), weg: w.weg ?? "", zuordnungsmerkmal: w.zuordnungsmerkmal ?? "" }}
              versteckt={{ mietverhaeltnisId, baseVersion: String(w.version) }}
            />
            {dokumentId && <SchreibenSendenKnopf dokumentId={dokumentId} stand={mail} />}
          </div>
        )}
        {w.vollstaendig && (
          <details className="rounded-lg border border-rand" suppressHydrationWarning>
            <summary className="cursor-pointer px-3 py-2.5 font-medium">Angaben für den Onlinedienst</summary>
            <div className="flex flex-col gap-3 border-t border-rand p-3">
              <ol className="lesebreite list-decimal space-y-1 pl-5 text-gedaempft">
                <li>
                  {w.onlinedienst ? (
                    <>
                      Den{" "}
                      <Verweis imText href={w.onlinedienst} target="_blank" rel="noopener noreferrer nofollow">Onlinedienst der Meldebehörde</Verweis>{" "}
                      öffnen.
                    </>
                  ) : (
                    <>Auf dem Serviceportal des Landes nach dem Dienst suchen und Ort und PLZ der Wohnung angeben ({w.wohnung.plz} {w.wohnung.ort}). In Baden-Württemberg heißt er „Einzugstermin bestätigen (Wohnungsgeberbescheinigung)“ auf service-bw.de.</>
                  )}
                </li>
                <li>Zuständig ist die Meldebehörde am Ort der Wohnung. Nicht jede bietet den Dienst an; dann genügt das PDF.</li>
                <li>Mit BundID oder dem Konto des Portals anmelden und die Angaben unten übernehmen.</li>
                <li>Nach dem Absenden erhalten Sie ein Zuordnungsmerkmal. Bitte dem Mieter mitteilen und hier unter „Ausstellung festhalten“ eintragen.</li>
              </ol>
              <ul className="divide-y divide-rand rounded-lg border border-rand" aria-label="Angaben zum Kopieren">
                {w.felder.map((f) => (
                  <li key={f.titel} className="flex items-center gap-3 px-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs text-gedaempft">{f.titel}</span>
                      <span className="block break-words">{f.wert}</span>
                    </span>
                    <KopierKnopf text={f.wert} />
                  </li>
                ))}
              </ul>
              <p className="text-xs text-gedaempft">Das Einzugsdatum ist hier der Mietbeginn. Weitere Personen (zum Beispiel Kinder) bitte im Onlinedienst ergänzen. Die App überträgt nichts.</p>
            </div>
          </details>
        )}
        {schreiben && w.ausgezogenAm && (
          <div className="flex flex-col gap-2 border-t border-rand pt-4">
            <p className="lesebreite text-gedaempft">Für den Auszug gibt es keine gesetzliche Bestätigung. Wünschen die Mieter eine, erzeugt die App ein kurzes, freiwilliges Schreiben.</p>
            <div>
              <FormularDialog
                adresse="auszugsbestaetigung-neu"
                knopf="Auszug bestätigen"
                titel="Bestätigung des Auszugs erzeugen"
                beschreibung={`Mietende laut App: ${formatiereDatum(w.ausgezogenAm)}. Bestätigt wird nur ein Auszug, der stattgefunden hat.`}
                aktion={erzeugeAuszugsbestaetigungAktion}
                felder={[
                  { name: "auszug", beschriftung: "Auszugstag", typ: "datum", pflicht: true },
                  { name: "datum", beschriftung: "Datum des Schreibens", typ: "datum" },
                  { name: "zusatz", beschriftung: "Zusatz", typ: "textbereich", breit: true },
                  ...u.felder,
                ]}
                werte={{ auszug: datumZuEingabe(w.ausgezogenAm), datum: heute, ...u.werte }}
                versteckt={{ mietverhaeltnisId, ...u.versteckt }}
                absenden="PDF erzeugen"
              />
            </div>
          </div>
        )}
      </KarteInhalt>
    </Karte>
  );
}
