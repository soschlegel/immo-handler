import { CircleCheck, FileText } from "lucide-react";
import type { ReactNode } from "react";
import { erzeugeMietangebotAktion, erzeugeVertragsentwurfAktion, ladeBescheidHochAktion, loescheSchreibenAktion } from "@/app/(app)/interessenten/aktionen";
import { entwirfInteressentMailAktion } from "@/app/(app)/postfach/gesendet/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { HaushaltsstromHinweis } from "@/components/mietvertrag/haushaltsstrom-hinweis";
import { OhneWegKnopf, VermerkListe } from "@/components/mail/mail-am-dokument";
import { MailKnopf } from "@/components/mail/mail-knopf";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { unterschriftTeile } from "@/components/unterschrift/felder";
import { cn } from "@/lib/cn";
import { MehrImWissen } from "@/components/wissen/mehr-im-wissen";
import { datumZuEingabe, formatiereDatum, formatiereZeitpunkt, plusTage } from "@/lib/datum";
import { amtSchritte } from "@/lib/interessenten/amt";
import type { InteressentStand } from "@/lib/interessenten/arten";
import { istBeendet, phaseErlaubt } from "@/lib/interessenten/regeln";
import { MIETANGEBOT_TAGE } from "@/lib/schreiben/mietangebot";
import type { UnterschriftWahl } from "@/lib/unterschrift/arten";
import type { MailVermerk } from "@/lib/mail/vermerk";
import type { InteressentAnsicht } from "@/server/dienste/interessenten";
import type { MailBereit } from "@/server/dienste/mail-listen";
import { ANZAHL_FELDER } from "./felder";

const ART_TEXT = { MIETANGEBOT: "Mietangebot", VERTRAGSENTWURF: "Vertragsentwurf (nicht unterschrieben)" } as const;

/** Der Vermieter hat den Bescheid selbst, auf Papier oder per E-Mail (Paket „nachweis“). */
function BescheidHochladen({ id }: { id: string }) {
  return (
    <FormularDialog
      knopf="Bescheid hochladen"
      titel="Bescheid hochladen"
      beschreibung="Kostenübernahme oder Zusicherung der öffentlichen Stelle, wenn Sie sie selbst haben. Ein PDF bis 10 MB oder ein Foto bis 25 MB (große Fotos verkleinert die App); mehrere Fotos werden ein PDF."
      aktion={ladeBescheidHochAktion}
      felder={[{ name: "datei", beschriftung: "Datei", typ: "datei", fotosAlsPdf: true, accept: "application/pdf,image/jpeg,image/png,image/webp", pflicht: true, breit: true, hinweis: "Liegt danach unter „Nachweise“, nicht unter Dokumente: keine Texterkennung, keine KI. Wird mit dem Interessenten gelöscht." }]}
      versteckt={{ id }}
      absenden="Hochladen"
    />
  );
}

/** Schrittfolge, wenn eine öffentliche Stelle die Miete übernimmt; `bescheid` steht am Schritt mit dem Bescheid. */
function Schrittfolge({ schritte, bescheid }: { schritte: ReturnType<typeof amtSchritte>; bescheid: ReactNode }) {
  return (
    <ol className="flex flex-col gap-3" data-testid="amt-schritte">
      {schritte.map((x, i) => (
        <li key={x.titel} className="flex gap-3 text-sm">
          <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold", x.erledigt ? "border-erfolg text-erfolg" : "border-rand text-gedaempft")}>
            {x.erledigt ? <CircleCheck className="size-4" aria-hidden /> : i + 1}
          </span>
          <div className="min-w-0">
            <span className="font-medium">{x.titel}</span>
            {x.erledigt && <span className="text-erfolg"> – erledigt</span>}
            <span className="block text-gedaempft">{x.text}</span>
            {x.id === "bescheid" && bescheid && <div className="mt-2">{bescheid}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Mietangebot und Vertragsentwurf erzeugen (ab „will anmieten“); zahlt eine öffentliche Stelle, mit Schrittfolge und solange offen immer zu sehen. */
export function SchreibenKarte({
  id,
  version,
  stand,
  pruefung,
  heute,
  mieteFehlt,
  aufteilungFehlt,
  angebotHref,
  bedingungenHref,
  haushaltsstromCent,
  stromGeregelt,
  unterschrift,
  vermerke,
  bereit,
}: {
  id: string;
  version: number;
  stand: InteressentStand;
  pruefung: NonNullable<InteressentAnsicht["pruefung"]>;
  heute: Date;
  mieteFehlt: boolean;
  /** offen, ob in den Nebenkosten Heizkosten stecken */
  aufteilungFehlt: boolean;
  /** null, wenn sich das Angebot nicht mehr ändern lässt */
  angebotHref: string | null;
  bedingungenHref: string | null;
  /** Haushaltsstrom im Angebot: fehlt im Vertragsentwurf, wenn ihn die Vertragsbedingungen nicht regeln */
  haushaltsstromCent: number | null;
  stromGeregelt: boolean;
  /** nur fürs Mietangebot; der Vertragsentwurf ist nie unterschrieben */
  unterschrift: UnterschriftWahl | null;
  /** Paket „pdfversand“: Versandvermerke je Schreiben; ob und wie die Person senden kann */
  vermerke: ReadonlyMap<string, MailVermerk[]>;
  bereit: MailBereit;
}) {
  const u = unterschriftTeile(unterschrift, "MIETANGEBOT");
  const { amt, schreiben, unterlagen, stamm } = pruefung;
  const erlaubt = phaseErlaubt("ANMIETUNG", stand);
  const offenMitAmt = amt.zahlt && !istBeendet(stand);
  if (!erlaubt && !offenMitAmt && schreiben.length === 0) return null;
  return (
    <Karte data-testid="schreiben-karte">
      <KarteKopf
        titel={amt.zahlt ? "Wenn das Amt die Miete übernimmt" : "Mietangebot und Vertragsentwurf"}
        beschreibung={amt.zahlt ? "Eine öffentliche Stelle soll die Miete zahlen. Sie braucht die Daten der Wohnung, bevor es einen Vertrag gibt." : "Zum Mitgeben, bevor es einen Vertrag gibt, zum Beispiel für das Jobcenter oder Sozialamt."}
      />
      <KarteInhalt className="flex flex-col gap-4">
        {amt.zahlt && <Schrittfolge schritte={amtSchritte({ schreibenVorhanden: schreiben.length > 0, kostenuebernahmeVorhanden: unterlagen.some((u) => u.art === "KOSTENUEBERNAHME"), stand })} bescheid={offenMitAmt && <BescheidHochladen id={id} />} />}
        {erlaubt && angebotHref && (mieteFehlt || aufteilungFehlt) && (
          <Meldung ton="hinweis">
            {mieteFehlt ? "Im Angebot fehlt die Kaltmiete. Ohne sie lässt sich nichts erzeugen." : "Im Angebot ist offen, ob in den Nebenkosten Heizkosten stecken. Öffentliche Stellen prüfen Unterkunft und Heizung getrennt."}{" "}
            <Verweis imText href={angebotHref}>Angebot ändern</Verweis>
          </Meldung>
        )}
        {erlaubt && !mieteFehlt && (
          <div className="flex flex-wrap gap-2">
            <FormularDialog
              knopf="Mietangebot erzeugen"
              knopfVariante={amt.zahlt && schreiben.length === 0 ? "primaer" : "sekundaer"}
              titel="Mietangebot erzeugen"
              beschreibung="Eine Seite mit Miete, Heizkosten, Kaution und Angaben zur Wohnung, mit Unterschriftszeile für Sie. Unverbindlich; senden können Sie es danach selbst."
              aktion={erzeugeMietangebotAktion}
              felder={[{ name: "gueltigBis", beschriftung: "Bedingungen gelten bis", typ: "datum", breit: true, hinweis: "leer = ohne Frist" }, ...u.felder]}
              werte={{ gueltigBis: datumZuEingabe(plusTage(heute, MIETANGEBOT_TAGE)), ...u.werte }}
              versteckt={{ id, ...u.versteckt }}
              absenden="PDF erzeugen"
              vorspann={<MehrImWissen href="/wissen/jobcenter-vor-dem-vertrag" />}
            />
            <FormularDialog
              knopf="Vertragsentwurf erzeugen"
              titel="Vertragsentwurf erzeugen?"
              aktion={erzeugeVertragsentwurfAktion}
              felder={ANZAHL_FELDER}
              werte={{ erwachsene: stamm.erwachsene?.toString() ?? "", kinder: stamm.kinder?.toString() ?? "" }}
              versteckt={{ id, baseVersion: String(version), ...(haushaltsstromCent ? { haushaltsstromCent: String(haushaltsstromCent) } : {}) }}
              absenden="PDF erzeugen"
              vorspann={
                <div className="flex flex-col gap-3">
                  <p className="text-gedaempft">
                    Der Mietvertrag aus Angebot, {bedingungenHref ? <Verweis imText href={bedingungenHref}>Vertragsbedingungen</Verweis> : "Vertragsbedingungen"} und Angaben der Person, auf jeder Seite als „Entwurf – nicht unterschrieben“ gekennzeichnet und ohne Unterschriftsfelder. Was noch nicht feststeht, steht als offen darin. Ein Mietverhältnis entsteht nicht.
                  </p>
                  <p className="text-gedaempft">Der Entwurf nennt, wie viele Personen einziehen; ohne Angabe die Zahl der Vertragspartner. Was Sie hier ändern, steht danach auch am Interessenten und geht in Mietverhältnis und Mietvertrag mit.</p>
                  {haushaltsstromCent && <HaushaltsstromHinweis cent={haushaltsstromCent} geregelt={stromGeregelt} />}
                </div>
              }
            />
          </div>
        )}
        {schreiben.length > 0 && (
          <ul className="divide-y divide-rand border-t border-rand">
            {schreiben.map((x) => (
              <li key={x.id} className="flex items-start gap-3 pt-3 text-sm not-last:pb-3" data-schreiben={x.art}>
                <FileText className="mt-0.5 size-4 shrink-0 text-gedaempft" aria-hidden />
                <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                  <span>
                  <DateiVerweis href={`/api/interessenten/${id}/schreiben/${x.id}`}>{ART_TEXT[x.art]}</DateiVerweis>
                  <span className="block text-xs text-gedaempft">
                    erzeugt {formatiereZeitpunkt(x.erstelltAm)} Uhr{x.gueltigBis ? `, gilt bis ${formatiereDatum(x.gueltigBis)}` : ""}{x.mitUnterschriftsbild && ", mit Unterschriftsbild"}
                  </span>
                  </span>
                  <VermerkListe vermerke={vermerke.get(x.id) ?? []} />
                  {erlaubt && bereit.schreibbar && (bereit.grund ? <OhneWegKnopf bereit={bereit} text="Per E-Mail senden" /> : <MailKnopf aktion={entwirfInteressentMailAktion} versteckt={{ interessentId: id, schreibenId: x.id }} text="Per E-Mail senden" />)}
                </div>
                <LoeschenDialog aktion={loescheSchreibenAktion} was={x.art === "MIETANGEBOT" ? "Mietangebot" : "Vertragsentwurf"} knopf={`${ART_TEXT[x.art]} löschen`} nurIcon versteckt={{ id, schreibenId: x.id }} />
              </li>
            ))}
          </ul>
        )}
        {schreiben.length > 0 && <p className="text-xs text-gedaempft">Nicht unter Dokumente, weil der Name darin steht. Wird mit dem Interessenten gelöscht, ebenso die E-Mails dazu. Beim Übernehmen als Mieter kann das letzte Mietangebot ans Mietverhältnis gehen.</p>}
      </KarteInhalt>
    </Karte>
  );
}
