import { FileText } from "lucide-react";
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
import { MehrImWissen } from "@/components/wissen/mehr-im-wissen";
import { datumZuEingabe, formatiereDatum, formatiereZeitpunkt, plusTage } from "@/lib/datum";
import { ENTWURF_NAME } from "@/lib/interessenten/amt";
import type { InteressentStand } from "@/lib/interessenten/arten";
import { istBeendet, phaseErlaubt } from "@/lib/interessenten/regeln";
import { noetigerStand, type ZielStand } from "@/lib/interessenten/standwechsel";
import { BESCHEID_ADRESSE, MIETANGEBOT_ADRESSE } from "@/lib/neuvermietung/weg";
import { MIETANGEBOT_TAGE } from "@/lib/schreiben/mietangebot";
import type { UnterschriftWahl } from "@/lib/unterschrift/arten";
import type { MailVermerk } from "@/lib/mail/vermerk";
import type { InteressentAnsicht } from "@/server/dienste/interessenten";
import type { MailBereit } from "@/server/dienste/mail-listen";
import { ANZAHL_FELDER } from "./felder";
import { StandwechselHinweis, standwechselFelder } from "./standwechsel";

const ART_TEXT = { MIETANGEBOT: "Mietangebot", VERTRAGSENTWURF: `${ENTWURF_NAME} (nicht unterschrieben)` } as const;

/** Was eine Aktion über den Stand wissen muss: der heutige und der, auf den sie nach Rückfrage wechselt (null = reicht schon). */
interface Wechsel {
  von: InteressentStand;
  ziel: ZielStand | null;
  version: number;
}

/** Der Vermieter hat den Bescheid selbst, auf Papier oder per E-Mail (Paket „nachweis“). `neu`: Das Hochladen trägt „öffentliche Stelle zahlt“ erst ein. */
function BescheidHochladen({ id, wechsel, neu }: { id: string; wechsel: Wechsel; neu: boolean }) {
  return (
    <FormularDialog
      adresse={BESCHEID_ADRESSE}
      mindestens="mittel"
      knopf="Bescheid hochladen"
      titel="Bescheid hochladen"
      beschreibung="Kostenübernahme oder Zusicherung der öffentlichen Stelle, wenn Sie sie selbst haben. Ein PDF bis 10 MB oder ein Foto bis 25 MB (große Fotos verkleinert die App); mehrere Fotos werden ein PDF."
      vorspann={
        (neu || wechsel.ziel) && (
          <div className="flex flex-col gap-3">
            <StandwechselHinweis {...wechsel} />
            {neu && <p className="lesebreite text-sm text-gedaempft">Zugleich wird eingetragen, dass eine öffentliche Stelle die Miete zahlen soll. Die Schritte oben zeigen dann auch „Mietangebot und Bescheid“; ändern können Sie das unter „Bearbeiten“.</p>}
          </div>
        )
      }
      aktion={ladeBescheidHochAktion}
      felder={[{ name: "datei", beschriftung: "Datei", typ: "datei", fotosAlsPdf: true, accept: "application/pdf,image/jpeg,image/png,image/webp", pflicht: true, breit: true, hinweis: "Liegt danach unter „Nachweise“, nicht unter Dokumente: keine Texterkennung, keine KI. Wird mit dem Interessenten gelöscht." }]}
      versteckt={{ id, ...standwechselFelder(wechsel.ziel, wechsel.version) }}
      absenden={wechsel.ziel ? "Stand ändern und hochladen" : "Hochladen"}
      rueckmeldung="Hochgeladen"
    />
  );
}

/** Mietangebot, Vertragsentwurf und Bescheid, solange der Vorgang offen ist. Vor „will anmieten“ wechseln die Dialoge den Stand nach Rückfrage mit (Paket „gefuehrt“); die Reihenfolge zeigt die Schrittleiste. */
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
  const { amt, schreiben, stamm } = pruefung;
  const erlaubt = phaseErlaubt("ANMIETUNG", stand);
  const wechsel: Wechsel = { von: stand, ziel: noetigerStand("ANMIETUNG", stand), version };
  // Nach dem Abschluss der Neuvermietung lässt sich nichts mehr erzeugen und kein Stand mehr anheben.
  const moeglich = erlaubt || (wechsel.ziel !== null && angebotHref !== null);
  if (istBeendet(stand) && schreiben.length === 0) return null;
  return (
    <Karte id="schreiben" className="scroll-mt-20" data-testid="schreiben-karte">
      <KarteKopf
        titel={amt.zahlt ? "Mietangebot und Bescheid für das Amt" : `Mietangebot und ${ENTWURF_NAME}`}
        beschreibung={amt.zahlt ? "Eine öffentliche Stelle soll die Miete zahlen. Sie braucht die Daten der Wohnung, bevor es einen Vertrag gibt." : `Zum Mitgeben, bevor es einen Vertrag gibt, zum Beispiel für das Jobcenter oder Sozialamt.`}
      />
      <KarteInhalt className="flex flex-col gap-4">
        {moeglich && angebotHref && (mieteFehlt || aufteilungFehlt) && (
          <Meldung ton="hinweis">
            {mieteFehlt ? "Im Angebot fehlt die Kaltmiete. Ohne sie lässt sich nichts erzeugen." : "Im Angebot ist offen, ob in den Nebenkosten Heizkosten stecken. Öffentliche Stellen prüfen Unterkunft und Heizung getrennt."}{" "}
            <Verweis imText href={angebotHref}>Angebot ändern</Verweis>
          </Meldung>
        )}
        {moeglich && !mieteFehlt && (
          <div className="flex flex-wrap gap-2">
            <FormularDialog
              adresse={MIETANGEBOT_ADRESSE}
              mindestens="mittel"
              knopf="Mietangebot erzeugen"
              titel="Mietangebot erzeugen"
              beschreibung="Eine Seite mit Miete, Heizkosten, Kaution und Angaben zur Wohnung, mit Unterschriftszeile für Sie. Unverbindlich; senden können Sie es danach selbst."
              aktion={erzeugeMietangebotAktion}
              felder={[{ name: "gueltigBis", beschriftung: "Bedingungen gelten bis", typ: "datum", breit: true, hinweis: "leer = ohne Frist" }, ...u.felder]}
              werte={{ gueltigBis: datumZuEingabe(plusTage(heute, MIETANGEBOT_TAGE)), ...u.werte }}
              versteckt={{ id, ...u.versteckt, ...standwechselFelder(wechsel.ziel, version) }}
              absenden={wechsel.ziel ? "Stand ändern und PDF erzeugen" : "PDF erzeugen"}
              rueckmeldung="PDF erzeugt"
              vorspann={
                <div className="flex flex-col gap-3">
                  <StandwechselHinweis {...wechsel} />
                  <MehrImWissen href="/wissen/jobcenter-vor-dem-vertrag" />
                </div>
              }
            />
            <FormularDialog
              knopf={`${ENTWURF_NAME} erzeugen`}
              titel={`${ENTWURF_NAME} erzeugen?`}
              aktion={erzeugeVertragsentwurfAktion}
              felder={ANZAHL_FELDER}
              werte={{ erwachsene: stamm.erwachsene?.toString() ?? "", kinder: stamm.kinder?.toString() ?? "" }}
              versteckt={{ id, baseVersion: String(version), ...standwechselFelder(wechsel.ziel, version), ...(haushaltsstromCent ? { haushaltsstromCent: String(haushaltsstromCent) } : {}) }}
              absenden={wechsel.ziel ? "Stand ändern und PDF erzeugen" : "PDF erzeugen"}
              rueckmeldung="PDF erzeugt"
              vorspann={
                <div className="flex flex-col gap-3">
                  <StandwechselHinweis {...wechsel} />
                  <p className="text-gedaempft">
                    Der Mietvertrag aus Angebot, {bedingungenHref ? <Verweis imText href={bedingungenHref}>Vertragsbedingungen</Verweis> : "Vertragsbedingungen"} und Angaben der Person, auf jeder Seite als „Entwurf – nicht unterschrieben“ gekennzeichnet und ohne Unterschriftsfelder. Was noch nicht feststeht, steht als offen darin. Er ist unverbindlich; ein Mietverhältnis entsteht nicht. Den Vertrag zum Unterschreiben erstellen Sie nach „Als Mieter übernehmen“.
                  </p>
                  <p className="text-gedaempft">Der Entwurf nennt, wie viele Personen einziehen; ohne Angabe die Zahl der Vertragspartner. Was Sie hier ändern, steht danach auch am Interessenten und geht in Mietverhältnis und Mietvertrag mit.</p>
                  {haushaltsstromCent && <HaushaltsstromHinweis cent={haushaltsstromCent} geregelt={stromGeregelt} />}
                </div>
              }
            />
          </div>
        )}
        {!istBeendet(stand) && (moeglich || amt.zahlt) && (
          <div className="flex flex-col items-start gap-2 text-sm" data-testid="bescheid-zeile">
            <p className="lesebreite">
              <span className="font-medium">{amt.zahlt ? "Bescheid über die Kostenübernahme" : "Zahlt ein Amt die Miete?"}</span>{" "}
              <span className="text-gedaempft">{amt.zahlt ? "Die Person lädt ihn über den Link „Nachweise und Vertragsdaten“ hoch (ab Stand „ausgewählt“) oder Sie selbst hier." : "Haben Sie den Bescheid von Jobcenter oder Sozialamt schon, laden Sie ihn hier hoch."}</span>
            </p>
            <BescheidHochladen id={id} wechsel={wechsel} neu={!amt.zahlt} />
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
                <LoeschenDialog aktion={loescheSchreibenAktion} was={x.art === "MIETANGEBOT" ? "Mietangebot" : ENTWURF_NAME} knopf={`${ART_TEXT[x.art]} löschen`} nurIcon versteckt={{ id, schreibenId: x.id }} />
              </li>
            ))}
          </ul>
        )}
        {schreiben.length > 0 && <p className="text-xs text-gedaempft">Nicht unter Dokumente, weil der Name darin steht. Wird mit dem Interessenten gelöscht, ebenso die E-Mails dazu. Beim Übernehmen als Mieter kann das letzte Mietangebot ans Mietverhältnis gehen.</p>}
      </KarteInhalt>
    </Karte>
  );
}
