import type { Metadata } from "next";
import Link from "next/link";
import { InstallHinweis } from "@/components/pwa/install-hinweis";
import { MeineAbrechnungen, MeineDokumente, MeineKontakte } from "@/components/mieter/mieter-listen";
import { zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Reiter } from "@/components/ui/reiter";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { formatiereDatum, heute } from "@/lib/datum";
import { UEBERGABE_ART_BEZEICHNUNG } from "@/lib/uebergabe";
import { formatiereEuro } from "@/lib/geld";
import { einheitText } from "@/lib/nutzung";
import { istAktuell } from "@/lib/zeitraum";
import { mieterFuerSeite } from "@/server/access/akteur";
import { oder404 } from "@/server/aktion";
import {
  holeMeinMietverhaeltnis,
  listeMeineAbrechnungen,
  listeMeineDokumente,
  listeMeineKontakte,
} from "@/server/dienste/mieterportal";
import { listeMeineUebergaben } from "@/server/dienste/mieterportal-uebergaben";

export const metadata: Metadata = { title: "Mietverhältnis" };

const REITER = [
  // Ein Reiter je Zeile (AGENTS.md, Projektregeln).
  "uebersicht",
  "dokumente",
  "abrechnungen",
  "kontakte",
  "uebergaben",
];

export default async function MeinMietverhaeltnisSeite({ params, searchParams }: PageProps<"/mein/[mv]">) {
  const { mv: id } = await params;
  const { reiter } = await searchParams;
  const akteur = await mieterFuerSeite();
  const mv = await oder404(holeMeinMietverhaeltnis(akteur, id));
  const [dokumente, abrechnungen, kontakte, uebergaben] = await Promise.all([
    listeMeineDokumente(akteur, mv.id),
    listeMeineAbrechnungen(akteur, mv.id),
    listeMeineKontakte(akteur, mv.id),
    listeMeineUebergaben(akteur, mv.id),
  ]);
  const o = mv.wohnung.wohnobjekt;
  const start = typeof reiter === "string" && REITER.includes(reiter) ? reiter : "uebersicht";
  const flaeche = mv.wohnung.wohnflaecheQm ? `${Number(mv.wohnung.wohnflaecheQm).toLocaleString("de-DE")} m²` : null;
  const zimmer = mv.wohnung.zimmer ? `${Number(mv.wohnung.zimmer).toLocaleString("de-DE")} Zimmer` : null;

  return (
    <>
      <Seitenkopf
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {o.name} · {mv.wohnung.bezeichnung}
            {istAktuell(mv, heute()) ? <Abzeichen ton="akzent">aktuell</Abzeichen> : <Abzeichen>beendet</Abzeichen>}
          </span>
        }
        beschreibung={`${o.strasse}, ${o.plz} ${o.ort}`}
      />
      <InstallHinweis hilfe="/mein/hilfe" className="-mt-2 mb-6" />
      <Reiter
        start={start}
        reiter={[
          {
            id: "uebersicht",
            titel: "Übersicht",
            inhalt: (
              <div className="grid gap-6 lg:grid-cols-2">
                <Karte className="self-start">
                  <KarteKopf titel="Mietvertrag" />
                  <KarteInhalt>
                    <Datenliste
                      eintraege={[
                        { titel: "Zeitraum", wert: zeitraumText(mv.beginn, mv.ende), breit: true },
                        { titel: "Kaltmiete", wert: formatiereEuro(mv.kaltmieteCent) },
                        { titel: "Nebenkosten-Vorauszahlung", wert: formatiereEuro(mv.nebenkostenVorauszahlungCent) },
                        { titel: "Kaution", wert: formatiereEuro(mv.kautionCent) },
                        { titel: "Mieter", wert: mv.mieter.map((m) => m.name).join(", "), breit: true },
                      ]}
                    />
                  </KarteInhalt>
                </Karte>
                <Karte className="self-start">
                  <KarteKopf titel={einheitText(mv.wohnung.art)} />
                  <KarteInhalt>
                    <Datenliste
                      eintraege={[
                        { titel: einheitText(mv.wohnung.art), wert: mv.wohnung.bezeichnung },
                        { titel: "Lage", wert: mv.wohnung.lage },
                        { titel: "Größe", wert: [flaeche, zimmer].filter(Boolean).join(" · ") },
                        { titel: "Anschrift", wert: `${o.name}\n${o.strasse}\n${o.plz} ${o.ort}`, breit: true },
                      ]}
                    />
                  </KarteInhalt>
                </Karte>
              </div>
            ),
          },
          { id: "dokumente", titel: `Dokumente (${dokumente.length})`, inhalt: <MeineDokumente dokumente={dokumente} /> },
          {
            id: "abrechnungen",
            titel: `Abrechnungen (${abrechnungen.length})`,
            inhalt: <MeineAbrechnungen mietverhaeltnisId={mv.id} abrechnungen={abrechnungen} />,
          },
          { id: "kontakte", titel: `Ansprechpartner (${kontakte.length})`, inhalt: <MeineKontakte kontakte={kontakte} /> },
          {
            id: "uebergaben",
            titel: `Übergaben (${uebergaben.length})`,
            inhalt:
              uebergaben.length === 0 ? (
                <p className="py-6 text-sm text-gedaempft">Es gibt noch kein abgeschlossenes Übergabeprotokoll.</p>
              ) : (
                <ul className="max-w-2xl divide-y divide-rand rounded-xl border border-rand bg-flaeche">
                  {uebergaben.map((u) => (
                    <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm">
                      <span>
                        <span className="font-medium">Übergabeprotokoll {UEBERGABE_ART_BEZEICHNUNG[u.art]}</span>
                        <span className="text-gedaempft"> · {formatiereDatum(u.datum)}</span>
                      </span>
                      <Link href={`/mein/${mv.id}/uebergaben/${u.id}`} className="font-medium text-akzent underline-offset-4 hover:underline">
                        Ansehen
                      </Link>
                    </li>
                  ))}
                </ul>
              ),
          },
        ]}
      />
    </>
  );
}
