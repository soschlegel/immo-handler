// Reiter „Unterlagen“ eines Kaufkandidaten (Paket „kauf3“): Unterlagenliste mit Status und Dokument, Prüfung der
// WEG-Unterlagen durch die KI und die übernommenen „Hinweise aus den Unterlagen“.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { legeDokumentAnAktion } from "@/app/(app)/dokumente/aktionen";
import { starteWegPruefungAktion } from "@/app/(app)/kaufkandidaten/sanierung-aktionen";
import { UploadDialog } from "@/components/dokumente/upload-dialog";
import { AktionsKnopf } from "@/components/kaufrechner/aktions-knopf";
import { ObjektBearbeiten } from "@/components/kaufrechner/objekt-bearbeiten";
import { ObjektReiter } from "@/components/kaufrechner/objekt-reiter";
import { VorschlagListe } from "@/components/kaufrechner/vorschlag-liste";
import { HinweisListe } from "@/components/sanierung/hinweis-liste";
import { UnterlageZeile } from "@/components/sanierung/unterlage-zeile";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { StatusAbzeichen } from "@/components/ui/status-filter";
import { ZeilenLink } from "@/components/ui/verweis";
import { planeKiSenden } from "@/lib/ki-grundlage";
import { istKandidat } from "@/lib/objekt-status";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { listeAuslesevorschlaege } from "@/server/dienste/auslesevorschlaege";
import { listeDokumenteGefiltert } from "@/server/dienste/dokumente";
import { WEG_KATEGORIEN } from "@/server/dienste/sanierung-vorschlaege";
import { listeSzenarien } from "@/server/dienste/szenarien";
import { kaufInhaltAmObjekt } from "@/server/dienste/kauf-reiter";
import { holeUnterlagen } from "@/server/dienste/unterlagen";
import { listeUnterlagenHinweise } from "@/server/dienste/unterlagen-hinweise";
import { holeWohnobjekt } from "@/server/dienste/wohnobjekte";
import { kiAnzeige } from "@/server/ki/aufruf";
import { endpunktFaehigkeit } from "@/server/ki/endpunkt";

export const metadata: Metadata = { title: "Unterlagen" };

export default async function UnterlagenSeite({ params }: PageProps<"/wohnobjekte/[id]/unterlagen">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const objekt = await oder404(holeWohnobjekt(akteur, id));
  // Im Bestand nur, wenn es Unterlagen aus der Zeit als Kandidat gibt (Paket „schnell“, wie der Reiter).
  if (!istKandidat(objekt.status) && objekt.status !== "VERWORFEN" && !(await kaufInhaltAmObjekt(akteur, id)).unterlagen) notFound();
  const [liste, rechte] = await oder404(Promise.all([holeUnterlagen(akteur, id), rechteAmOrt(akteur, { wohnobjektId: id })]));
  const ort = { art: "wohnobjekt" as const, id };
  const [alle, hinweise, vorschlaege, szenarien, ki] = await Promise.all([
    listeDokumenteGefiltert(akteur, { ort, mitUntergeordneten: true }),
    listeUnterlagenHinweise(akteur, { wohnobjektId: id }),
    listeAuslesevorschlaege(akteur, { wohnobjektId: id, art: "WEG_PRUEFUNG" }),
    listeSzenarien(akteur, { wohnobjektId: id }),
    kiAnzeige(),
  ]);
  const optionen = alle.eintraege.filter((d) => d.kategorie !== "FOTO").map((d) => d.eintrag);
  const wegDoks = alle.eintraege.filter((d) => (WEG_KATEGORIEN as readonly string[]).includes(d.kategorie));
  const faehigkeit = endpunktFaehigkeit(ki.wirksam);
  const gesperrt = (d: (typeof wegDoks)[number]) => {
    if (!ki.verfuegbar) return "Keine KI eingerichtet (Einstellungen › Automatik › KI).";
    const plan = planeKiSenden({ ...d, text: d.textQuelle ? "vorhanden" : null }, faehigkeit);
    return plan.ok ? null : plan.meldung;
  };
  const f = liste.fortschritt;

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Kaufkandidaten", href: "/kaufkandidaten" }, { text: objekt.name, href: `/wohnobjekte/${id}` }, { text: "Unterlagen" }]} />}
        titel={
          <span className="inline-flex flex-wrap items-center gap-2">
            {objekt.name} <StatusAbzeichen status={objekt.status} />
          </span>
        }
        beschreibung={`${objekt.strasse}, ${objekt.plz} ${objekt.ort}`}
        aktionen={rechte.schreiben && <ObjektBearbeiten wohnobjektId={id} seite="unterlagen" />}
      />
      <ObjektReiter akteur={akteur} wohnobjektId={id} aktiv="unterlagen" status={objekt.status} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Karte className="self-start">
          <KarteKopf
            titel={`Unterlagenliste · ${f.erledigt} von ${f.gesamt} erledigt`}
            aktionen={rechte.schreiben && <UploadDialog aktion={legeDokumentAnAktion} felder={[{ name: "titel", beschriftung: "Titel (optional)", breit: true, titelVorschlag: { ort: { art: "wohnobjekt", name: objekt.name }, kategorie: "SONSTIGES" } }]} ort={`wohnobjekt:${id}`} kategorie="SONSTIGES" knopf="Dokument hochladen" titel="Unterlage hochladen" />}
          />
          <KarteInhalt>
            <p className="mb-2 text-xs text-gedaempft">{liste.wohnobjekt.weg ? "Eigentumswohnung (mit WEG)" : "Haus (ohne WEG)"}{liste.vermietet ? ", vermietet" : ""} – die Liste richtet sich danach.</p>
            <ul className="flex flex-col divide-y divide-rand">
              {liste.punkte.map((p) => (
                <UnterlageZeile key={`${p.schluessel}-${p.version}`} wohnobjektId={id} punkt={p} dokumente={optionen} mehr={alle.gesamt > alle.eintraege.length} schreiben={rechte.schreiben} />
              ))}
            </ul>
          </KarteInhalt>
        </Karte>
        <div className="flex flex-col gap-6">
          <Karte>
            <KarteKopf titel="Hinweise aus den Unterlagen" />
            <KarteInhalt>
              <HinweisListe hinweise={hinweise.eintraege} szenarien={szenarien.eintraege.map((s) => ({ id: s.id, name: s.name, version: s.version }))} schreiben={rechte.schreiben && akteur.art === "sitzung"} />
            </KarteInhalt>
          </Karte>
          <Karte>
            <KarteKopf titel="WEG-Unterlagen auf Warnzeichen prüfen" />
            <KarteInhalt className="space-y-3 text-sm">
              {wegDoks.length === 0 ? (
                <p className="text-gedaempft">Protokolle der Eigentümerversammlung (Kategorie Protokoll), Wirtschaftsplan oder Hausgeldabrechnung (Abrechnung, Sonstiges) hochladen – dann prüft die KI sie auf Sonderumlagen, Maßnahmen, Rücklage, Streit und Rückstände.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-rand">
                  {wegDoks.map((d) => (
                    <li key={d.id} data-linkzeile className="flex flex-col gap-2 py-2 sm:flex-row sm:items-start sm:justify-between">
                      <ZeilenLink href={`/dokumente/${d.id}`}>{d.titel}</ZeilenLink>
                      {rechte.ki && <AktionsKnopf aktion={starteWegPruefungAktion} versteckt={{ id: d.id, wohnobjektId: id }} text="Auf Warnzeichen prüfen" laeuftText="Wird gesendet …" icon="ki" gesperrt={gesperrt(d)} />}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-gedaempft">{ki.auswerter ? `Gesendet wird nur das Dokument an ${ki.auswerter}. ` : ""}Jeder Fund kommt mit Zitat; übernommen wird nur, was Sie ankreuzen.</p>
              <VorschlagListe vorschlaege={vorschlaege.eintraege} wohnobjektId={id} schreiben={rechte.schreiben && akteur.art === "sitzung"} />
            </KarteInhalt>
          </Karte>
        </div>
      </div>
    </>
  );
}
