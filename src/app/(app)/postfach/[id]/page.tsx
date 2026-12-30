import { SICHTBAR } from "@/lib/kurzliste";
import { auchKandidaten, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { Download, FileImage, FileText, Paperclip } from "lucide-react";
import type { Metadata } from "next";
import { absenderAnzeige, emailOrt, ZEITPUNKT } from "@/components/emails/anzeige";
import { ortOptionen, regelFelder, zielOptionen } from "@/components/emails/optionen";
import { groesseText } from "@/components/dokumente/felder";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { ortSchluessel } from "@/lib/dokument-ort";
import { vorgangFeld } from "@/components/vorgang/vorgang-feld-definition";
import { vorgangText } from "@/lib/vorgang/vorgang";
import type { VermerkArt } from "@/lib/email-vermerke";
import { rechteAmOrt } from "@/server/access/sicht";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben, darfVerwalten } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { MailKnopf } from "@/components/mail/mail-knopf";
import { MailListe } from "@/components/mail/mail-liste";
import { listeOrte } from "@/server/dienste/dokumente";
import { OhneWegKnopf } from "@/components/mail/mail-am-dokument";
import { holeMailBereit, listeMails } from "@/server/dienste/mail-listen";
import { holeEmail } from "@/server/dienste/emails";
import { ortsVorschlaegeFuerEmail } from "@/server/dienste/email-vorschlag";
import { listeHausverwaltungen } from "@/server/dienste/hausverwaltungen";
import { aufgabenAuswahl, aufgabenVorlageAusEmail } from "@/server/dienste/aufgaben";
import { AufgabeDialog } from "@/components/aufgaben/aufgabe-dialog";
import { aufgabenOptionen } from "@/components/aufgaben/felder";
import { legeAufgabeAnAktion } from "../../aufgaben/aktionen";
import { entwirfAntwortMailAktion } from "../gesendet/aktionen";
import { legeRegelAnAktion, loescheEmailAktion, ordneEmailZuAktion } from "../aktionen";

export const metadata: Metadata = { title: "E-Mail" };

const VERMERK_VORSPANN: Record<VermerkArt, string> = {
  fehler: "übersprungen: ",
  eingebettet: "nicht abgelegt: ",
  vorhanden: "kein zweites Dokument, ",
  "auch-anderswo": "abgelegt; ",
  bereinigt: "",
};

export default async function EmailSeite({ params, searchParams }: PageProps<"/postfach/[id]">) {
  const { id } = await params;
  const suche = (await searchParams) as Record<string, string | string[] | undefined>;
  const akteur = await akteurFuerSeite();
  const e = await oder404(holeEmail(akteur, id));
  // Eingeschränkte Sicht: an einem Ort nach dessen Recht; nicht zugeordnete eigene Post darf die Person zuordnen.
  const zugeordnet = !!(e.wohnobjektId || e.wohnungId || e.mietverhaeltnisId || e.abrechnungId);
  const rechte = zugeordnet ? await rechteAmOrt(akteur, e) : null;
  const schreiben = rechte ? rechte.schreiben : darfSchreiben(akteur);
  const ort = emailOrt(e);
  const [orte, hvs] = schreiben ? await Promise.all([listeOrte(akteur, { auchKandidaten: auchKandidaten(suche) }), listeHausverwaltungen(akteur)]) : [null, []];
  // Paket „dokumente“: naheliegender Ort aus dem Absender; der jetzige ist keiner mehr.
  const vorschlaege = schreiben ? (await ortsVorschlaegeFuerEmail(akteur, e.id)).map((v) => ({ wert: ortSchluessel(v.ort), grund: v.grund })).filter((v) => v.wert !== ort?.schluessel) : [];
  const [aufgabenWahl, vorlage] = schreiben
    ? await Promise.all([aufgabenAuswahl(akteur, undefined, { auchKandidaten: auchKandidaten(suche) }), aufgabenVorlageAusEmail(akteur, e.id)])
    : [null, null];

  // Paket „mailversand“: Antworten auf diese E-Mail
  const [bereit, antworten] = await Promise.all([holeMailBereit(akteur, { emailId: e.id }), listeMails(akteur, { emailId: e.id, proSeite: 20 })]);
  const eingebettet = e.uebersprungeneAnhaenge.filter((u) => u.art === "eingebettet");
  const domain = e.vonAdresse.includes("@") ? e.vonAdresse.slice(e.vonAdresse.lastIndexOf("@")) : "";
  const musterOptionen = [
    ...(e.vonAdresse ? [{ wert: e.vonAdresse, text: `nur ${e.vonAdresse}` }] : []),
    ...(domain ? [{ wert: domain, text: `alle Adressen ${domain}` }] : []),
  ];

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Postfach", href: "/postfach" }, { text: "E-Mail" }]} />}
        titel={<span className="break-words">{e.betreff || "(ohne Betreff)"}</span>}
        beschreibung={`${ZEITPUNKT.format(e.datum)} · ${absenderAnzeige(e.von)}`}
        aktionen={
          <>
            {schreiben && bereit.schreibbar && bereit.grund && <OhneWegKnopf bereit={bereit} text="Antworten" />}
            {schreiben && bereit.schreibbar && !bereit.grund && <MailKnopf aktion={entwirfAntwortMailAktion} versteckt={{ emailId: e.id }} text="Antworten" variante="primaer" />}
            {orte && (
              <FormularDialog
                knopf="Zuordnen"
                icon="stift"
                titel="E-Mail zuordnen"
                beschreibung="Von Hand gesetzt: Spätere Abrufe und Regeln ändern diese Zuordnung nicht. Anhänge am bisherigen Ort gehen mit, auch zum Vorgang."
                aktion={ordneEmailZuAktion}
                felder={[{ name: "ort", beschriftung: "Gehört zu", typ: "ort", optionen: ortOptionen(orte), ortsVorschlaege: vorschlaege, leer: "Keine Zuordnung", auswahlTitel: "Zuordnen zu …", breit: true }, vorgangFeld("email")]}
                werte={{ ort: ort?.schluessel ?? "" }}
                versteckt={{ id: e.id, baseVersion: String(e.version) }}
              />
            )}
            {aufgabenWahl && vorlage && (
              <AufgabeDialog
                knopf="Aufgabe aus dieser E-Mail"
                icon="plus"
                titel="Aufgabe aus dieser E-Mail"
                beschreibung="Titel und Ort sind aus Betreff und Zuordnung vorbelegt; die E-Mail steht danach an der Aufgabe."
                aktion={legeAufgabeAnAktion}
                optionen={aufgabenOptionen(aufgabenWahl)}
                werte={vorlage}
                absenden="Anlegen"
              />
            )}
            {orte && musterOptionen.length > 0 && (
              <FormularDialog
                knopf="Regel für diesen Absender"
                icon="plus"
                titel="Regel anlegen"
                beschreibung="Mails dieser Adresse bzw. Domain werden künftig abgerufen und automatisch zugeordnet."
                aktion={legeRegelAnAktion}
                felder={regelFelder(zielOptionen(orte, hvs), musterOptionen)}
                werte={{ muster: musterOptionen[0].wert, mitZuordnen: "ja", ziel: ort?.schluessel.startsWith("abrechnung:") ? "" : (ort?.schluessel ?? "") }}
                absenden="Anlegen"
              />
            )}
            {(rechte ? rechte.verwalten : darfVerwalten(akteur)) && (
              <LoeschenDialog
                was="E-Mail"
                aktion={loescheEmailAktion}
                id={e.id}
                text="Die E-Mail wird hier gelöscht (nicht in Gmail). Anhänge, die nur an der E-Mail hängen, werden mitgelöscht; Anhänge an einem Wohnobjekt, einer Einheit oder einem Mietverhältnis bleiben. Wird die Mail später erneut gefunden, kann ein Abruf sie wieder holen."
              />
            )}
          </>
        }
      />
      {schreiben && <KandidatenUmschalter pfad={`/postfach/${id}`} suche={suche} className="-mt-2 mb-4 max-sm:mb-1" />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Karte className="min-w-0">
          <KarteKopf titel="Nachricht" beschreibung="Nur Text; Links und Bilder werden nicht geöffnet oder geladen." />
          <KarteInhalt>
            {e.text.trim() ? (
              <pre className="max-h-[48rem] overflow-auto font-sans text-sm leading-relaxed break-words whitespace-pre-wrap">{e.text}</pre>
            ) : (
              <p className="text-sm text-gedaempft">Diese E-Mail hat keinen Text.</p>
            )}
          </KarteInhalt>
        </Karte>

        <div className="flex min-w-0 flex-col gap-6 self-start">
          <Karte>
            <KarteKopf titel="Kopf" />
            <KarteInhalt>
              <Datenliste
                eintraege={[
                  { titel: "Von", wert: e.von, breit: true },
                  { titel: "An", wert: e.an, breit: true },
                  { titel: "Kopie", wert: e.cc, breit: true },
                  { titel: "Datum", wert: ZEITPUNKT.format(e.datum) },
                  {
                    titel: "Zuordnung",
                    wert: ort ? (
                      <Verweis href={ort.href}>{ort.text}</Verweis>
                    ) : e.hausverwaltung ? (
                      <span className="text-gedaempft">nur Hausverwaltung, kein Ort</span>
                    ) : (
                      <Abzeichen ton="warnung">nicht zugeordnet</Abzeichen>
                    ),
                    breit: true,
                  },
                  { titel: "Vorgang", wert: e.zuVorgang && <Verweis href={e.zuVorgang.href}>{vorgangText(e.zuVorgang)}</Verweis>, breit: true },
                  {
                    titel: "Hausverwaltung",
                    wert: e.hausverwaltung && (
                      <Verweis href={`/hausverwaltungen/${e.hausverwaltung.id}`}>{e.hausverwaltung.name}</Verweis>
                    ),
                  },
                  { titel: "Kontakt", wert: e.kontakt ? e.kontakt.name || e.kontakt.firma : null },
                  { titel: "Zugeordnet", wert: e.zuordnungVonHand ? "von Hand" : ort || e.hausverwaltung ? "automatisch" : null },
                ]}
                className="[&_dd]:break-words"
              />
            </KarteInhalt>
          </Karte>

          <Karte>
            <KarteKopf titel="Anhänge" />
            {e.anhaenge.length === 0 && e.uebersprungeneAnhaenge.length === 0 ? (
              <KarteInhalt className="flex items-center gap-2 text-sm text-gedaempft">
                <Paperclip className="size-4" aria-hidden />
                Keine Anhänge.
              </KarteInhalt>
            ) : (
              <ul className="divide-y divide-rand">
                {e.anhaenge.map((d) => {
                  const Icon = d.mimeTyp.startsWith("image/") ? FileImage : FileText;
                  return (
                    <li key={d.id} data-linkzeile className="flex items-center gap-3 px-5 py-3 text-sm">
                      <Icon className="size-4 shrink-0 text-gedaempft" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <ZeilenLink href={`/dokumente/${d.id}`} className="block min-w-0 truncate">{d.titel}</ZeilenLink>
                        <span className="block truncate text-xs text-gedaempft">
                          {d.dateiname} · {groesseText(d.groesse)}
                        </span>
                      </div>
                      <a
                        href={`/api/dokumente/${d.id}/datei?download=1`}
                        aria-label={`${d.titel} herunterladen`}
                        className="inline-flex rounded-md p-1.5 text-gedaempft max-sm:-my-1.5 max-sm:p-3 hover:bg-flaeche-2 hover:text-text"
                      >
                        <Download className="size-4" aria-hidden />
                      </a>
                    </li>
                  );
                })}
                {e.uebersprungeneAnhaenge
                  .filter((u) => u.art !== "eingebettet")
                  .map((u, i) => (
                    <li key={`u${i}`} className="flex items-start gap-3 px-5 py-3 text-sm">
                      <Paperclip className="mt-0.5 size-4 shrink-0 text-gedaempft" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <span className={cn("block truncate text-gedaempft", u.art === "fehler" && "line-through")}>{u.name}</span>
                        <span className="block text-xs break-words text-gedaempft">
                          {VERMERK_VORSPANN[u.art]}
                          {u.grund}
                          {u.dokument && (
                            <>
                              {" · "}
                              <Verweis imText href={`/dokumente/${u.dokument.id}`}>
                                {u.art === "bereinigt" ? "behaltenes Dokument" : "vorhandenes Dokument"} „{u.dokument.titel}“ öffnen
                              </Verweis>
                            </>
                          )}
                        </span>
                      </div>
                    </li>
                  ))}
                {eingebettet.length > 0 && (
                  <li className="px-5 py-3 text-sm">
                    <details>
                      <summary className="cursor-pointer text-gedaempft">
                        {eingebettet.length === 1 ? "1 eingebettetes Bild" : `${eingebettet.length} eingebettete Bilder`} (Signatur, Logo) nicht abgelegt
                      </summary>
                      <ul className="mt-2 flex flex-col gap-1 text-xs text-gedaempft">
                        {eingebettet.map((u, i) => (
                          <li key={i} className="break-words">
                            {u.name}: {u.grund}
                          </li>
                        ))}
                      </ul>
                    </details>
                  </li>
                )}
              </ul>
            )}
          </Karte>
        </div>
      </div>
      <div className="mt-6">
        <MailListe grenze={SICHTBAR} mails={antworten.eintraege} ohneBezug ueberschrift={`Antworten aus der App (${antworten.gesamt})`} />
      </div>
    </>
  );
}
