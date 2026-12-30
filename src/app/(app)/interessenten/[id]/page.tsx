import { FileText } from "lucide-react";
import type { Metadata } from "next";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import { angebotHref } from "@/components/interessenten/angebot-hinweis";
import { Eingaben } from "@/components/interessenten/eingaben-karten";
import { besichtigungText, STAND_FELDER, STAND_TON } from "@/components/interessenten/felder";
import { InteressentAbzeichen } from "@/components/interessenten/interessenten-liste";
import { LinksKarte } from "@/components/interessenten/links-karte";
import { SchreibenKarte } from "@/components/interessenten/schreiben-karte";
import { WegLeiste } from "@/components/neuvermietung/weg-leiste";
import { VorschlaegeFormular } from "@/components/interessenten/vorschlaege-formular";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Datenliste } from "@/components/ui/datenliste";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { datumZuEingabe, formatiereDatum, formatiereZeitpunkt, heute as heuteBerechnen } from "@/lib/datum";
import { formatiereIban } from "@/lib/iban";
import { eingangHinweis } from "@/lib/im-eingang";
import { STAND_TEXT, UNTERLAGE_TEXT, type InteressentStand } from "@/lib/interessenten/arten";
import { interessentName, istBeendet, istOhneVertrag, personName, type LoeschGrund } from "@/lib/interessenten/regeln";
import { MIETER_ANREDE_TEXT } from "@/lib/schreiben/anrede";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { holeUnterschriftWahl } from "@/server/dienste/unterschrift-einsetzen";
import { oder404 } from "@/server/aktion";
import { holeMailBereit, schreibenVermerke } from "@/server/dienste/mail-listen";
import { holeInteressent, zaehleUebrige, type InteressentAnsicht } from "@/server/dienste/interessenten";
import { bedingungenAdresse } from "@/server/dienste/mietverhaeltnis-herkunft";
import { VorgangsPost } from "@/components/vorgang/vorgangs-post";
import { postBleibtText, postText, postZahl } from "@/components/vorgang/felder";
import { ladeVorgangsPost } from "@/server/dienste/vorgaenge";
import { linkVorgaben } from "@/server/dienste/interessenten-links";
import { holeNeuvermietungsWeg } from "@/server/dienste/neuvermietung-weg";
import { entferneNachweisAktion, loescheInteressentAktion, loeschePruefdatenAktion, sageUebrigenAbAktion, setzeLoeschfristAktion, setzeStandAktion } from "../aktionen";

export const metadata: Metadata = { title: "Interessent" };

const FRIST_TEXT: Record<LoeschGrund, string> = {
  "ohne-vertrag": "Es kommt kein Vertrag zustande. Alles zu dieser Person bitte löschen, sobald es nicht mehr nötig ist, spätestens sechs Monate nach der Absage.",
  pruefdaten: "Der Vertrag ist geschlossen. Was hier noch steht und nicht ins Mietverhältnis übernommen wurde, bitte löschen.",
  "ohne-bewegung": "Hier hat sich seit sechs Monaten nichts bewegt. Bitte absagen oder löschen.",
};

const PRUEFDATEN_LISTE = ["alle Eingaben aus den Links und die Antworten zur Prüfung", "alle hochgeladenen Nachweise mit ihren Dateien", "Kontaktdaten, Geburtsdatum und bisherige Anschrift", "Bankverbindung und Notfallkontakt", "Haushalt, Besichtigungstermin und interne Notiz"];
const LOESCH_TEXT = (mitMietverhaeltnis: boolean) =>
  `Hier bleiben nur ${mitMietverhaeltnis ? "Name, Stand, Verlauf und der Verweis auf das Mietverhältnis. Dort stehen weiter die Mieter mit Geburtsdatum, bisheriger Anschrift und Kontakt, Bankverbindung und Notfallkontakt, dazu bei den Dokumenten die Selbstauskunft und die Nachweise, soweit übernommen." : "Name, Stand und Verlauf. Es ist kein Mietverhältnis verknüpft: Was Sie noch brauchen, bitte vorher am Mietverhältnis eintragen."} Das lässt sich nicht rückgängig machen.`;

function LoeschKarte({ i, schreiben }: { i: InteressentAnsicht; schreiben: boolean }) {
  if (!i.loeschen || (i.loeschen.grund === "ohne-bewegung" && i.loeschen.ab.getTime() > heuteBerechnen().getTime())) return null;
  const { grund, ab } = i.loeschen;
  const faellig = ab.getTime() <= heuteBerechnen().getTime();
  return (
    <Karte data-testid="loesch-karte" className={faellig ? "border-fehler/40" : undefined}>
      <KarteKopf titel={faellig ? "Löschen ist fällig" : `Löschen vorgemerkt ab ${formatiereDatum(ab)}`} />
      <KarteInhalt className="flex flex-col gap-3 text-sm">
        <p className="lesebreite text-gedaempft">{FRIST_TEXT[grund]} Von selbst löscht die App nichts.</p>
        {schreiben && (
          <div className="flex flex-wrap gap-2">
            {grund === "pruefdaten" && (
              <LoeschenDialog aktion={loeschePruefdatenAktion} id={i.id} was="Prüfangaben und Nachweise" knopf="Prüfangaben jetzt löschen" text={LOESCH_TEXT(i.mietverhaeltnisId !== null)} mitgeloescht={PRUEFDATEN_LISTE} />
            )}
            {grund !== "ohne-bewegung" && (
              <FormularDialog
                knopf="Frist ändern"
                titel="Frist zum Löschen ändern"
                aktion={setzeLoeschfristAktion}
                felder={[{ name: "loeschenAb", beschriftung: "Löschen ab", typ: "datum", pflicht: true, breit: true, hinweis: "Höchstens sechs Monate nach dem letzten Standwechsel." }]}
                werte={{ loeschenAb: datumZuEingabe(ab) }}
                versteckt={{ id: i.id, baseVersion: String(i.version) }}
              />
            )}
          </div>
        )}
      </KarteInhalt>
    </Karte>
  );
}

function PersonenKarte({ i }: { i: InteressentAnsicht }) {
  const stamm = i.pruefung?.stamm;
  const personen = stamm?.personen ?? i.personen.map((p) => ({ ...p, anrede: null, geburtsdatum: null }));
  return (
    <Karte data-testid="interessent-angaben">
      <KarteKopf titel="Angaben" beschreibung="Geprüfte Stammdaten. Eingaben aus Links kommen erst dazu, wenn Sie sie übernehmen." />
      <KarteInhalt className="flex flex-col gap-5">
        {personen.map((p, n) => (
          <section key={n} aria-label={personName(p)}>
            <h3 className="mb-2 text-sm font-semibold break-words">
              {p.anrede && `${MIETER_ANREDE_TEXT[p.anrede]} `}
              {personName(p)}
            </h3>
            <Datenliste
              eintraege={[
                { titel: "Telefon", wert: p.telefon && <Verweis href={`tel:${p.telefon.replace(/[^\d+]/g, "")}`}>{p.telefon}</Verweis> },
                { titel: "E-Mail", wert: p.email && <Verweis href={`mailto:${p.email}`} className="break-all">{p.email}</Verweis> },
                { titel: "Bisherige Anschrift", wert: p.anschrift, breit: true },
                ...(p.geburtsdatum ? [{ titel: "Geburtsdatum", wert: formatiereDatum(p.geburtsdatum) }] : []),
              ]}
            />
          </section>
        ))}
        <Datenliste
          className="border-t border-rand pt-4"
          eintraege={[
            { titel: "Einziehende", wert: i.erwachsene === null ? null : `${i.erwachsene} ${i.erwachsene === 1 ? "Erwachsener" : "Erwachsene"}${i.kinder ? `, ${i.kinder} ${i.kinder === 1 ? "Kind" : "Kinder"}` : ""}` },
            { titel: "Besichtigung", wert: besichtigungText(i) },
            ...(i.wunschtermine ? [{ titel: "Wann es passt (aus der Anfrage)", wert: i.wunschtermine, breit: true }] : []),
            ...(stamm?.iban ? [{ titel: "Bankverbindung", wert: `${formatiereIban(stamm.iban)}${stamm.kontoinhaber ? `, ${stamm.kontoinhaber}` : ""}`, breit: true }] : []),
            ...(stamm?.notfallName ? [{ titel: "Notfallkontakt", wert: [stamm.notfallName, stamm.notfallBeziehung, stamm.notfallTelefon].filter(Boolean).join(", "), breit: true }] : []),
            ...(i.pruefung?.amt.zahlt ? [{ titel: "Miete zahlt", wert: i.pruefung.amt.angegeben ? "öffentliche Stelle (laut Selbstauskunft)" : "öffentliche Stelle (von Ihnen eingetragen)", breit: true }] : []),
            { titel: "Herkunft", wert: i.offenerLinkId ? "offener Link" : "von Ihnen angelegt" },
            { titel: "Interne Notiz", wert: i.notiz, aufklappbar: true },
          ]}
        />
      </KarteInhalt>
    </Karte>
  );
}

const standSatz = (v: { vonStand: InteressentStand | null; nachStand: InteressentStand | null }) => (v.nachStand ? (v.vonStand ? `${STAND_TEXT[v.vonStand]} → ${STAND_TEXT[v.nachStand]}` : "Angelegt") : null);

export default async function InteressentSeite({ params }: PageProps<"/interessenten/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const i = await oder404(holeInteressent(akteur, id));
  const rechte = await rechteAmOrt(akteur, { wohnungId: i.wohnungId });
  const web = rechte.schreiben && akteur.art === "sitzung";
  const heute = heuteBerechnen();
  const [post, vorgaben, uebrige, unterschrift, weg] = await Promise.all([ladeVorgangsPost(akteur, { art: "interessent", id }), web ? linkVorgaben(akteur, i.wohnungId) : null, i.stand === "VERTRAG" && web ? zaehleUebrige(akteur, id) : 0, web ? holeUnterschriftWahl(akteur, { wohnungId: i.wohnungId }) : null, holeNeuvermietungsWeg(akteur, "interessent", id)]);
  const p = i.pruefung;
  // Paket „pdfversand“
  const [bereit, vermerke] = await Promise.all([p?.schreiben.length ? holeMailBereit(akteur, { interessentId: i.id }) : null, schreibenVermerke(akteur, p?.schreiben.map((x) => x.id) ?? [])]);
  const bedingungenHref = i.neuvermietungId ? await bedingungenAdresse(akteur, i.neuvermietungId) : null;
  const versteckt = { id: i.id, baseVersion: String(i.version) };
  return (
    <>
      <Seitenkopf
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 break-words">{interessentName(i.personen)}</span>
            <Abzeichen ton={STAND_TON[i.stand]}>{STAND_TEXT[i.stand]}</Abzeichen>
            <InteressentAbzeichen i={i} heute={heute} />
          </span>
        }
        beschreibung={
          <>
            {`seit ${formatiereDatum(i.standSeit)}`}
            {bedingungenHref && (
              <>
                {" · "}
                <Verweis imText href={bedingungenHref}>
                  Vertragsbedingungen
                </Verweis>
              </>
            )}
          </>
        }
        aktionen={
          <>
            {rechte.schreiben && (
              <FormularDialog
                adresse="interessentenstand-neu"
                kopfAktion="bevorzugt"
                mindestens="mittel"
                knopf="Stand und Notiz"
                titel="Stand und Notiz"
                aktion={setzeStandAktion}
                felder={STAND_FELDER}
                werte={{ stand: i.stand, besichtigungAm: datumZuEingabe(i.besichtigungAm), besichtigungUm: i.besichtigungUm ?? "" }}
                versteckt={versteckt}
                absenden="Eintragen"
              />
            )}
            {web && (
              <FormularLink href={`/interessenten/${id}/bearbeiten`} icon="stift">
                Bearbeiten
              </FormularLink>
            )}
            {rechte.unterangabeLoeschen && (
              <LoeschenDialog
                aktion={loescheInteressentAktion}
                id={i.id}
                was="Interessent"
                text={`Alles zu dieser Person verschwindet. Im Protokoll bleibt nur, dass gelöscht wurde, ohne Namen.${i.mietverhaeltnisId ? " Das Mietverhältnis bleibt." : ""} Das lässt sich nicht rückgängig machen.${postText(postZahl(post.eintraege)) ? `${postBleibtText(postZahl(post.eintraege))} Enthalten sie Angaben zu dieser Person, bitte dort einzeln löschen.` : ""}`}
                mitgeloescht={["Angaben, Notizen und Verlauf", "Links und alle Eingaben", ...(i.pruefung?.schreiben.length ? ["Mietangebot und Vertragsentwurf samt E-Mails dazu"] : []), ...(i.unterlagenArten.length ? [`${i.unterlagenArten.length} ${i.unterlagenArten.length === 1 ? "Nachweis" : "Nachweise"} mit Datei`] : []), ...(i.aufgaben.length ? ["Aufgabe zur Besichtigung"] : [])]}
              />
            )}
          </>
        }
      />
      {weg && <WegLeiste weg={weg} />}
      {i.mietverhaeltnisId && (
        <Meldung ton="hinweis" className="mb-4">
          Als Mieter übernommen. Vertragsdaten, Selbstauskunft und Nachweise stehen am Mietverhältnis:{" "}
          <Verweis imText href={`/mietverhaeltnisse/${i.mietverhaeltnisId}`}>zum Mietverhältnis</Verweis>
          .
        </Meldung>
      )}
      <div className="detail">
        <div className="spalten-karte">
          <LoeschKarte i={i} schreiben={rechte.unterangabeLoeschen} />
          <PersonenKarte i={i} />
          {uebrige > 0 && (
            <Karte>
              <KarteKopf titel="Übrige Interessenten" />
              <KarteInhalt className="flex flex-col gap-3 text-sm">
                <p className="lesebreite text-gedaempft">
                  Zu dieser Neuvermietung {uebrige === 1 ? "gibt es noch einen offenen Interessenten" : `gibt es noch ${uebrige} offene Interessenten`}. Mit der Absage beginnt die Frist zum Löschen.
                </p>
                <div>
                  <FormularDialog knopf="Übrigen absagen" titel="Übrigen Interessenten absagen?" aktion={sageUebrigenAbAktion} felder={[]} versteckt={{ id }} absenden="Absagen" vorspann={<p className="text-gedaempft">Alle übrigen offenen Interessenten dieser Neuvermietung bekommen den Stand „abgesagt“. Verschickt wird nichts – bitte sagen Sie ihnen selbst Bescheid.</p>} />
                </div>
              </KarteInhalt>
            </Karte>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          {p && vorgaben && (
            <div className="raster-breit items-start">
              {!istBeendet(i.stand) && <LinksKarte id={i.id} version={i.version} stand={i.stand} links={p.links} vorgaben={vorgaben} amtZahlt={p.amt.zahlt} schreibenVorhanden={p.schreiben.length > 0} />}
              <SchreibenKarte
                id={i.id}
                version={i.version}
                stand={i.stand}
                pruefung={p}
                heute={heute}
                mieteFehlt={vorgaben.kaltmieteCent === null}
                aufteilungFehlt={vorgaben.aufteilungPruefen}
                angebotHref={vorgaben.neuvermietungId ? angebotHref(vorgaben.neuvermietungId) : null}
                bedingungenHref={vorgaben.neuvermietungId ? `/neuvermietungen/${vorgaben.neuvermietungId}/bedingungen` : null}
                haushaltsstromCent={vorgaben.haushaltsstromCent || null}
                stromGeregelt={vorgaben.stromGeregelt}
                unterschrift={unterschrift}
                vermerke={vermerke}
                bereit={bereit ?? { schreibbar: false, grund: null, einrichten: null }}
              />
            </div>
          )}
          {p && (p.eingaben.length > 0 || i.neueAngaben) && (
            <Karte id="eingaben" className="scroll-mt-20" data-testid="eingaben-karte">
              <KarteKopf titel="Eingaben aus den Links" beschreibung="Texte der Person selbst, ungeprüft. Nichts davon gilt, bevor Sie es übernehmen." />
              <KarteInhalt className="flex flex-col gap-6">
                {p.vorschlaege.length === 0 && !i.neueAngaben ? <p className="text-sm text-gedaempft">Alle Angaben zur Person sind übernommen.</p> : <VorschlaegeFormular key={p.kennzeichen} id={i.id} gezeigt={p.kennzeichen} neu={i.neueAngaben} vorschlaege={p.vorschlaege.map(({ schluessel, gruppe, bezeichnung, bisher, neu }) => ({ schluessel, gruppe, bezeichnung, bisher, neu }))} />}
                {p.eingaben.length > 0 && (
                  <div className="border-t border-rand pt-4">
                    <p className="mb-3 text-xs text-gedaempft">Antworten zur Prüfung gelten nicht als Stammdaten. Beim Übernehmen als Mieter werden sie zu einer geschützten Selbstauskunft am Mietverhältnis und verschwinden hier.</p>
                    <Eingaben eingaben={p.eingaben} />
                  </div>
                )}
              </KarteInhalt>
            </Karte>
          )}
          <VorgangsPost bezug={{ art: "interessent", id }} daten={post} hinweis="Nachweise (Einkommen, Bonität) gehören nicht hierher, sondern unter „Nachweise“: Nur dort sind sie geschützt." />
          <div className="raster-breit items-start">
            {p && p.unterlagen.length > 0 && (
              <Karte id="nachweise" className="scroll-mt-20" data-testid="nachweise-karte">
                <KarteKopf titel={`Nachweise (${p.unterlagen.length})`} beschreibung="Nicht unter Dokumente: keine Texterkennung, keine KI, nicht für Mieter. Jeder Abruf steht im Protokoll." />
                <ul className="divide-y divide-rand">
                  {p.unterlagen.map((u) => (
                    <li key={u.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                      <FileText className="size-4 shrink-0 text-gedaempft" aria-hidden />
                      <span className="min-w-0 flex-1">
                        {u.imEingang ? (
                          <span>
                            {UNTERLAGE_TEXT[u.art]} <span className="text-gedaempft">({eingangHinweis(u)})</span>
                          </span>
                        ) : (
                          <DateiVerweis href={`/api/interessenten/${i.id}/nachweise/${u.id}`}>{UNTERLAGE_TEXT[u.art]}</DateiVerweis>
                        )}
                        <span className="block text-xs text-gedaempft">
                          {u.mimeTyp === "application/pdf" ? "PDF" : "Foto"}, {formatiereZeitpunkt(u.erstelltAm)} Uhr, {u.vonVerwaltung ? "von der Verwaltung hochgeladen" : "über den Link"}
                        </span>
                      </span>
                      <LoeschenDialog
                        aktion={entferneNachweisAktion}
                        art="entfernen"
                        was="Nachweis"
                        knopf={`${UNTERLAGE_TEXT[u.art]} entfernen`}
                        nurIcon
                        versteckt={{ id: i.id, nachweisId: u.id }}
                        text={`Die Datei wird gelöscht${u.vonVerwaltung ? "" : ", auch in der Ansicht der Person"}. Das lässt sich nicht rückgängig machen.`}
                      />
                    </li>
                  ))}
                </ul>
              </Karte>
            )}
            <Karte>
              <KarteKopf titel="Verlauf" />
              <ol className="divide-y divide-rand" data-testid="interessent-verlauf">
                {i.verlauf.map((v) => (
                  <li key={v.id} className="flex flex-col gap-1 px-5 py-3 text-sm">
                    <p className="text-xs text-gedaempft">
                      <span className="tabular-nums">{formatiereZeitpunkt(v.erstelltAm)}</span> · {v.wer ? `${v.wer}${v.ueberKey ? " (Schnittstelle)" : ""}` : "über den offenen Link"}
                    </p>
                    {standSatz(v) && <p className="font-medium">{standSatz(v)}</p>}
                    {v.notiz && <p className="lesebreite break-words whitespace-pre-line">{v.notiz}</p>}
                  </li>
                ))}
              </ol>
            </Karte>
          </div>
        </div>
      </div>
      {!web && !istOhneVertrag(i.stand) && i.eingaenge.length > 0 && <p className="mt-4 text-sm text-gedaempft">Es liegen Eingaben der Person vor. Sehen können sie Bearbeiter dieser Einheit.</p>}
    </>
  );
}
