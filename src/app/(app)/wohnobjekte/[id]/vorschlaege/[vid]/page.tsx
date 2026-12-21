// Prüfen und Übernehmen eines Vorschlags (Paket „kauf2“): Exposé (Objekt, Einheit, Energieausweis, Kontakt,
// Hauptszenario) bzw. Vergleichsmiete (Objekt oder Einheit). Je Angabe ankreuzbar; nur ein Mensch übernimmt.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { uebernimmExposeAktion, uebernimmVergleichsmieteAktion } from "@/app/(app)/kaufkandidaten/expose-aktionen";
import { PruefFormular, type PruefZeile } from "@/components/kaufrechner/pruef-formular";
import { herkunftText } from "@/components/kaufrechner/vorschlag-liste";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { formatiereDatum } from "@/lib/datum";
import { ZIEL_TEXT } from "@/lib/kaufrechner/expose-uebernahme";
import { HINWEIS_GRUNDLAGE_TEXTERKENNUNG } from "@/lib/ki-grundlage";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeAuslesevorschlag } from "@/server/dienste/auslesevorschlaege";
import { holeExposePruefung } from "@/server/dienste/expose-uebernahme";
import { holeVergleichsmietePruefung } from "@/server/dienste/vergleichsmiete-uebernahme";
import { holeWohnobjekt } from "@/server/dienste/wohnobjekte";

export const metadata: Metadata = { title: "Vorschlag prüfen" };

const ERLEDIGT: Record<string, string> = {
  UEBERNOMMEN: "Dieser Vorschlag wurde schon übernommen.",
  VERWORFEN: "Dieser Vorschlag wurde verworfen.",
  LAEUFT: "Die KI liest noch – Seite später neu laden.",
  FEHLER: "Das Auslesen ist gescheitert.",
};

export default async function VorschlagSeite({ params }: PageProps<"/wohnobjekte/[id]/vorschlaege/[vid]">) {
  const { id, vid } = await params;
  const akteur = await akteurFuerSeite();
  const v = await oder404(holeAuslesevorschlag(akteur, vid));
  if (v.wohnobjektId !== id) notFound();
  const objekt = await oder404(holeWohnobjekt(akteur, id));
  const rechte = await rechteAmOrt(akteur, v.wohnungId ? { wohnungId: v.wohnungId } : { wohnobjektId: id });
  const offen = v.status === "OFFEN";
  const gesperrt = !offen ? (ERLEDIGT[v.status] ?? "Nicht offen.") : !rechte.schreiben || akteur.art !== "sitzung" ? "Übernehmen darf nur, wer das Objekt ändern darf." : null;

  let zeilen: PruefZeile[];
  let versteckt: Record<string, string>;
  let aktion;
  let hinweis: string | null = null;
  let ziel: string;
  if (v.art === "EXPOSE") {
    const p = await oder404(holeExposePruefung(akteur, vid));
    zeilen = p.zeilen.map((z) => ({ ...z, ziel: ZIEL_TEXT[z.ziel] }));
    versteckt = {
      id: vid,
      baseVersion: String(v.version),
      objektVersion: String(p.versionen.objekt),
      einheitVersion: p.versionen.einheit === null ? "" : String(p.versionen.einheit),
      szenarioVersion: p.versionen.szenario === null ? "" : String(p.versionen.szenario),
    };
    aktion = uebernimmExposeAktion;
    ziel = "Objekt, erste Einheit, Hauptszenario, Energieausweis und Kontakt";
  } else {
    const p = await oder404(holeVergleichsmietePruefung(akteur, vid));
    const zielText = p.ziel.art === "einheit" ? `Einheit ${p.ziel.name}` : "Objekt (Vorgabe für die Einheiten)";
    zeilen = p.zeilen.map((z) => ({ ...z, ziel: zielText }));
    versteckt = { id: vid, baseVersion: String(v.version), zielVersion: String(p.ziel.version) };
    aktion = uebernimmVergleichsmieteAktion;
    hinweis = p.hinweis;
    ziel = zielText;
  }

  return (
    <>
      <Seitenkopf
        vorzeile={
          <Brotkrumen pfad={[{ text: objekt.name, href: `/wohnobjekte/${id}` }, { text: "Vorschläge", href: `/wohnobjekte/${id}/vorschlaege` }, { text: v.art === "EXPOSE" ? "Exposé prüfen" : "Vergleichsmiete prüfen" }]} />
        }
        titel={v.art === "EXPOSE" ? "Exposé übernehmen" : "Vergleichsmiete übernehmen"}
        beschreibung={`${formatiereDatum(new Date(v.erstelltAm))} · ${herkunftText(v)}`}
      />
      <Karte className="max-w-5xl">
        <KarteKopf titel="Angaben prüfen" />
        <KarteInhalt className="space-y-4 text-sm">
          {v.quelle === "ASSISTENT" && <Meldung ton="hinweis">Von einem Assistenten oder Programm eingetragen – bitte jede Angabe am Exposé prüfen.</Meldung>}
          {v.grundlage === "TEXTERKENNUNG" && <Meldung ton="hinweis">{HINWEIS_GRUNDLAGE_TEXTERKENNUNG}</Meldung>}
          {hinweis && <p className="text-gedaempft">Hinweis der KI: {hinweis}</p>}
          <p className="text-gedaempft">
            Ziel: {ziel}.{" "}
            {v.dokument && (
              <>
                Quelle:{" "}
                <Link href={`/dokumente/${v.dokument.id}`} className="text-akzent underline-offset-4 hover:underline">
                  {v.dokument.titel}
                </Link>
                .
              </>
            )}
          </p>
          {zeilen.length === 0 ? (
            <p className="text-gedaempft">{offen ? "Der Vorschlag enthält keine Angaben, die sich übernehmen lassen." : ERLEDIGT[v.status]}</p>
          ) : (
            <PruefFormular aktion={aktion} zeilen={zeilen} versteckt={versteckt} gesperrt={gesperrt} />
          )}
        </KarteInhalt>
      </Karte>
    </>
  );
}
