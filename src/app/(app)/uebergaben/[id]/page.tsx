import { FileText, Printer } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Aufnahme } from "@/components/uebergabe/aufnahme";
import { ProtokollAnsicht } from "@/components/uebergabe/protokoll-ansicht";
import type { AufnahmeDaten } from "@/components/uebergabe/typen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte, KarteInhalt } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { UEBERGABE_ART_BEZEICHNUNG } from "@/lib/uebergabe";
import { letzterFruehererStand, ZAEHLER_ART_BEZEICHNUNG } from "@/lib/zaehler";
import { rechteAmOrt } from "@/server/access/sicht";
import { akteurFuerSeite } from "@/server/access/akteur";

import { oder404 } from "@/server/aktion";
import { listeDokumente } from "@/server/dienste/dokumente";
import { protokollAnsicht } from "@/server/dienste/uebergabe-ansicht";
import { darfProtokollAufnehmen, holeUebergabeprotokoll, type ProtokollRoh } from "@/server/dienste/uebergabeprotokolle";
import { erzeugeUebergabePdfAktion, loescheUebergabeAktion } from "../aktionen";

export const metadata: Metadata = { title: "Übergabeprotokoll" };

/** Daten für die Aufnahme: Zähler der Wohnung (ohne vor der Übergabe ausgebaute), letzter Stand vor dem Datum als Hinweis. */
function aufnahmeDaten(p: ProtokollRoh, vermieterName: string, dokumente: AufnahmeDaten["dokumente"]): AufnahmeDaten {
  const erfasst = new Set(p.zaehlerangaben.map((a) => a.zaehlerId));
  return {
    id: p.id,
    version: p.version,
    art: p.art,
    titel: `Übergabe ${UEBERGABE_ART_BEZEICHNUNG[p.art]}`,
    wohnungId: p.mietverhaeltnis.wohnungId,
    mietverhaeltnisId: p.mietverhaeltnisId,
    datum: datumZuEingabe(p.datum),
    anwesende: p.anwesende ?? "",
    bemerkungen: p.bemerkungen ?? "",
    raeume: p.raeume,
    schluessel: p.schluessel,
    zaehlerangaben: p.zaehlerangaben,
    keineZaehler: p.keineZaehler,
    zaehler: p.zaehler
      .filter((z) => erfasst.has(z.id) || !z.ausgebautAm || z.ausgebautAm.getTime() >= p.datum.getTime())
      .map((z) => {
        const letzter = letzterFruehererStand(z.staende, p.datum);
        return {
          id: z.id,
          art: z.art,
          artText: ZAEHLER_ART_BEZEICHNUNG[z.art],
          nummer: z.nummer,
          einheit: z.einheit,
          lage: z.lage,
          letzter: letzter ? { stand: letzter.stand, datum: formatiereDatum(letzter.datum) } : null,
        };
      }),
    fotos: p.fotos.map((f) => ({ id: f.id, raumIndex: f.raumIndex, beschriftung: f.beschriftung })),
    unterschriften: {
      vermieter: { name: p.unterschriftVermieterName ?? "", vorhanden: !!p.unterschriftVermieterSha },
      mieter: { name: p.unterschriftMieterName ?? "", vorhanden: !!p.unterschriftMieterSha },
    },
    namenVorschlag: { vermieter: vermieterName, mieter: p.mietverhaeltnis.mieter.map((m) => m.name).join(", ") },
    dokumente,
  };
}

/** Kennzeichnung eines Entwurfs, den ein Programm bzw. KI-Assistent über einen API-Key eingetragen hat (aus dem AuditLog). */
function PerKeyHinweis({ perKey }: { perKey: NonNullable<Awaited<ReturnType<typeof holeUebergabeprotokoll>>["perKey"]> }) {
  const zuletzt = perKey.zuletzt.toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "medium", timeStyle: "short" });
  return (
    <Meldung ton="hinweis" className="mx-auto mb-5 max-w-2xl">
      Von einem Assistenten oder Programm eingetragen (API-Key {perKey.keyPraefix ?? "–"}, zuletzt am {zuletzt}) – bitte alle Angaben
      vor dem Abschließen mit dem Original vergleichen. Liegen die Unterschriften nur auf Papier vor, im letzten Schritt
      „Unterschriften liegen auf Papier vor“ wählen.
    </Meldung>
  );
}

export default async function UebergabeSeite({ params }: PageProps<"/uebergaben/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const p = await oder404(holeUebergabeprotokoll(akteur, id));
  const ansicht = protokollAnsicht(p);
  const w = p.mietverhaeltnis.wohnung;
  const vorzeile = (
    <Brotkrumen
      pfad={[
        { text: w.wohnobjekt.name, href: `/wohnobjekte/${w.wohnobjekt.id}` },
        { text: w.bezeichnung, href: `/wohnungen/${w.id}?reiter=zaehler` },
        { text: "Mietverhältnis", href: `/mietverhaeltnisse/${p.mietverhaeltnisId}` },
        { text: "Übergabe" },
      ]}
    />
  );
  const dateiBasis = `/api/uebergaben/${p.id}`;
  // Eingeschränkte Sicht (Paket „zugang“): aufnehmen nur mit Änderungsrecht am Ort, löschen nur an eigenen Orten.
  const rechte = await rechteAmOrt(akteur, { mietverhaeltnisId: p.mietverhaeltnisId });
  const aufnehmen = darfProtokollAufnehmen(akteur) && rechte.schreiben;

  if (p.status === "ENTWURF" && aufnehmen) {
    const dokumente = await listeDokumente(akteur, { art: "mietverhaeltnis", id: p.mietverhaeltnisId });
    return (
      <>
        <Seitenkopf vorzeile={vorzeile} titel={`Übergabe ${UEBERGABE_ART_BEZEICHNUNG[p.art]}`} beschreibung={`${w.wohnobjekt.name} · ${w.bezeichnung} · ${ansicht.mieter.join(", ")}`} />
        {p.perKey && <PerKeyHinweis perKey={p.perKey} />}
        <Aufnahme
          daten={aufnahmeDaten(p, akteur.nutzer.name ?? "", dokumente.map((d) => ({ id: d.id, titel: d.titel })))}
          zusammenfassung={<ProtokollAnsicht ansicht={ansicht} dateiBasis={dateiBasis} />}
        />
      </>
    );
  }

  return (
    <>
      <Seitenkopf
        vorzeile={vorzeile}
        titel={`Übergabe ${UEBERGABE_ART_BEZEICHNUNG[p.art]}`}
        beschreibung={`${w.wohnobjekt.name} · ${w.bezeichnung} · ${ansicht.datum}`}
        aktionen={
          <>
            {p.status === "ABGESCHLOSSEN" && p.dokumentId && (
              <a href={`/api/dokumente/${p.dokumentId}/datei`} target="_blank" rel="noopener" className={buttonKlassen("sekundaer", "klein")}>
                <FileText aria-hidden /> PDF öffnen
              </a>
            )}
            {p.status === "ABGESCHLOSSEN" && !p.dokumentId && aufnehmen && (
              <FormularDialog
                knopf="PDF erzeugen"
                titel="PDF erzeugen?"
                aktion={erzeugeUebergabePdfAktion}
                felder={[]}
                versteckt={{ id: p.id }}
                absenden="PDF erzeugen"
                vorspann={
                  <p className="text-gedaempft">
                    Das Protokoll wird als PDF gesetzt und als Dokument „Protokoll“ am Mietverhältnis abgelegt (für den Mieter freigegeben).
                  </p>
                }
              />
            )}
            {p.status === "ABGESCHLOSSEN" && (
              <Link href={`/uebergaben/${p.id}/drucken`} className={buttonKlassen("sekundaer", "klein")}>
                <Printer aria-hidden /> Druckansicht
              </Link>
            )}
            {rechte.verwalten && (
              <FormularDialog
                knopf="Löschen"
                knopfVariante="geist"
                icon="loeschen"
                titel="Übergabeprotokoll löschen?"
                aktion={loescheUebergabeAktion}
                felder={[]}
                versteckt={{ id: p.id }}
                absenden="Endgültig löschen"
                absendenVariante="gefahr"
                vorspann={
                  <p className="text-gedaempft">
                    Das Protokoll wird mit seinen Zählerständen aus der Übergabe, den Fotos, den Unterschriften und dem PDF-Dokument gelöscht. Das
                    lässt sich nicht rückgängig machen.
                  </p>
                }
              />
            )}
          </>
        }
      />
      {p.status === "ENTWURF" && p.perKey && <PerKeyHinweis perKey={p.perKey} />}
      <Karte className="max-w-3xl">
        <KarteInhalt className="py-5">
          <ProtokollAnsicht ansicht={ansicht} dateiBasis={dateiBasis} dokumentBasis="/api/dokumente" />
        </KarteInhalt>
      </Karte>
    </>
  );
}
