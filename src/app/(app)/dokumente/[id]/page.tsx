import { ortOptionen } from "@/components/emails/optionen";
import { einheitReiterHref } from "@/lib/einheit-reiter";
import { mvReiterHref } from "@/lib/mietverhaeltnis-reiter";
import type { OrtsOption } from "@/lib/orts-optionen";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { auchKandidaten, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { Download, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { abrechnungTitel } from "@/components/abrechnungen/felder";
import { KiSendenKnopf } from "@/components/dokumente/ki-senden-knopf";
import { AktionsKnopf } from "@/components/kaufrechner/aktions-knopf";
import { starteExposeAuslesenAktion, starteVergleichsmieteAktion } from "@/app/(app)/kaufkandidaten/expose-aktionen";
import { TextQuelleAbzeichen, TexterkennungTeil } from "@/components/dokumente/texterkennung-teil";
import { dokumentBearbeitenFelder, dokumentWerte, groesseText, KATEGORIE_BEZEICHNUNG, KI_STATUS } from "@/components/dokumente/felder";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { DokumentSendenKnopf, VermerkListe } from "@/components/mail/mail-am-dokument";
import { holeDokumentMailBereit, versandVermerke } from "@/server/dienste/mail-listen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Meldung } from "@/components/ui/meldung";
import { buttonKlassen } from "@/components/ui/button";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis } from "@/components/ui/verweis";
import { ROLLE_BEZEICHNUNG } from "@/lib/abrechnungs-rolle";
import { istTiff, imBrowserAnzeigbar } from "@/lib/dateitypen";
import { formatiereDatum } from "@/lib/datum";
import { HINWEIS_GRUNDLAGE_TEXTERKENNUNG, kiSendenSatz, planeKiSenden } from "@/lib/ki-grundlage";
import { ortSchluessel, ortVon } from "@/lib/dokument-ort";
import { freigabeBezeichnung } from "@/lib/mieter-freigabe";
import { vorgangText } from "@/lib/vorgang/vorgang";
import { darfDokumentLoeschen, rechteAmOrt } from "@/server/access/sicht";
import { akteurFuerSeite } from "@/server/access/akteur";

import { oder404 } from "@/server/aktion";
import { holeDokument, listeOrte } from "@/server/dienste/dokumente";
import { belegVerweiseAufDokument, belegVerweisText } from "@/server/dienste/dokument-verweise";
import { kiAnzeige } from "@/server/ki/aufruf";
import { endpunktFaehigkeit } from "@/server/ki/endpunkt";
import { ladeSharp } from "@/server/pdf/bilder";
import { texterkennungVerfuegbar } from "@/server/texterkennung/verfuegbar";
import { aendereDokumentAktion, loescheDokumentAktion, sendeAnKiAktion } from "../aktionen";

export const metadata: Metadata = { title: "Dokument" };

type Pfad = { text: string; href?: string }[];

export default async function DokumentSeite({ params, searchParams }: PageProps<"/dokumente/[id]">) {
  const { id } = await params;
  const suche = (await searchParams) as Record<string, string | string[] | undefined>;
  const akteur = await akteurFuerSeite();
  const d = await oder404(holeDokument(akteur, id));
  const [rechte, kiEinrichtung, ocr] = await Promise.all([rechteAmOrt(akteur, d), kiAnzeige(), texterkennungVerfuegbar()]);
  // Rückfrage beim Löschen: Verweise als Beleg, die dabei entfallen (nur sichtbare, nur wer löschen darf).
  const verweisText = rechte.verwalten ? belegVerweisText(await belegVerweiseAufDokument(akteur, d.id)) : null;
  const schreiben = rechte.schreiben;
  // Pakete „mailversand“, „pdfversand“
  const [mailBereit, vermerke] = await Promise.all([holeDokumentMailBereit(akteur, d.id), versandVermerke(akteur, [d.id])]);
  const versand = vermerke.get(d.id) ?? [];
  // Paket „interessenten“: Inhalt geschützter Dokumente nur mit Schreibrecht (prüft auch der Dienst)
  const mitDatei = !d.geschuetzt || schreiben;
  const ort = ortVon(d);

  let pfad: Pfad = [];
  if (d.wohnobjekt) pfad = [{ text: d.wohnobjekt.name, href: `/wohnobjekte/${d.wohnobjekt.id}` }];
  else if (d.wohnung) {
    pfad = [
      { text: d.wohnung.wohnobjekt.name, href: `/wohnobjekte/${d.wohnung.wohnobjekt.id}` },
      { text: d.wohnung.bezeichnung, href: einheitReiterHref(d.wohnung.id, "dokumente") },
    ];
  } else if (d.mietverhaeltnis) {
    pfad = [
      { text: d.mietverhaeltnis.wohnung.bezeichnung, href: einheitReiterHref(d.mietverhaeltnis.wohnung.id, "vermietung") },
      { text: d.mietverhaeltnis.mieter.map((m) => m.name).join(", ") || "Mietverhältnis", href: mvReiterHref(d.mietverhaeltnis.id, "dokumente") },
    ];
  } else if (d.abrechnung) {
    pfad = [
      { text: "Abrechnungen", href: "/abrechnungen" },
      { text: `${abrechnungTitel(d.abrechnung)} · ${d.abrechnung.wohnung.bezeichnung}`, href: `/abrechnungen/${d.abrechnung.id}` },
    ];
  }
  // Anhang einer E-Mail ohne Ort: Weg über das Postfach.
  if (d.email && pfad.length === 0) pfad = [{ text: "Postfach", href: "/postfach" }, { text: "E-Mail", href: `/postfach/${d.email.id}` }];

  let orte: OrtsOption[] = [];
  if (schreiben) {
    orte = ortOptionen(await listeOrte(akteur, { auchKandidaten: auchKandidaten(suche) }));
  }

  const ki = KI_STATUS[d.kiStatus];
  const inline = imBrowserAnzeigbar(d.mimeTyp);
  const datei = `/api/dokumente/${d.id}/datei`;
  // TIFF zeigen Browser nicht an: Vorschau der ersten Seite über sharp, sonst nur Herunterladen.
  const tiff = istTiff(d.mimeTyp);
  const vorschau = tiff && (await ladeSharp()) ? `/api/dokumente/${d.id}/vorschau` : null;
  const kiPlan = planeKiSenden(d, endpunktFaehigkeit(kiEinrichtung.wirksam));
  // Paket „kauf2“: Exposé und Mietspiegel an einem Wohnobjekt bzw. einer Einheit – eigene Knöpfe statt Abrechnungs-KI.
  const kauf2Ort = d.wohnobjekt?.id ?? d.wohnung?.wohnobjekt.id ?? null;

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[...pfad, { text: "Dokument" }]} />}
        titel={d.titel}
        beschreibung={`${KATEGORIE_BEZEICHNUNG[d.kategorie]}${d.datum ? ` vom ${formatiereDatum(d.datum)}` : ""}`}
        aktionen={
          <>
            {mitDatei && (inline || vorschau) && (
              <DateiVerweis art="schlicht" href={vorschau ?? datei} className={buttonKlassen("sekundaer", "klein")}>
                <ExternalLink aria-hidden />
                {vorschau ? "Vorschau ansehen" : "Ansehen"}
              </DateiVerweis>
            )}
            {mitDatei && (
              <a href={`${datei}?download=1`} className={buttonKlassen("sekundaer", "klein")}>
                <Download aria-hidden />
                Herunterladen
              </a>
            )}
            {schreiben && <DokumentSendenKnopf dokumentId={d.id} bereit={mailBereit} />}
            {schreiben && (
              <FormularDialog
                adresse={formularName("dokument", d.id)}
                knopf="Bearbeiten"
                icon="stift"
                titel="Dokument bearbeiten"
                beschreibung={d.geschuetzt ? undefined : "Über „Gehört zu“ lässt sich das Dokument umhängen."}
                aktion={aendereDokumentAktion}
                felder={dokumentBearbeitenFelder(orte, ort?.art === "abrechnung", d.geschuetzt)}
                werte={dokumentWerte(d, ort ? ortSchluessel(ort) : "")}
                versteckt={{ id: d.id, baseVersion: String(d.version) }}
              />
            )}
            {darfDokumentLoeschen(rechte, d.geschuetzt) && (
              <LoeschenDialog
                aktion={loescheDokumentAktion}
                id={d.id}
                was="Dokument"
                text={`Das Dokument und – wenn kein anderes Dokument denselben Inhalt hat – die Datei werden gelöscht.${verweisText ? ` ${verweisText}` : ""}`}
              />
            )}
          </>
        }
      />
      {schreiben && <KandidatenUmschalter pfad={`/dokumente/${id}`} suche={suche} className="-mt-2 mb-4 max-sm:mb-1" />}
      {/* Paket „schnell“: nach „PDF für die Bank“ das PDF gleich anbieten */}
      {suche.erzeugt === "1" && (
        <Meldung ton="hinweis" className="mb-6">
          <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span>Das PDF ist erzeugt und hier am Objekt abgelegt.</span>
            {/* `erzeugt=1` setzt nur „PDF für die Bank“: immer ein PDF */}
            <DateiVerweis art="schlicht" href={datei} className={buttonKlassen("primaer", "klein")}>
              <ExternalLink aria-hidden />
              PDF öffnen
            </DateiVerweis>
          </span>
        </Meldung>
      )}
      {d.geschuetzt && (
        <Meldung ton="hinweis" className="mb-6">
          {`Geschütztes Dokument: nie für Mieter sichtbar, keine Texterkennung, keine KI, nicht in der Suche und nicht über Schnittstellen lesbar.${schreiben ? " Jeder Abruf steht im Protokoll." : " Den Inhalt sehen nur Personen, die dieses Mietverhältnis bearbeiten dürfen."}`}
        </Meldung>
      )}
      <div className="flex flex-col gap-6">
        {tiff && (
          <Karte>
            <KarteKopf titel="Vorschau" />
            <KarteInhalt className="space-y-3 text-sm">
              <p className="text-gedaempft">
                TIFF-Datei (z. B. vom Scanner). Browser zeigen TIFF nicht an –{" "}
                {vorschau
                  ? "hier die erste Seite als Bild; die Originaldatei mit allen Seiten gibt es über „Herunterladen“."
                  : "auf diesem Server lässt sich keine Vorschau erzeugen. Bitte die Datei herunterladen."}
                {d.ocrSeitenGesamt && d.ocrSeitenGesamt > 1 ? ` Die Datei hat ${d.ocrSeitenGesamt} Seiten.` : ""}
              </p>
              {vorschau && (
                <DateiVerweis art="schlicht" href={vorschau} className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element -- geschützte Datei-Route, kein next/image */}
                  <img
                    src={vorschau}
                    alt={`Erste Seite von ${d.titel}`}
                    loading="lazy"
                    className="max-h-96 w-full rounded-md border border-rand bg-white object-contain"
                  />
                </DateiVerweis>
              )}
            </KarteInhalt>
          </Karte>
        )}
        <div className="spalten-karte">
        <Karte className="self-start">
          <KarteKopf titel="Angaben" />
          <KarteInhalt>
            <Datenliste
              eintraege={[
                { titel: "Datei", wert: d.dateiname, breit: true },
                { titel: "Größe", wert: groesseText(d.groesse) },
                { titel: "Hochgeladen", wert: formatiereDatum(d.erstelltAm) },
                ...(d.abrechnung
                  ? [{ titel: "Rolle in der Abrechnung", wert: d.abrechnungsRolle ? ROLLE_BEZEICHNUNG[d.abrechnungsRolle] : "keine" }]
                  : []),
                ...(d.zuVorgang ? [{ titel: "Vorgang", wert: <Verweis href={d.zuVorgang.href}>{vorgangText(d.zuVorgang)}</Verweis>, breit: true }] : []),
                { titel: "Freigabe", wert: d.fuerMieter ? `sichtbar ${freigabeBezeichnung(ort?.art ?? null)}` : "nicht für Mieter" },
                ...(d.loeschenAb ? [{ titel: "Zu löschen ab", wert: formatiereDatum(d.loeschenAb) }] : []),
                ...(versand.length > 0 ? [{ titel: "Versand", wert: <VermerkListe vermerke={versand} />, breit: true }] : []),
                ...(d.mitUnterschriftsbild ? [{ titel: "Unterschrift", wert: "mit Unterschriftsbild erzeugt, nicht eigenhändig unterschrieben", breit: true }] : []),
                { titel: "Notiz", wert: d.notiz, aufklappbar: true },
                ...(d.email
                  ? [
                      {
                        titel: "Anhang der E-Mail",
                        wert: (
                          <Verweis href={`/postfach/${d.email.id}`}>{d.email.betreff || "(ohne Betreff)"}</Verweis>
                        ),
                        breit: true,
                      },
                    ]
                  : []),
              ]}
            />
          </KarteInhalt>
        </Karte>
        {d.geschuetzt ? null : kauf2Ort && (d.kategorie === "KAUFEXPOSE" || d.kategorie === "MIETSPIEGEL") ? (
          <Karte className="self-start">
            <KarteKopf titel={d.kategorie === "KAUFEXPOSE" ? "Exposé auslesen" : "Vergleichsmiete vorschlagen"} />
            <KarteInhalt className="space-y-3 text-sm">
              <p className="text-gedaempft">
                {d.kategorie === "KAUFEXPOSE"
                  ? "Die KI liest Anschrift, Fläche, Kaufpreis, Hausgeld, Miete, Energieangaben und Anbieter aus. Sie prüfen jede Angabe und übernehmen, was stimmt."
                  : "Die KI liest die passende Spanne aus dem Mietspiegel ab (mit Ort, Baujahr, Fläche, Zimmern und Lage der Einheit, ohne Angaben zu Personen). Sie prüfen und übernehmen."}
              </p>
              {rechte.ki && (
                <AktionsKnopf
                  aktion={d.kategorie === "KAUFEXPOSE" ? starteExposeAuslesenAktion : starteVergleichsmieteAktion}
                  versteckt={{ id: d.id, wohnobjektId: kauf2Ort, ...(d.wohnung ? { wohnungId: d.wohnung.id } : {}) }}
                  text={d.kategorie === "KAUFEXPOSE" ? "Exposé auslesen" : `Vergleichsmiete vorschlagen${d.wohnung ? ` (${d.wohnung.bezeichnung})` : ""}`}
                  laeuftText="Wird gesendet …"
                  icon="ki"
                  gesperrt={!kiEinrichtung.verfuegbar ? "Keine KI eingerichtet (Einstellungen › Automatik › KI)." : kiPlan.ok ? null : kiPlan.meldung}
                />
              )}
              <p className="text-xs text-gedaempft">{kiSendenSatz(kiPlan, kiEinrichtung.auswerter)}</p>
              <Verweis href={`/wohnobjekte/${kauf2Ort}/vorschlaege`}>Zu den Vorschlägen</Verweis>
            </KarteInhalt>
          </Karte>
        ) : (
        <Karte className="self-start">
          <KarteKopf
            titel="KI-Auswertung"
            aktionen={ki && d.kiStatus !== "KEINE" ? <Abzeichen ton={ki.ton}>{ki.text}</Abzeichen> : undefined}
          />
          <KarteInhalt className="space-y-3 text-sm">
            {d.kiZusammenfassung ? (
              <p className="leading-relaxed whitespace-pre-line">{d.kiZusammenfassung}</p>
            ) : (
              <p className="text-gedaempft">
                {d.kiStatus === "LAEUFT"
                  ? "Die Auswertung läuft im Hintergrund. Seite später neu laden."
                  : "Die KI liest Beträge, Zeitraum und Posten aus und schlägt sie für die Abrechnung vor."}
              </p>
            )}
            {d.kiStatus === "FEHLER" && d.kiFehler && (
              <p role="alert" className="text-xs font-medium text-fehler">
                {d.kiFehler}
              </p>
            )}
            {d.kiStatus === "LAEUFT" && d.kiFehler && <p className="text-xs text-gedaempft">{d.kiFehler}</p>}
            {d.kiStatus === "FERTIG" && d.kiAuswerter && (
              <p className="text-xs text-gedaempft">Ausgewertet von {d.kiAuswerter}.</p>
            )}
            {d.kiStatus === "FERTIG" && d.kiGrundlage === "TEXTERKENNUNG" && (
              <p className="text-xs font-medium text-warnung">{HINWEIS_GRUNDLAGE_TEXTERKENNUNG}</p>
            )}
            {schreiben && (
              <KiSendenKnopf
                aktion={sendeAnKiAktion}
                id={d.id}
                verfuegbar={kiEinrichtung.verfuegbar}
                laeuft={d.kiStatus === "LAEUFT"}
                erneut={d.kiStatus === "FERTIG" || d.kiStatus === "FEHLER"}
                gesperrt={kiPlan.ok ? null : kiPlan.meldung}
              />
            )}
            <p className="text-xs text-gedaempft">{kiSendenSatz(kiPlan, kiEinrichtung.auswerter)}</p>
          </KarteInhalt>
        </Karte>
        )}
        </div>
        {!d.geschuetzt && <Karte>
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-base font-semibold tracking-tight">
              <span className="flex flex-wrap items-center gap-2">
                Ausgelesener Text <TextQuelleAbzeichen d={d} />
              </span>
              <span className="text-sm font-normal text-gedaempft group-open:hidden">anzeigen</span>
              <span className="hidden text-sm font-normal text-gedaempft group-open:inline">ausblenden</span>
            </summary>
            <div className="border-t border-rand px-5 py-4">
              <TexterkennungTeil d={d} schreiben={schreiben} verfuegbar={ocr.verfuegbar} />
              {d.text ? (
                <pre className="max-h-[32rem] overflow-auto max-w-[90ch] font-sans text-sm leading-relaxed break-words whitespace-pre-wrap">
                  {d.text}
                </pre>
              ) : (
                <p className="text-sm text-gedaempft">
                  {d.ocrStatus !== "KEINE"
                    ? "Kein Text vorhanden."
                    : d.mimeTyp.startsWith("image/")
                      ? "Aus diesem Bild wurde kein Text gewonnen."
                      : "Noch kein Text ausgelesen (der Hintergrund-Worker erledigt das kurz nach dem Hochladen)."}
                </p>
              )}
            </div>
          </details>
        </Karte>}
      </div>
    </>
  );
}
