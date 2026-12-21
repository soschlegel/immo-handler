import { auchKandidaten, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { Download, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { abrechnungTitel, mvText } from "@/components/abrechnungen/felder";
import { KiSendenKnopf } from "@/components/dokumente/ki-senden-knopf";
import { TextQuelleAbzeichen, TexterkennungTeil } from "@/components/dokumente/texterkennung-teil";
import { dokumentBearbeitenFelder, dokumentWerte, groesseText, KATEGORIE_BEZEICHNUNG, KI_STATUS } from "@/components/dokumente/felder";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { ROLLE_BEZEICHNUNG } from "@/lib/abrechnungs-rolle";
import { istTiff, imBrowserAnzeigbar } from "@/lib/dateitypen";
import { formatiereDatum } from "@/lib/datum";
import { HINWEIS_GRUNDLAGE_TEXTERKENNUNG, kiSendenSatz, planeKiSenden } from "@/lib/ki-grundlage";
import { ortSchluessel, ortVon } from "@/lib/dokument-ort";
import { freigabeBezeichnung } from "@/lib/mieter-freigabe";
import { rechteAmOrt } from "@/server/access/sicht";
import { akteurFuerSeite } from "@/server/access/akteur";

import { oder404 } from "@/server/aktion";
import { holeDokument, listeOrte } from "@/server/dienste/dokumente";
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
  const rechte = await rechteAmOrt(akteur, d);
  const schreiben = rechte.schreiben;
  const ort = ortVon(d);
  const kiEinrichtung = await kiAnzeige();
  const ocr = await texterkennungVerfuegbar();

  let pfad: Pfad = [];
  if (d.wohnobjekt) pfad = [{ text: d.wohnobjekt.name, href: `/wohnobjekte/${d.wohnobjekt.id}` }];
  else if (d.wohnung) {
    pfad = [
      { text: d.wohnung.wohnobjekt.name, href: `/wohnobjekte/${d.wohnung.wohnobjekt.id}` },
      { text: d.wohnung.bezeichnung, href: `/wohnungen/${d.wohnung.id}?reiter=dokumente` },
    ];
  } else if (d.mietverhaeltnis) {
    pfad = [
      { text: d.mietverhaeltnis.wohnung.bezeichnung, href: `/wohnungen/${d.mietverhaeltnis.wohnung.id}?reiter=mietverhaeltnisse` },
      { text: d.mietverhaeltnis.mieter.map((m) => m.name).join(", ") || "Mietverhältnis", href: `/mietverhaeltnisse/${d.mietverhaeltnis.id}` },
    ];
  } else if (d.abrechnung) {
    pfad = [
      { text: "Abrechnungen", href: "/abrechnungen" },
      { text: `${abrechnungTitel(d.abrechnung)} · ${d.abrechnung.wohnung.bezeichnung}`, href: `/abrechnungen/${d.abrechnung.id}` },
    ];
  }
  // Anhang einer E-Mail ohne Ort: Weg über das Postfach.
  if (d.email && pfad.length === 0) pfad = [{ text: "Postfach", href: "/postfach" }, { text: "E-Mail", href: `/postfach/${d.email.id}` }];

  let ortOptionen: { wert: string; text: string }[] = [];
  if (schreiben) {
    const o = await listeOrte(akteur, { auchKandidaten: auchKandidaten(suche) });
    ortOptionen = [
      ...o.objekte.map((x) => ({ wert: `wohnobjekt:${x.id}`, text: `Wohnobjekt · ${x.name}` })),
      ...o.wohnungen.map((x) => ({ wert: `wohnung:${x.id}`, text: `Wohnung · ${x.wohnobjekt.name} / ${x.bezeichnung}` })),
      ...o.mvs.map((x) => ({ wert: `mietverhaeltnis:${x.id}`, text: `Mietverhältnis · ${x.wohnung.bezeichnung} – ${mvText(x)}` })),
      ...o.abrechnungen.map((x) => ({ wert: `abrechnung:${x.id}`, text: `Abrechnung · ${abrechnungTitel(x)} – ${x.wohnung.bezeichnung}` })),
    ];
  }

  const ki = KI_STATUS[d.kiStatus];
  const inline = imBrowserAnzeigbar(d.mimeTyp);
  const datei = `/api/dokumente/${d.id}/datei`;
  // TIFF zeigen Browser nicht an: Vorschau der ersten Seite über sharp, sonst nur Herunterladen.
  const tiff = istTiff(d.mimeTyp);
  const vorschau = tiff && (await ladeSharp()) ? `/api/dokumente/${d.id}/vorschau` : null;
  const kiPlan = planeKiSenden(d, endpunktFaehigkeit(kiEinrichtung.wirksam));

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[...pfad, { text: "Dokument" }]} />}
        titel={d.titel}
        beschreibung={`${KATEGORIE_BEZEICHNUNG[d.kategorie]}${d.datum ? ` vom ${formatiereDatum(d.datum)}` : ""}`}
        aktionen={
          <>
            {(inline || vorschau) && (
              <a href={vorschau ?? datei} target="_blank" rel="noopener" className={buttonKlassen("sekundaer", "klein")}>
                <ExternalLink aria-hidden />
                {vorschau ? "Vorschau ansehen" : "Ansehen"}
              </a>
            )}
            <a href={`${datei}?download=1`} className={buttonKlassen("sekundaer", "klein")}>
              <Download aria-hidden />
              Herunterladen
            </a>
            {schreiben && (
              <FormularDialog
                knopf="Bearbeiten"
                icon="stift"
                titel="Dokument bearbeiten"
                beschreibung="Über „Gehört zu“ lässt sich das Dokument umhängen."
                aktion={aendereDokumentAktion}
                felder={dokumentBearbeitenFelder(ortOptionen, ort?.art === "abrechnung")}
                werte={dokumentWerte(d, ort ? ortSchluessel(ort) : "")}
                versteckt={{ id: d.id, baseVersion: String(d.version) }}
              />
            )}
            {rechte.verwalten && (
              <LoeschenDialog
                aktion={loescheDokumentAktion}
                id={d.id}
                was="Dokument"
                text="Das Dokument und – wenn kein anderes Dokument denselben Inhalt hat – die Datei werden gelöscht."
              />
            )}
          </>
        }
      />
      {schreiben && <KandidatenUmschalter pfad={`/dokumente/${id}`} suche={suche} className="-mt-2 mb-4" />}
      <div className="grid gap-6 lg:grid-cols-2">
        {tiff && (
          <Karte className="lg:col-span-2">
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
                <a href={vorschau} target="_blank" rel="noopener" className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element -- geschützte Datei-Route, kein next/image */}
                  <img
                    src={vorschau}
                    alt={`Erste Seite von ${d.titel}`}
                    loading="lazy"
                    className="max-h-96 w-full rounded-md border border-rand bg-white object-contain"
                  />
                </a>
              )}
            </KarteInhalt>
          </Karte>
        )}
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
                { titel: "Freigabe", wert: d.fuerMieter ? `sichtbar ${freigabeBezeichnung(ort?.art ?? null)}` : "nicht für Mieter" },
                { titel: "Notiz", wert: d.notiz, aufklappbar: true },
                ...(d.email
                  ? [
                      {
                        titel: "Anhang der E-Mail",
                        wert: (
                          <Link href={`/postfach/${d.email.id}`} className="text-akzent underline-offset-4 hover:underline">
                            {d.email.betreff || "(ohne Betreff)"}
                          </Link>
                        ),
                        breit: true,
                      },
                    ]
                  : []),
              ]}
            />
          </KarteInhalt>
        </Karte>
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
        <Karte className="lg:col-span-2">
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
                <pre className="max-h-[32rem] overflow-auto font-sans text-sm leading-relaxed break-words whitespace-pre-wrap">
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
        </Karte>
      </div>
    </>
  );
}
