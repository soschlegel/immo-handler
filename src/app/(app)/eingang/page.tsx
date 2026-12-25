import { ortOptionen, titelOrte } from "@/components/emails/optionen";
import type { OrtsOption } from "@/lib/orts-optionen";
import { auchKandidaten, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { ExternalLink, FileText, FolderInput, Image as BildIcon } from "lucide-react";
import type { Metadata } from "next";
import { groesseText, KATEGORIE_OPTIONEN, ROLLE_FELD, TITEL_HINWEIS } from "@/components/dokumente/felder";
import { EingangsBlatt } from "@/components/eingang/eingangs-blatt";
import { HochladenDialog } from "@/components/eingang/hochladen-dialog";
import { ZusammenfuegenDialog } from "@/components/eingang/zusammenfuegen-dialog";
import { BuchungDialog } from "@/components/finanzen/buchung-dialog";
import { buchungsOptionen } from "@/components/finanzen/felder";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import type { FeldDefinition } from "@/components/formular/typen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte } from "@/components/ui/karte";
import { Klapptext } from "@/components/ui/klapptext";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { imBrowserAnzeigbar } from "@/lib/dateitypen";
import { AUFBEWAHRUNG_TAGE, istTeilenStatus, TEILEN_STATUS } from "@/lib/eingang";
import { istFoto } from "@/lib/fotos-dokument";
import { akteurFuerSeite } from "@/server/access/akteur";
import { listeOrte } from "@/server/dienste/dokumente";
import { darfEingang, listeEingang } from "@/server/dienste/eingang";
import { finanzAuswahl } from "@/server/dienste/finanz-auswahl";
import { legeKandidatAusExposeAktion } from "@/app/(app)/kaufkandidaten/expose-aktionen";
import { bucheAlsBelegAktion, ordneZuAktion, verwerfeAktion } from "./aktionen";
import { formatiereZeitpunkt } from "@/lib/datum";

export const metadata: Metadata = { title: "Eingang" };


function zuordnenFelder(orte: OrtsOption[], titelVorschlag: FeldDefinition["titelVorschlag"]): FeldDefinition[] {
  return [
    { name: "ort", beschriftung: "Gehört zu", typ: "ort", optionen: orte, auswahlTitel: "Zuordnen zu …", pflicht: true, breit: true },
    { name: "titel", beschriftung: "Titel", hinweis: TITEL_HINWEIS.replace("der Datei", "des Orts"), breit: true, titelVorschlag },
    { name: "kategorie", beschriftung: "Kategorie", typ: "auswahl", optionen: KATEGORIE_OPTIONEN, pflicht: true },
    { name: "datum", beschriftung: "Datum", typ: "datum", hinweis: "Datum des Schreibens" },
    { ...ROLLE_FELD, hinweis: "Nur, wenn das Dokument zu einer Abrechnung gehört", breit: true },
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  ];
}

function statusMeldung(parameter: Record<string, string | string[] | undefined>) {
  const s = parameter.status;
  if (!istTeilenStatus(s)) return null;
  const m = TEILEN_STATUS[s];
  const zahl = (k: string) => (typeof parameter[k] === "string" && /^\d{1,3}$/.test(parameter[k] as string) ? Number(parameter[k]) : null);
  const angenommen = zahl("angenommen");
  const abgelehnt = zahl("abgelehnt");
  let text: string = m.text;
  if (s === "ok" && angenommen) text = angenommen === 1 ? "Eine Datei im Eingang abgelegt." : `${angenommen} Dateien im Eingang abgelegt.`;
  if (s === "teilweise" && angenommen !== null && abgelehnt !== null) {
    text = `${angenommen} angenommen, ${abgelehnt} abgelehnt (nicht erlaubter Typ, leer oder größer als 25 MB).`;
  }
  return <Meldung ton={m.ton === "fehler" ? "fehler" : "hinweis"} className="mb-6">{text}</Meldung>;
}

export default async function EingangSeite({ searchParams }: PageProps<"/eingang">) {
  const akteur = await akteurFuerSeite();
  if (!darfEingang(akteur)) {
    return (
      <>
        <Seitenkopf titel="Eingang" />
        <LeererZustand
          icon={FolderInput}
          titel="Kein Zugriff"
          text="Der Eingang steht erst ab der Rolle Bearbeiter zur Verfügung."
        />
      </>
    );
  }
  const parameter = await searchParams;
  const kandidaten = auchKandidaten(parameter);
  const [eintraege, o, auswahl] = await Promise.all([
    listeEingang(akteur),
    listeOrte(akteur, { auchKandidaten: kandidaten }),
    finanzAuswahl(akteur, undefined, { auchKandidaten: kandidaten }),
  ]);
  // Paket „beleg“: „Als Beleg buchen“ – Orte, Mietverhältnisse und Selbstnutzung wie im Buchungsdialog; vorhandene
  // Belege braucht es nicht (die Datei des Eintrags ist der Beleg).
  const buchungsAuswahl = { ...buchungsOptionen(auswahl), belege: [] };
  const orte = ortOptionen(o);
  const vorschlagsOrte = titelOrte(o);
  // Paket „fotos“: Fotos des Eingangs lassen sich zu einem PDF zusammenfügen; gerade gemeinsam geteilte sind vorgewählt.
  const fotos = eintraege.filter((e) => istFoto({ name: e.dateiname, typ: e.mimeTyp })).map((e) => ({ id: e.id, name: e.dateiname, mimeTyp: e.mimeTyp }));
  const geteilt = (typeof parameter.zusammen === "string" ? parameter.zusammen.split(",") : []).filter((id) => fotos.some((f) => f.id === id));

  return (
    <>
      <Seitenkopf
        titel="Eingang"
        beschreibung={`Geteilte und hochgeladene Dateien, die noch keinem Ort zugeordnet sind. Nur für Sie sichtbar; Einträge werden nach ${AUFBEWAHRUNG_TAGE} Tagen entfernt.`}
        aktionen={<HochladenDialog />}
      />
      <KandidatenUmschalter pfad="/eingang" suche={parameter as Record<string, string | string[] | undefined>} className="-mt-2 mb-4" />
      {statusMeldung(parameter)}
      {fotos.length > 1 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-gedaempft">
          <span>{geteilt.length > 1 ? "Gehören die Fotos zu einem Schreiben?" : "Mehrere Fotos sind Seiten eines Schreibens?"}</span>
          <ZusammenfuegenDialog key={geteilt.join()} fotos={fotos} vorgewaehlt={geteilt.length > 1 ? geteilt : []} hervorheben={geteilt.length > 1} />
        </div>
      )}
      {eintraege.length === 0 ? (
        <LeererZustand
          icon={FolderInput}
          titel="Der Eingang ist leer"
          text={`So kommt etwas hinein: am Handy mit installierter App eine Datei im Teilen-Menü an „Immobilien“ schicken (Android), hier über „Dateien in den Eingang legen“ oder über einen verbundenen Assistenten (Hochladen ohne Ziel). Was nicht zugeordnet wird, entfernt die App nach ${AUFBEWAHRUNG_TAGE} Tagen.`}
        />
      ) : (
        <Karte>
          <ul className="divide-y divide-rand">
            {eintraege.map((e) => {
              const Icon = e.mimeTyp.startsWith("image/") ? BildIcon : FileText;
              const inline = imBrowserAnzeigbar(e.mimeTyp);
              const datei = `/api/eingang/${e.id}/datei`;
              // Paket „nacharbeit8“: Fotos von Blättern zuschneiden wie beim Hochladen; PDFs und TIFF bleiben, wie sie sind.
              const blatt = istFoto({ name: e.dateiname, typ: e.mimeTyp }) && (
                <EingangsBlatt id={e.id} name={e.dateiname} mimeTyp={e.mimeTyp} ohneBlatt={{ feld: "kategorie", wert: "FOTO" }} />
              );
              return (
                <li key={e.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-flaeche-2 text-gedaempft">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <a
                        href={inline ? datei : `${datei}?download=1`}
                        target={inline ? "_blank" : undefined}
                        rel="noopener"
                        className="font-medium break-words text-text underline-offset-4 hover:text-akzent hover:underline"
                      >
                        {e.dateiname}
                      </a>
                      <p className="text-xs text-gedaempft">
                        {groesseText(e.groesse)} · {formatiereZeitpunkt(e.erstelltAm)}
                      </p>
                      {(e.titel || e.text) && (
                        <Klapptext text={[e.titel, e.text].filter(Boolean).join(" – ")} zeilenumbrueche className="mt-1 text-sm text-gedaempft" />
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 pl-12 sm:pl-0">
                    {inline && (
                      // Auf dem Handy reicht der Dateiname als Link; der Knopf erscheint erst ab Tablet-Breite.
                      <span className="hidden sm:inline-flex">
                        <a href={datei} target="_blank" rel="noopener" className={buttonKlassen("geist", "klein")}>
                          <ExternalLink aria-hidden />
                          Ansehen
                        </a>
                      </span>
                    )}
                    <FormularDialog
                      adresse={formularName("zuordnen", e.id)}
                      knopf="Zuordnen"
                      knopfVariante="primaer"
                      titel="Zuordnen"
                      beschreibung={e.dateiname}
                      aktion={ordneZuAktion}
                      felder={zuordnenFelder(orte, { orte: vorschlagsOrte, dateiname: e.dateiname })}
                      werte={{ titel: e.titel ?? "", kategorie: "SONSTIGES" }}
                      versteckt={{ id: e.id }}
                      vorspann={blatt}
                      absenden="Zuordnen"
                    />
                    <BuchungDialog
                      adresse={formularName("beleg-buchen", e.id)}
                      knopf="Als Beleg buchen"
                      titel="Als Beleg buchen"
                      beschreibung="Legt eine Buchung an; die Datei wird ihr Beleg (Dokument am gewählten Ort). Danach ist der Eintrag erledigt."
                      aktion={bucheAlsBelegAktion}
                      optionen={buchungsAuswahl}
                      werte={{ art: "AUSGABE" }}
                      versteckt={{ id: e.id }}
                      neu
                      belegFest={e.dateiname}
                      belegZusatz={blatt}
                      absenden="Buchen"
                    />
                    <FormularDialog
                      knopf="Als Kaufkandidat"
                      titel="Als Kaufkandidat anlegen"
                      beschreibung="Legt einen Kaufkandidaten „Zu prüfen“ an und hängt diese Datei als Verkaufs-Exposé daran; danach „Exposé auslesen“."
                      aktion={legeKandidatAusExposeAktion}
                      felder={[]}
                      versteckt={{ eingangId: e.id }}
                      vorspann={blatt}
                      absenden="Anlegen"
                    />
                    <LoeschenDialog
                      art="verwerfen"
                      was="Eintrag"
                      aktion={verwerfeAktion}
                      id={e.id}
                      text={`„${e.dateiname}“ wird aus dem Eingang entfernt.`}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </Karte>
      )}
    </>
  );
}
