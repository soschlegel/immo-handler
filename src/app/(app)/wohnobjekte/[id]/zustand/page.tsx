// Reiter „Zustand“ am Wohnobjekt (Paket „kauf3“): Zustand und Sanierung – Summen als Spanne (sofort/mittelfristig,
// Sonder-/Gemeinschaftseigentum), Pflichten beim Eigentümerwechsel (Hinweis), je Bauteil eine Karte, KI-Vorschlag aus
// Exposé oder Foto und offene Vorschläge. Einträge am Objekt: für eine Hülle 404.

import type { Metadata } from "next";
import { starteSanierungsVorschlagAktion } from "@/app/(app)/kaufkandidaten/sanierung-aktionen";
import { AktionsKnopf } from "@/components/kaufrechner/aktions-knopf";
import { ObjektBearbeiten } from "@/components/kaufrechner/objekt-bearbeiten";
import { ObjektReiter } from "@/components/kaufrechner/objekt-reiter";
import { VorschlagListe } from "@/components/kaufrechner/vorschlag-liste";
import { SchaetzungSumme } from "@/components/sanierung/schaetzung-summe";
import { ZustandKarte, type ZustandKarteDaten } from "@/components/sanierung/zustand-karte";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { StatusAbzeichen } from "@/components/ui/status-filter";
import { ZeilenLink } from "@/components/ui/verweis";
import { planeKiSenden } from "@/lib/ki-grundlage";
import { formatiereCent } from "@/lib/kaufrechner/format";
import { istKandidat } from "@/lib/objekt-status";
import { bauteil as bauteilDef, BEZUGSGROESSE_TEXT, mengeVorbelegt, MENGE_EINHEIT } from "@/lib/sanierung/bauteile";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { listeAuslesevorschlaege } from "@/server/dienste/auslesevorschlaege";
import { listeDokumenteGefiltert } from "@/server/dienste/dokumente";
import { holeSanierung } from "@/server/dienste/sanierung";
import { holeWohnobjekt } from "@/server/dienste/wohnobjekte";
import { kiAnzeige } from "@/server/ki/aufruf";
import { endpunktFaehigkeit } from "@/server/ki/endpunkt";

export const metadata: Metadata = { title: "Zustand und Sanierung" };

const spanneText = (von: number, bis: number) => (von === bis ? formatiereCent(von) : `${formatiereCent(von)} – ${formatiereCent(bis)}`);

export default async function ZustandSeite({ params }: PageProps<"/wohnobjekte/[id]/zustand">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const [objekt, s, rechte] = await oder404(
    Promise.all([holeWohnobjekt(akteur, id), holeSanierung(akteur, id), rechteAmOrt(akteur, { wohnobjektId: id })]),
  );
  const kandidat = istKandidat(objekt.status);
  const ort = { art: "wohnobjekt" as const, id };
  const [exposes, fotos, vorschlaege, ki] = await Promise.all([
    listeDokumenteGefiltert(akteur, { ort, mitUntergeordneten: true, kategorie: "KAUFEXPOSE" }),
    listeDokumenteGefiltert(akteur, { ort, mitUntergeordneten: true, kategorie: "FOTO" }),
    listeAuslesevorschlaege(akteur, { wohnobjektId: id, art: "SANIERUNG" }),
    kiAnzeige(),
  ]);
  const faehigkeit = endpunktFaehigkeit(ki.wirksam);
  const gesperrt = (d: { mimeTyp: string; kategorie: string; textQuelle: "AUSZUG" | "TEXTERKENNUNG" | null; ocrStatus: Parameters<typeof planeKiSenden>[0]["ocrStatus"]; mitUnterschriftsbild: boolean }) => {
    if (!ki.verfuegbar) return "Keine KI eingerichtet (Einstellungen › Automatik › KI).";
    const plan = planeKiSenden({ ...d, text: d.textQuelle ? "vorhanden" : null }, faehigkeit);
    return plan.ok ? null : plan.meldung;
  };
  const nach = new Map(s.zustaende.map((z) => [z.bauteil, z]));
  const karten: ZustandKarteDaten[] = s.schaetzung.positionen.map((p) => {
    const b = bauteilDef(p.bauteil)!;
    const z = nach.get(p.bauteil);
    return {
      bauteil: p.bauteil,
      bezeichnung: p.bezeichnung,
      bezugsgroesse: BEZUGSGROESSE_TEXT[b.bezugsgroesse],
      mengeEinheit: MENGE_EINHEIT[b.bezugsgroesse],
      lebensdauer: `${b.lebensdauerVon}–${b.lebensdauerBis} Jahre`,
      richtwert: `${spanneText(p.richtwert.vonCent, p.richtwert.bisCent)}${p.richtwert.angepasst ? " (angepasst)" : ""}`,
      hinweis: b.hinweis,
      zustand: p.zustand,
      vorschlag: p.vorschlag,
      erneuertJahr: z?.erneuertJahr ?? null,
      mengeHundertstel: z?.mengeHundertstel ?? null,
      mengeVorbelegt: mengeVorbelegt(b, s.wohnflaecheHundertstel),
      eigenerBetragCent: z?.eigenerBetragCent ?? null,
      gemeinschaft: z?.gemeinschaft ?? null,
      gemeinschaftWirksam: p.gemeinschaft,
      gemeinschaftVorgabe: b.gemeinschaft,
      notiz: z?.notiz ?? null,
      version: z?.version ?? 0,
      spanne: p.spanne,
      weg: s.wohnobjekt.weg,
    };
  });
  const dokumente = [...exposes.eintraege, ...fotos.eintraege];

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[kandidat ? { text: "Kaufkandidaten", href: "/kaufkandidaten" } : { text: "Wohnobjekte", href: "/wohnobjekte" }, { text: objekt.name, href: `/wohnobjekte/${id}` }, { text: "Zustand" }]} />}
        titel={
          <span className="inline-flex flex-wrap items-center gap-2">
            {objekt.name} <StatusAbzeichen status={objekt.status} />
          </span>
        }
        beschreibung={`${objekt.strasse}, ${objekt.plz} ${objekt.ort}`}
        aktionen={rechte.schreiben && <ObjektBearbeiten wohnobjektId={id} seite="zustand" />}
      />
      <ObjektReiter akteur={akteur} wohnobjektId={id} aktiv="zustand" status={objekt.status} />
      <div className="flex flex-col gap-6">
        <Meldung ton="hinweis">
          Schätzung aus groben Richtwerten (Stand {s.stand.richtwerte}) – kein Angebot. Beträge brutto, je nach Region und Ausstattung deutlich anders. Eigene Beträge aus Angeboten ersetzen die Schätzung.
        </Meldung>
        <SchaetzungSumme sofort={s.schaetzung.sofort} mittelfristig={s.schaetzung.mittelfristig} weg={s.wohnobjekt.weg} unbekannt={s.schaetzung.unbekannt} rechnerHref={`/wohnobjekte/${id}/rechner`} />

        {(s.pflichten.length > 0 || s.pflichtenHinweis) && (
          <Karte className="tabellenbreite">
            <KarteKopf titel="Pflichten beim Eigentümerwechsel" />
            <KarteInhalt className="space-y-3 text-sm">
              {s.pflichten.length > 0 ? (
                <ul className="flex flex-col gap-3">
                  {s.pflichten.map((p) => (
                    <li key={p.kennung}>
                      <p className="font-medium">
                        {p.titel} <span className="font-normal text-gedaempft">({p.paragraph}) – möglicherweise, bitte prüfen</span>
                      </p>
                      <p className="text-gedaempft">{p.text}</p>
                      <p className="text-xs text-gedaempft">
                        Frist: {p.frist}. Grund: {p.grund}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : null}
              {s.pflichtenHinweis && <p className="text-xs text-gedaempft">{s.pflichtenHinweis}</p>}
              <p className="text-xs text-gedaempft">Stand {s.stand.pflichten}; Hinweis, keine Rechtsberatung.</p>
            </KarteInhalt>
          </Karte>
        )}

        <section aria-label="Bauteile">
          <h2 className="mb-3 text-base font-semibold tracking-tight">Bauteile</h2>
          <ul className="raster-karte items-stretch">
            {karten.map((k) => (
              <ZustandKarte key={`${k.bauteil}-${k.version}`} d={k} wohnobjektId={id} schreiben={rechte.schreiben} />
            ))}
          </ul>
        </section>

        <Karte className="tabellenbreite">
          <KarteKopf titel="Vorschlag der KI oder eines Assistenten" />
          <KarteInhalt className="space-y-4 text-sm">
            {dokumente.length === 0 ? (
              <p className="text-gedaempft">Aus einem Verkaufs-Exposé oder einem Foto (Reiter „Exposé“, Besichtigung) kann die KI den Zustand vorschlagen.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-rand">
                {dokumente.map((d) => (
                  <li key={d.id} data-linkzeile className="flex flex-col gap-2 py-2 sm:flex-row sm:items-start sm:justify-between">
                    <ZeilenLink href={`/dokumente/${d.id}`}>
                      {d.titel} <span className="text-xs font-normal text-gedaempft">({d.kategorie === "FOTO" ? "Foto" : "Exposé"})</span>
                    </ZeilenLink>
                    {rechte.ki && <AktionsKnopf aktion={starteSanierungsVorschlagAktion} versteckt={{ id: d.id, wohnobjektId: id }} text="Zustand vorschlagen" laeuftText="Wird gesendet …" icon="ki" gesperrt={gesperrt(d)} />}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-gedaempft">
              {ki.auswerter ? `Gesendet werden das Dokument und Baujahr, Art und erfasste Zustände an ${ki.auswerter} – keine Namen oder Anschriften. ` : ""}
              Die KI nennt keine Kosten; ein Mensch übernimmt je Bauteil.
            </p>
            <VorschlagListe vorschlaege={vorschlaege.eintraege} wohnobjektId={id} schreiben={rechte.schreiben && akteur.art === "sitzung"} />
          </KarteInhalt>
        </Karte>
      </div>
    </>
  );
}
