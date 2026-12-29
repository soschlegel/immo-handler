import { AlertTriangle, ArrowLeft, CircleCheck, FileImage, FileText, PencilLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { groesseText } from "@/components/dokumente/felder";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { MAIL_STAND, MAIL_TON } from "@/components/mail/anzeige";
import { EntwurfFormular } from "@/components/mail/entwurf-formular";
import { MailKnopf } from "@/components/mail/mail-knopf";
import { ohneKostenTeile } from "@/components/nebenkosten/ohne-kosten";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Datenliste } from "@/components/ui/datenliste";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { istFesteAbrechnung } from "@/lib/abrechnung-sperre";
import { formatiereZeitpunkt } from "@/lib/datum";
import { MAIL_ART_TEXT, MAIL_WEG_TEXT, MAX_ANHANG_BYTES, pruefeEmpfaenger, zitat } from "@/lib/mail/regeln";
import { vermerkText } from "@/lib/mail/vermerk";
import { akteurFuerSeite } from "@/server/access/akteur";
import { oder404 } from "@/server/aktion";
import { ladeAuswahlDokumente } from "@/server/dienste/dokument-auswahl";
import { holeMail, holeZitatQuelle, type MailAnsicht } from "@/server/dienste/mail-listen";
import { entferneMailAnhangAktion, haengeMailDokumentAnAktion, klaereMailAktion, kopiereMailAktion, loescheMailAktion, sendeMailAktion } from "../aktionen";

export const metadata: Metadata = { title: "Ausgehende E-Mail" };

const absenderText = (name: string | null, adresse: string) => (name ? `${name} <${adresse}>` : adresse);

function Anhaenge({ m, bearbeiten }: { m: MailAnsicht; bearbeiten: boolean }) {
  const summe = m.anhaenge.reduce((s, a) => s + a.groesse, 0);
  if (m.anhaenge.length === 0) return <p className="text-sm text-gedaempft">Keine Anhänge.</p>;
  return (
    <div className="flex flex-col gap-2">
      <ul className="divide-y divide-rand rounded-lg border border-rand text-sm" aria-label="Anhänge">
        {m.anhaenge.map((a) => {
          const Icon = a.mimeTyp.startsWith("image/") ? FileImage : FileText;
          const datei = a.dokumentId ? `/api/dokumente/${a.dokumentId}/datei` : a.schadenFotoId && m.schaden ? `/api/schaeden/${m.schaden.id}/fotos/${a.schadenFotoId}` : a.interessentSchreibenId && m.interessentId ? `/api/interessenten/${m.interessentId}/schreiben/${a.interessentSchreibenId}` : null;
          return (
            <li key={a.id} className="flex items-center gap-3 px-3 py-2">
              <Icon className="size-4 shrink-0 text-gedaempft" aria-hidden />
              <span className="min-w-0 flex-1 break-words">
                {datei ? <DateiVerweis imText href={datei}>{a.name}</DateiVerweis> : <>{a.name} <span className="text-gedaempft">(gelöscht)</span></>}
                <span className="block text-xs text-gedaempft">{groesseText(a.groesse)}</span>
              </span>
              {bearbeiten && (
                <LoeschenDialog
                  aktion={entferneMailAnhangAktion}
                  versteckt={{ id: m.id, baseVersion: String(m.version), anhangId: a.id }}
                  was="Anhang"
                  art="entfernen"
                  nurIcon
                  knopf={`${a.name} aus der E-Mail nehmen`}
                  text="Nur aus dieser E-Mail; das Dokument bzw. Foto selbst bleibt."
                />
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-gedaempft">
        Zusammen {groesseText(summe)}
        {bearbeiten && ` von höchstens ${groesseText(MAX_ANHANG_BYTES)}`}.
      </p>
    </div>
  );
}

function Empfaenger({ m }: { m: MailAnsicht }) {
  if (m.an.length === 0) return <span className="font-medium text-fehler">noch kein Empfänger</span>;
  return (
    <ul className="flex flex-col gap-1">
      {pruefeEmpfaenger(m.an, m.bekannt).map((e) => (
        <li key={e.adresse} className="break-words">
          <span className="font-medium">{e.adresse}</span>{" "}
          {m.abgelehnt.includes(e.adresse) ? (
            <Abzeichen ton="fehler">vom Server abgelehnt</Abzeichen>
          ) : e.name ? (
            <span className="text-gedaempft">{e.name}</span>
          ) : (
            m.status === "ENTWURF" && <Abzeichen ton="warnung">nicht in den Stammdaten</Abzeichen>
          )}
        </li>
      ))}
    </ul>
  );
}

const Nachricht = ({ text }: { text: string }) => <pre className="lesebreite font-sans text-sm leading-relaxed break-words whitespace-pre-wrap">{text}</pre>;

export default async function AusgehendeMailSeite({ params, searchParams }: PageProps<"/postfach/gesendet/[id]">) {
  const { id } = await params;
  const { schritt } = await searchParams;
  const akteur = await akteurFuerSeite();
  const m = await oder404(holeMail(akteur, id));
  const { rechte } = m;
  const entwurf = m.status === "ENTWURF";
  const vorschau = entwurf && (schritt === "vorschau" || !rechte.schreiben);
  const bearbeiten = entwurf && !vorschau;
  const [dokumente, quelle] = await Promise.all([
    bearbeiten && ["SCHREIBEN", "ANTWORT", "DOKUMENT"].includes(m.art) ? ladeAuswahlDokumente(akteur, `mail:${m.id}`) : [],
    bearbeiten && m.art === "ANTWORT" ? holeZitatQuelle(akteur, m.id) : null,
  ]);
  const versteckt = { id: m.id, baseVersion: String(m.version) };
  const fremd = pruefeEmpfaenger(m.an, m.bekannt).filter((e) => e.name === null);
  const weg = m.gewaehlt;
  const ohneKosten = ohneKostenTeile(m.ohneKosten);

  const bezug = m.bezug && {
    titel: m.art === "ANTWORT" ? "Antwort auf" : "Gehört zu",
    wert: <Verweis href={m.bezug.href}>{m.bezug.text}</Verweis>,
    breit: true,
  };

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Gesendet", href: "/postfach/gesendet" }, { text: MAIL_ART_TEXT[m.art] }]} />}
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 break-words">{bearbeiten ? (m.art === "ANTWORT" ? "Antwort schreiben" : "E-Mail schreiben") : vorschau ? "Vorschau" : m.betreff}</span>
            <Abzeichen ton={MAIL_TON[m.zustand]}>{MAIL_STAND[m.zustand]}</Abzeichen>
          </span>
        }
        beschreibung={bearbeiten ? "Gesendet wird erst nach der Vorschau mit „Jetzt senden“." : vorschau ? "Genau so geht die E-Mail hinaus." : undefined}
        aktionen={
          <>
            {!entwurf && m.rueckweg && (
              <Link href={m.rueckweg.href} className={buttonKlassen("sekundaer", "klein")}>
                <ArrowLeft aria-hidden />
                {m.rueckweg.text}
              </Link>
            )}
            {(entwurf ? rechte.schreiben : rechte.loeschen && m.zustand !== "WIRD_GESENDET") && (
              <LoeschenDialog
                aktion={loescheMailAktion}
                id={m.id}
                was={entwurf ? "Entwurf" : "E-Mail"}
                art={entwurf ? "verwerfen" : "loeschen"}
                text={entwurf ? "Der Entwurf wird gelöscht. Dokumente, Schreiben und Fotos bleiben." : "Die E-Mail verschwindet hier und mit ihr der Versandvermerk am Dokument. Beim Empfänger ändert sich nichts. Das lässt sich nicht rückgängig machen."}
              />
            )}
          </>
        }
      />

      {m.wahl?.grund && (
        <Meldung className="mb-6">
          {m.wahl.grund} {m.wahl.einrichten && <Verweis imText href={m.wahl.einrichten}>Versandweg anlegen</Verweis>}
        </Meldung>
      )}
      {m.frueher.length > 0 && (
        <Meldung ton="hinweis" className="mb-6">
          {m.art === "DOKUMENT" ? "Ein angehängtes Dokument" : "Dieses Schreiben"} ging schon einmal hinaus: {vermerkText(m.frueher[0])}.
        </Meldung>
      )}
      {m.zustand === "UNKLAR" && (
        <Meldung className="mb-6">
          Der Ausgang ist unklar: Der Server hat den Empfang nicht bestätigt. Bitte im Postfach des Absenders{m.absender ? ` (${m.absender})` : ""} oder beim Empfänger nachsehen, bevor Sie erneut senden.
        </Meldung>
      )}
      {m.zustand === "FEHLGESCHLAGEN" && <Meldung className="mb-6">Nicht gesendet. {m.fehler}</Meldung>}
      {m.zustand === "WIRD_GESENDET" && (
        <Meldung ton="hinweis" className="mb-6">
          Die E-Mail wird gerade gesendet. Bitte die Seite in einem Moment neu laden.
        </Meldung>
      )}

      {bearbeiten ? (
        <div className="grid items-start gap-6 @container lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Karte className="min-w-0">
            <KarteInhalt>
              <EntwurfFormular wege={(m.wahl?.wege ?? []).map((w) => ({ wert: w.id, text: `${w.bezeichnung} – ${w.adresse}`, gruppe: w.eigentuemer.name }))} versandwegId={weg?.id ?? ""} id={m.id} version={m.version} an={m.an} betreff={m.betreff} text={m.text} bekannt={m.bekannt} zurWahl={m.art === "DOKUMENT"} zitat={quelle && zitat(quelle)} />
            </KarteInhalt>
          </Karte>
          <div className="flex min-w-0 flex-col gap-6">
            <Karte>
              <KarteKopf
                titel="Anhänge"
                aktionen={
                  dokumente.length > 0 && (
                    <FormularDialog
                      knopf="Dokument anhängen"
                      icon="plus"
                      titel="Dokument anhängen"
                      beschreibung="Geschützte Dokumente (Selbstauskunft, Nachweise) stehen nicht zur Wahl."
                      aktion={haengeMailDokumentAnAktion}
                      felder={[{ name: "dokumentId", beschriftung: "Dokument", typ: "dokument", pflicht: true, breit: true, auswahl: { dokumente, verwendung: "mailanhang", quelle: `mail:${m.id}` } }]}
                      versteckt={versteckt}
                      absenden="Anhängen"
                      rueckmeldung="Angehängt"
                    />
                  )
                }
              />
              <KarteInhalt>
                <Anhaenge m={m} bearbeiten />
              </KarteInhalt>
            </Karte>
            {bezug && (
              <Karte>
                <KarteInhalt>
                  <Datenliste eintraege={[bezug]} />
                </KarteInhalt>
              </Karte>
            )}
          </div>
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" data-testid={vorschau ? "mail-vorschau" : "mail-gesendet"}>
          <Karte className="min-w-0">
            <KarteInhalt className="flex flex-col gap-5">
              <Datenliste
                eintraege={[
                  { titel: "Von", wert: vorschau ? (weg ? absenderText(weg.absenderName, weg.adresse) : <span className="font-medium text-fehler">noch kein Versandweg gewählt</span>) : m.absender ? absenderText(m.absenderName, m.absender) : "–", breit: true },
                  { titel: "An", wert: <Empfaenger m={m} />, breit: true },
                  ...((vorschau ? weg?.antwortAn : m.antwortAn) ? [{ titel: "Antworten gehen an", wert: vorschau ? weg!.antwortAn : m.antwortAn, breit: true }] : []),
                  { titel: "Betreff", wert: m.betreff, breit: true },
                ]}
              />
              <div className="border-t border-rand pt-5">
                <Nachricht text={m.text} />
              </div>
            </KarteInhalt>
          </Karte>
          <div className="flex min-w-0 flex-col gap-6">
            <Karte>
              <KarteKopf titel="Anhänge" />
              <KarteInhalt>
                <Anhaenge m={m} bearbeiten={false} />
              </KarteInhalt>
            </Karte>
            {vorschau ? (
              rechte.schreiben && (
                <Karte>
                  <KarteInhalt className="flex flex-col gap-4">
                    {fremd.length > 0 && (
                      <p className="flex items-start gap-2 text-sm font-medium text-warnung">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                        <span className="min-w-0 break-words">
                          {fremd.map((e) => e.adresse).join(", ")} {fremd.length === 1 ? "steht" : "stehen"} nicht in den Stammdaten zu diesem Vorgang. Bitte die Adresse genau prüfen.
                        </span>
                      </p>
                    )}
                    {m.an.length === 0 && <p className="text-sm font-medium text-warnung">Es fehlt noch ein Empfänger. Bitte unter „Bearbeiten“ eintragen.</p>}
                    {!weg && <p className="text-sm font-medium text-warnung">Es fehlt noch ein Versandweg, den Sie nutzen können. Bitte unter „Bearbeiten“ wählen.</p>}
                    {weg && (
                      <p className="text-sm text-gedaempft">
                        Versandweg <span className="font-medium text-text">{weg.bezeichnung}</span> ({MAIL_WEG_TEXT[weg.art]}, {weg.eigentuemer.name}). Nach dem Klick lässt sich die E-Mail nicht zurückholen.
                      </p>
                    )}
                    <div className="flex flex-wrap items-start gap-2">
                      {weg && m.an.length > 0 && (
                        ohneKosten.felder.length > 0 ? (
                          <FormularDialog knopf="Jetzt senden" knopfVariante="primaer" titel="Abrechnung ohne Kosten senden?" aktion={sendeMailAktion} vorspann={ohneKosten.hinweis} felder={ohneKosten.felder} versteckt={{ ...versteckt, versandwegId: weg.id, absender: weg.adresse, ...ohneKosten.versteckt }} absenden="Trotzdem senden" />
                        ) : (
                          <MailKnopf aktion={sendeMailAktion} versteckt={{ ...versteckt, versandwegId: weg.id, absender: weg.adresse }} text="Jetzt senden" laeuftText="Wird gesendet …" variante="primaer" senden />
                        )
                      )}
                      <Link href={`/postfach/gesendet/${m.id}`} className={buttonKlassen("sekundaer", "klein")}>
                        <PencilLine aria-hidden />
                        Bearbeiten
                      </Link>
                    </div>
                  </KarteInhalt>
                </Karte>
              )
            ) : (
              <Karte>
                <KarteKopf titel="Versand" />
                <KarteInhalt className="flex flex-col gap-4">
                  <Datenliste
                    eintraege={[
                      { titel: m.gesendetAm ? "Gesendet am" : "Versuch am", wert: m.versuchAm && formatiereZeitpunkt(m.gesendetAm ?? m.versuchAm) },
                      { titel: "Gesendet von", wert: m.person },
                      { titel: "Versandweg", wert: m.weg && `${m.wegBezeichnung ?? ""} (${MAIL_WEG_TEXT[m.weg]})`.trim() },
                      ...(bezug ? [bezug] : []),
                    ]}
                  />
                  {m.zustand === "GESENDET" && (
                    <p className="flex items-start gap-2 text-xs text-gedaempft">
                      <CircleCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      <span>Der Server hat die E-Mail angenommen. Ob sie ankam und gelesen wurde, weiß die App nicht; Fehlermeldungen kommen an das Postfach des Absenders.</span>
                    </p>
                  )}
                  {m.abrechnung && m.zustand === "GESENDET" && !istFesteAbrechnung(m.abrechnung) && (
                    <p className="text-sm">
                      Die Abrechnung {m.abrechnung.jahr} gilt damit noch nicht als versendet. Ob diese E-Mail der maßgebliche Versand ist, entscheiden Sie:{" "}
                      <Verweis imText href={`/abrechnungen/${m.abrechnung.id}`}>Zur Abrechnung</Verweis>
                    </p>
                  )}
                  {rechte.schreiben && m.art !== "TEST" && (m.zustand === "UNKLAR" || m.zustand === "FEHLGESCHLAGEN") && (
                    <div className="flex flex-wrap items-start gap-2 border-t border-rand pt-4">
                      {m.zustand === "UNKLAR" && (
                        <>
                          <MailKnopf aktion={klaereMailAktion} versteckt={{ ...versteckt, gesendet: "ja" }} ohneSymbol text="Ist angekommen" laeuftText="Wird eingetragen …" />
                          <MailKnopf aktion={klaereMailAktion} versteckt={{ ...versteckt, gesendet: "nein" }} ohneSymbol text="Ging nicht hinaus" laeuftText="Wird eingetragen …" />
                        </>
                      )}
                      <MailKnopf aktion={kopiereMailAktion} versteckt={{ id: m.id }} text="Als neuen Entwurf öffnen" />
                    </div>
                  )}
                </KarteInhalt>
              </Karte>
            )}
          </div>
        </div>
      )}
    </>
  );
}
