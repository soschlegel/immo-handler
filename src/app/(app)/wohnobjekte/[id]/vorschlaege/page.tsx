// Reiter „Exposé“ bzw. „Vorschläge“ am Wohnobjekt (Paket „kauf2“): Verkaufs-Exposés eines Kandidaten mit „Exposé
// auslesen“, Anzeige abrufen, Mietspiegel mit „Vergleichsmiete vorschlagen“ und alle Vorschläge (offen, laufend,
// gescheitert, erledigt). Einträge am Objekt: für eine Hülle 404 (wie der Kaufrechner).

import type { Metadata } from "next";
import Link from "next/link";
import { legeDokumentAnAktion } from "@/app/(app)/dokumente/aktionen";
import { rufeAnzeigeAbAktion, starteExposeAuslesenAktion, starteVergleichsmieteAktion } from "@/app/(app)/kaufkandidaten/expose-aktionen";
import type { FeldDefinition } from "@/components/formular/typen";
import { UploadDialog } from "@/components/dokumente/upload-dialog";
import { AktionsKnopf } from "@/components/kaufrechner/aktions-knopf";
import { ObjektReiter } from "@/components/kaufrechner/objekt-reiter";
import { VorschlagListe } from "@/components/kaufrechner/vorschlag-liste";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { StatusAbzeichen } from "@/components/ui/status-filter";
import { formatiereDatum } from "@/lib/datum";
import { planeKiSenden } from "@/lib/ki-grundlage";
import { istKandidat } from "@/lib/objekt-status";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { listeAuslesevorschlaege } from "@/server/dienste/auslesevorschlaege";
import { listeDokumenteGefiltert } from "@/server/dienste/dokumente";
import { holeWohnobjekt } from "@/server/dienste/wohnobjekte";
import { kiAnzeige } from "@/server/ki/aufruf";
import { endpunktFaehigkeit } from "@/server/ki/endpunkt";

export const metadata: Metadata = { title: "Exposé und Vorschläge" };

const titelFeld = (kategorie: string, objekt: string): FeldDefinition[] => [
  { name: "titel", beschriftung: "Titel (optional)", breit: true, titelVorschlag: { ort: { art: "wohnobjekt", name: objekt }, kategorie } },
];

export default async function VorschlaegeSeite({ params }: PageProps<"/wohnobjekte/[id]/vorschlaege">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const [objekt, vorschlaege, rechte] = await oder404(
    Promise.all([
      holeWohnobjekt(akteur, id),
      listeAuslesevorschlaege(akteur, { wohnobjektId: id }),
      rechteAmOrt(akteur, { wohnobjektId: id }),
    ]),
  );
  const kandidat = istKandidat(objekt.status);
  const ort = { art: "wohnobjekt" as const, id };
  const [exposes, mietspiegel, ki] = await Promise.all([
    listeDokumenteGefiltert(akteur, { ort, mitUntergeordneten: true, kategorie: "KAUFEXPOSE" }),
    listeDokumenteGefiltert(akteur, { ort, mitUntergeordneten: true, kategorie: "MIETSPIEGEL" }),
    kiAnzeige(),
  ]);
  const faehigkeit = endpunktFaehigkeit(ki.wirksam);
  const gesperrt = (d: { mimeTyp: string; kategorie: string; textQuelle: "AUSZUG" | "TEXTERKENNUNG" | null; ocrStatus: Parameters<typeof planeKiSenden>[0]["ocrStatus"] }) => {
    if (!ki.verfuegbar) return "Keine KI eingerichtet (Einstellungen › Automatik › KI).";
    const plan = planeKiSenden({ ...d, text: d.textQuelle ? "vorhanden" : null }, faehigkeit);
    return plan.ok ? null : plan.meldung;
  };
  const kiSatz = ki.auswerter ? `Gesendet wird nur dieses Dokument an ${ki.auswerter}; das Ergebnis ist ein Vorschlag.` : "Das Ergebnis ist ein Vorschlag.";

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[kandidat ? { text: "Kaufkandidaten", href: "/kaufkandidaten" } : { text: "Wohnobjekte", href: "/wohnobjekte" }, { text: objekt.name, href: `/wohnobjekte/${id}` }, { text: kandidat ? "Exposé" : "Vorschläge" }]} />}
        titel={
          <span className="inline-flex flex-wrap items-center gap-2">
            {objekt.name} <StatusAbzeichen status={objekt.status} />
          </span>
        }
        beschreibung={`${objekt.strasse}, ${objekt.plz} ${objekt.ort}`}
      />
      <ObjektReiter akteur={akteur} wohnobjektId={id} aktiv="vorschlaege" kandidat={kandidat} />
      <div className="flex flex-col gap-6">
        <div className="spalten-karte">
        {kandidat && (
          <Karte className="self-start">
            <KarteKopf
              titel="Verkaufs-Exposé"
              aktionen={rechte.schreiben && <UploadDialog aktion={legeDokumentAnAktion} felder={titelFeld("KAUFEXPOSE", objekt.name)} ort={`wohnobjekt:${id}`} kategorie="KAUFEXPOSE" knopf="Exposé hochladen" titel="Exposé hochladen" />}
            />
            <KarteInhalt className="space-y-4 text-sm">
              {exposes.eintraege.length === 0 ? (
                <p className="text-gedaempft">Noch kein Exposé. Als PDF hochladen, vom Handy in den Eingang teilen oder von einem Assistenten über MCP hochladen lassen (Kategorie „Verkaufs-Exposé“).</p>
              ) : (
                <ul className="flex flex-col divide-y divide-rand">
                  {exposes.eintraege.map((d) => (
                    <li key={d.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                      <span className="min-w-0">
                        <Link href={`/dokumente/${d.id}`} className="font-medium underline-offset-4 hover:text-akzent hover:underline">
                          {d.titel}
                        </Link>
                        <span className="block text-xs text-gedaempft">
                          {formatiereDatum(d.erstelltAm)}
                          {d.notiz && ` · ${d.notiz}`}
                        </span>
                      </span>
                      {rechte.ki && <AktionsKnopf aktion={starteExposeAuslesenAktion} versteckt={{ id: d.id, wohnobjektId: id }} text="Exposé auslesen" laeuftText="Wird gesendet …" icon="ki" gesperrt={gesperrt(d)} />}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-gedaempft">{kiSatz} Die Angaben prüfen Sie danach Feld für Feld.</p>
            </KarteInhalt>
          </Karte>
        )}
        {kandidat && (
          <Karte className="self-start">
            <KarteKopf titel="Anzeige" />
            <KarteInhalt className="space-y-3 text-sm">
              {objekt.anzeigeUrl ? (
                <>
                  <p className="break-all">
                    <a href={objekt.anzeigeUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-akzent underline-offset-4 hover:underline">
                      {objekt.anzeigeUrl}
                    </a>
                  </p>
                  {rechte.schreiben && akteur.art === "sitzung" && (
                    <AktionsKnopf aktion={rufeAnzeigeAbAktion} versteckt={{ id }} text="Anzeige abrufen" laeuftText="Ruft ab …" icon="abruf" okText="Abgerufen – das Ergebnis steht oben als Exposé; jetzt „Exposé auslesen“." />
                  )}
                  <p className="text-xs text-gedaempft">
                    Die App ruft die Seite einmal ab, als „Immobilienverwaltung-Anzeigenabruf“ und nur, wenn die robots.txt der Seite es erlaubt. Große Portale lehnen solche Abrufe meist ab; dann die Anzeige im Browser als PDF speichern und hochladen oder vom Handy teilen.
                  </p>
                </>
              ) : (
                <p className="text-gedaempft">Kein Link zur Anzeige hinterlegt (Objekt bearbeiten).</p>
              )}
            </KarteInhalt>
          </Karte>
        )}
        <Karte className="self-start">
          <KarteKopf
            titel="Mietspiegel"
            aktionen={rechte.schreiben && <UploadDialog aktion={legeDokumentAnAktion} felder={titelFeld("MIETSPIEGEL", objekt.name)} ort={`wohnobjekt:${id}`} kategorie="MIETSPIEGEL" knopf="Mietspiegel hochladen" titel="Mietspiegel hochladen" />}
          />
          <KarteInhalt className="space-y-3 text-sm">
            {mietspiegel.eintraege.length === 0 ? (
              <p className="text-gedaempft">Noch kein Mietspiegel. Die Vergleichsmiete lässt sich auch von Hand am Objekt eintragen.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-rand">
                {mietspiegel.eintraege.map((d) => (
                  <li key={d.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                    <Link href={`/dokumente/${d.id}`} className="font-medium underline-offset-4 hover:text-akzent hover:underline">
                      {d.titel}
                    </Link>
                    {rechte.ki && <AktionsKnopf aktion={starteVergleichsmieteAktion} versteckt={{ id: d.id, wohnobjektId: id }} text="Vergleichsmiete vorschlagen" laeuftText="Wird gesendet …" icon="ki" gesperrt={gesperrt(d)} />}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-gedaempft">Die KI bekommt den Mietspiegel und Ort, Baujahr, Fläche, Zimmer und Lage der Einheit – keine Angaben zu Personen. Für eine einzelne Einheit am Dokument die Einheit wählen.</p>
          </KarteInhalt>
        </Karte>
        </div>
        <Karte className="tabellenbreite">
          <KarteKopf titel="Vorschläge" />
          <KarteInhalt>
            <VorschlagListe vorschlaege={vorschlaege.eintraege} wohnobjektId={id} schreiben={rechte.schreiben && akteur.art === "sitzung"} />
          </KarteInhalt>
        </Karte>
      </div>
    </>
  );
}
