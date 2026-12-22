// Besichtigung eines Kaufkandidaten (Paket „kauf3“): Entwurf → Aufnahme fürs Handy (nur ab EDITOR über die
// Web-Sitzung); abgeschlossen → Ansicht mit Zuständen, Notizen, Fotos und Antworten.

/* eslint-disable @next/next/no-img-element -- Vorschaubilder über die Datei-Route mit Rechteprüfung, ohne Bildoptimierung. */
import type { Metadata } from "next";
import Link from "next/link";
import { loescheBesichtigungAktion } from "@/app/(app)/kaufkandidaten/besichtigung-aktionen";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { BesichtigungAufnahme } from "@/components/sanierung/besichtigung-aufnahme";
import { ZUSTAND_TON } from "@/components/sanierung/zustand-ton";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Klapptext } from "@/components/ui/klapptext";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { formatiereDatum } from "@/lib/datum";
import { ZUSTAND_TEXT, type Zustand } from "@/lib/sanierung/schaetzung";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeBesichtigung } from "@/server/dienste/besichtigungen";
import { holeSanierung } from "@/server/dienste/sanierung";
import { holeWohnobjekt } from "@/server/dienste/wohnobjekte";

export const metadata: Metadata = { title: "Besichtigung" };

export default async function BesichtigungsSeite({ params }: PageProps<"/besichtigungen/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const b = await oder404(holeBesichtigung(akteur, id));
  const [objekt, rechte] = await oder404(
    Promise.all([holeWohnobjekt(akteur, b.wohnobjektId), rechteAmOrt(akteur, { wohnobjektId: b.wohnobjektId })]),
  );
  const aufnehmen = b.status === "ENTWURF" && rechte.schreiben && akteur.art === "sitzung";
  const datum = formatiereDatum(new Date(`${b.datum}T12:00:00`));
  const bisher = aufnehmen ? Object.fromEntries((await holeSanierung(akteur, b.wohnobjektId)).zustaende.map((z) => [z.bauteil, z.zustand as Zustand])) : {};

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: objekt.name, href: `/wohnobjekte/${objekt.id}` }, { text: "Besichtigung", href: `/wohnobjekte/${objekt.id}/besichtigung` }, { text: datum }]} />}
        titel={`Besichtigung am ${datum}`}
        beschreibung={`${objekt.name} · ${objekt.strasse}, ${objekt.plz} ${objekt.ort}`}
        aktionen={b.status === "ENTWURF" && rechte.unterangabeLoeschen ? <LoeschenDialog aktion={loescheBesichtigungAktion} id={b.id} was="Entwurf" art="verwerfen" text="Der Entwurf wird verworfen; Fotos bleiben als Dokumente am Objekt." /> : null}
      />
      {aufnehmen ? (
        <BesichtigungAufnahme
          d={{
            id: b.id,
            version: b.version,
            datum: b.datum,
            teilnehmer: b.teilnehmer ?? "",
            eindruck: b.eindruck ?? "",
            positionen: b.positionen.map((p) => ({ bauteil: p.bauteil, bezeichnung: p.bezeichnung, zustand: p.zustand, notiz: p.notiz ?? "", fotos: p.fotos.map((f) => ({ id: f.id, titel: f.titel })) })),
            fragen: b.fragen.map((f) => ({ schluessel: f.schluessel, frage: f.frage, antwort: f.antwort ?? "" })),
            bisher,
          }}
        />
      ) : (
        <div className="flex flex-col gap-6">
          <Karte>
            <KarteKopf titel={b.status === "ENTWURF" ? "Entwurf" : `Abgeschlossen${b.abgeschlossenAm ? ` am ${formatiereDatum(new Date(b.abgeschlossenAm))}` : ""}`} />
            <KarteInhalt className="space-y-2 text-sm">
              {b.teilnehmer && <p>Teilnehmer: {b.teilnehmer}</p>}
              {b.eindruck && <Klapptext text={b.eindruck} zeilenumbrueche />}
              {b.uebertragen.length > 0 && <p className="text-xs text-gedaempft">{b.uebertragen.length} Zustände nach „Zustand und Sanierung“ übertragen.</p>}
            </KarteInhalt>
          </Karte>
          <Karte>
            <KarteKopf titel="Bauteile" />
            <KarteInhalt>
              <ul className="flex flex-col divide-y divide-rand">
                {b.positionen
                  .filter((p) => p.zustand !== "UNBEKANNT" || p.notiz || p.fotos.length)
                  .map((p) => (
                    <li key={p.bauteil} className="flex flex-col gap-2 py-3 text-sm">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {p.bezeichnung} <Abzeichen ton={ZUSTAND_TON[p.zustand]}>{ZUSTAND_TEXT[p.zustand]}</Abzeichen>
                      </p>
                      {p.notiz && <Klapptext text={p.notiz} />}
                      {p.fotos.length > 0 && (
                        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                          {p.fotos.map((f) => (
                            <li key={f.id}>
                              <Link href={`/dokumente/${f.id}`}>
                                <img src={`/api/dokumente/${f.id}/datei?klein=1`} alt={f.titel} loading="lazy" className="aspect-square w-full rounded-lg border border-rand object-cover" />
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
              </ul>
            </KarteInhalt>
          </Karte>
          <Karte>
            <KarteKopf titel="Fragen" />
            <KarteInhalt>
              <dl className="flex flex-col divide-y divide-rand text-sm">
                {b.fragen.map((f, i) => (
                  <div key={i} className="py-2">
                    <dt className="font-medium">{f.frage}</dt>
                    <dd className="text-gedaempft">{f.antwort ? <Klapptext text={f.antwort} /> : "–"}</dd>
                  </div>
                ))}
              </dl>
            </KarteInhalt>
          </Karte>
        </div>
      )}
    </>
  );
}
