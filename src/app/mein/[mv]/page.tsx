import type { Metadata } from "next";
import Link from "next/link";
import { InstallHinweis } from "@/components/pwa/install-hinweis";
import { MeineAbrechnungen, MeineDokumente, MeineKontakte } from "@/components/mieter/mieter-listen";
import { zeitraumText } from "@/components/stammdaten/zeitstrahl";
import { buttonKlassen } from "@/components/ui/button";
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
  holeMeineVermieter,
  listeMeineKontakte,
} from "@/server/dienste/mieterportal";
import { MeineSchaeden, NeuesZuMeldungen } from "@/components/schaeden/meine-schaeden";
import { darfSchadenMelden, listeMeineSchaeden } from "@/server/dienste/mieterportal-schaeden";
import { listeMeineUebergaben } from "@/server/dienste/mieterportal-uebergaben";
import { holeMeinMietkonto } from "@/server/dienste/mieterportal-mietkonto";
import { MeinMietkonto } from "@/components/mietkonto/mein-mietkonto";

export const metadata: Metadata = { title: "Mietverhältnis" };

const REITER = [
  // Ein Reiter je Zeile (AGENTS.md, Projektregeln).
  "uebersicht",
  "schaeden",
  "mietkonto",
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
  const [dokumente, abrechnungen, kontakte, uebergaben, vermieter, schaeden, darfMelden] = await Promise.all([
    listeMeineDokumente(akteur, mv.id),
    listeMeineAbrechnungen(akteur, mv.id),
    listeMeineKontakte(akteur, mv.id),
    listeMeineUebergaben(akteur, mv.id),
    holeMeineVermieter(akteur, mv.id),
    listeMeineSchaeden(akteur, mv.id),
    darfSchadenMelden(akteur, mv.id),
  ]);
  // Paket „mietkonto“: nur mit Freigabe der Verwaltung
  const mietkonto = mv.mietkontoFuerMieter ? await holeMeinMietkonto(akteur, mv.id) : null;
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
        aktionen={
          darfMelden && (
            <Link href={`/mein/${mv.id}/schaeden/neu`} className={buttonKlassen("sekundaer")}>
              Schaden melden
            </Link>
          )
        }
      />
      <NeuesZuMeldungen mietverhaeltnisId={mv.id} schaeden={schaeden} />
      <InstallHinweis hilfe="/mein/hilfe" className="-mt-2 mb-6" />
      <Reiter
        start={start}
        reiter={[
          {
            id: "uebersicht",
            titel: "Übersicht",
            inhalt: (
              <div className="spalten-karte">
                <Karte>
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
                {vermieter.length > 0 && (
                  <Karte data-testid="meine-vermieter">
                    <KarteKopf titel={vermieter.length > 1 ? "Ihre Vermieter" : "Ihr Vermieter"} />
                    <KarteInhalt>
                      <ul className="flex flex-col gap-4">
                        {vermieter.map((v, i) => (
                          <li key={i} className="text-sm">
                            <span className="block font-medium">{v.name}</span>
                            <span className="block whitespace-pre-line text-gedaempft">{v.anschrift}</span>
                            {v.email && (
                              <a href={`mailto:${v.email}`} className="block text-akzent underline-offset-4 hover:underline">
                                {v.email}
                              </a>
                            )}
                            {v.telefon && <span className="block">{v.telefon}</span>}
                          </li>
                        ))}
                      </ul>
                    </KarteInhalt>
                  </Karte>
                )}
                <Karte>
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
          { id: "schaeden", titel: `Schäden (${schaeden.length})`, inhalt: <MeineSchaeden mietverhaeltnisId={mv.id} schaeden={schaeden} darfMelden={darfMelden} /> },
          ...(mietkonto ? [{ id: "mietkonto", titel: "Mietkonto", inhalt: <MeinMietkonto konto={mietkonto} /> }] : []),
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
