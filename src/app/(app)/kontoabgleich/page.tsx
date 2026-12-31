// Seite „Kontoabgleich“ (Paket „konto“): Kontoauszug hochladen, Prüfliste, Protokoll der Importe, gemerkte
// Zuordnungen und Regeln. Kein Bankzugang: Die Umsätze kommen als CSV-Datei der Bank.

import { ArrowLeftRight, LifeBuoy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { EinlesenFormular } from "@/components/kontoabgleich/einlesen-formular";
import { aufteilungFelder, aufteilungHinterlegenFelder, hinterlegenFelder, REGEL_FELDER } from "@/components/kontoabgleich/felder";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { AUFTEIL_REGEL_TEXT } from "@/lib/kontoabgleich/aufteilung";
import { ImportZusammenfassung } from "@/components/kontoabgleich/import-zusammenfassung";
import { NeuBerechnenKnopf } from "@/components/kontoabgleich/neu-berechnen-knopf";
import { Pruefliste } from "@/components/kontoabgleich/pruefliste";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { LinkReiter } from "@/components/ui/link-reiter";
import { reiterAusSuche } from "@/components/ui/reiter-stil";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { formatiereDatum, formatiereZeitpunkt } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { akteurFuerSeite } from "@/server/access/akteur";
import { NichtGefundenFehler } from "@/server/access/fehler";
import { darfSchreiben } from "@/server/access/regeln";
import { holeKontoimport, listeKontoimporte } from "@/server/dienste/kontoabgleich";
import { listeKontoVorschlaege } from "@/server/dienste/kontoabgleich-pruefliste";
import { listeKontoRegeln, listeKontoZuordnungen } from "@/server/dienste/kontoabgleich-zuordnungen";
import { aendereAufteilungAktion, einlesenAktion, hinterlegeAufteilungAktion, hinterlegeZuordnungAktion, legeRegelAnAktion, loescheRegelAktion, loescheZuordnungAktion, verknuepfeEindeutigeAktion } from "./aktionen";
import { kontoAuswahl } from "./auswahl";

export const metadata: Metadata = { title: "Kontoabgleich" };

const REITER = ["pruefliste", "importe", "zuordnungen"] as const;

const ZUORDNUNG_ART: Record<string, string> = {
  MIETVERHAELTNIS: "Mieter bzw. Zahler",
  DARLEHEN: "Darlehen",
  HAUSGELD: "Hausgeld (Vertragsnummer)",
  GRUNDSTEUER: "Grundsteuer (Kassenzeichen)",
  AUFGETEILT: "Aufteilung",
};

/** Ein Import, den es nicht (mehr) gibt oder der jemand anderem gehört: Prüfliste ohne Zusammenfassung. */
function ohneTreffer(fehler: unknown): null {
  if (fehler instanceof NichtGefundenFehler) return null;
  throw fehler;
}

export default async function KontoabgleichSeite({ searchParams }: PageProps<"/kontoabgleich">) {
  const akteur = await akteurFuerSeite();
  const s = await searchParams;
  const reiter = reiterAusSuche(s.reiter, REITER);
  const schreiben = darfSchreiben(akteur);
  const importId = typeof s.import === "string" ? s.import.slice(0, 50) : undefined;

  const kopf = (
    <Seitenkopf
      titel="Kontoabgleich"
      erklaerung="Kontoauszug als CSV-Datei der Bank einlesen: Die App bucht sichere Treffer sofort und legt den Rest zur Prüfung vor. Kein Zugriff auf das Bankkonto."
      aktionen={
        <Link href="/hilfe#kontoabgleich" className={buttonKlassen("geist", "klein")}>
          <LifeBuoy aria-hidden />
          Hilfe
        </Link>
      }
    />
  );

  let inhalt: React.ReactNode;
  if (reiter === "pruefliste") {
    const [umsaetze, auswahl, eingelesen] = await Promise.all([
      listeKontoVorschlaege(akteur, { importId }),
      schreiben ? kontoAuswahl(akteur) : Promise.resolve(null),
      importId ? holeKontoimport(akteur, importId).catch(ohneTreffer) : null,
    ]);
    const eindeutig = umsaetze.filter((u) => u.vorschlag.eindeutig).length;
    inhalt = (
      <div className={schreiben ? "grid items-start gap-6 min-[100rem]:grid-cols-[24rem_minmax(0,1fr)]" : undefined}>
        {schreiben && (
          // Nach dem Einlesen steht am Handy die Prüfliste zuerst.
          <Karte className={cn("min-w-0", importId && "max-[100rem]:order-last")}>
            <KarteKopf titel="Kontoauszug hochladen" beschreibung="Gleiche oder überlappende Dateien erneut einlesen ist unbedenklich: Bekannte Umsätze werden übersprungen." />
            <KarteInhalt>
              <EinlesenFormular aktion={einlesenAktion} />
            </KarteInhalt>
          </Karte>
        )}
        <div className="min-w-0">
          {eingelesen && (
            <Karte className="mb-4 p-4">
              <ImportZusammenfassung i={eingelesen} />
              <p className="mt-2 text-sm">
                <Verweis href={`/kontoabgleich/import/${eingelesen.id}`}>Gebuchte und verknüpfte Umsätze dieses Imports</Verweis>
              </p>
            </Karte>
          )}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">
            Zur Prüfung ({umsaetze.length}){importId && <span className="ml-2 text-sm font-normal text-gedaempft">aus einem Import · <Verweis imText href="/kontoabgleich">alle zeigen</Verweis></span>}
          </h2>
          {schreiben && umsaetze.length > 0 && (
            <div className="flex flex-wrap items-center gap-2" data-nicht-drucken>
              {eindeutig > 0 && (
                <FormularDialog
                  knopf={eindeutig === 1 ? "1 eindeutige Miete verknüpfen" : `${eindeutig} eindeutige Mieten verknüpfen`}
                  titel="Eindeutige Mieten verknüpfen"
                  beschreibung="Zu diesen Zahlungen gibt es genau eine passende, schon erfasste Miete desselben Mietverhältnisses und Monats. Sie werden damit verknüpft; gebucht wird nichts. Jede Verknüpfung lässt sich zurücknehmen."
                  aktion={verknuepfeEindeutigeAktion}
                  felder={[]}
                  versteckt={{ importId: importId ?? "" }}
                  absenden="Verknüpfen"
                  rueckmeldung={false}
                />
              )}
              <NeuBerechnenKnopf importId={importId} />
            </div>
          )}
          </div>
          <Pruefliste umsaetze={umsaetze} auswahl={auswahl ?? { mvs: [], darlehen: [], orte: [] }} schreiben={schreiben} herkunft={importId ? `/kontoabgleich?import=${encodeURIComponent(importId)}` : undefined} />
        </div>
      </div>
    );
  } else if (reiter === "importe") {
    const importe = await listeKontoimporte(akteur);
    inhalt =
      importe.length === 0 ? (
        <LeererZustand icon={ArrowLeftRight} kompakt titel="Noch kein Kontoauszug eingelesen." />
      ) : (
        <ul className="raster-breit">
          {importe.map((i) => (
            <li key={i.id}>
              <Karte data-linkzeile className="p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <ZeilenLink href={`/kontoabgleich/import/${i.id}`}>{i.dateiname}</ZeilenLink>
                  <span className="text-sm text-gedaempft">{formatiereZeitpunkt(i.erstelltAm)}</span>
                </div>
                <p className="mt-1 text-sm text-gedaempft">
                  {i.vonDatum && i.bisDatum ? `${formatiereDatum(i.vonDatum)} bis ${formatiereDatum(i.bisDatum)} · ` : ""}
                  {i.zeilen} Zeilen: {i.gebucht} gebucht, {i.verknuepft > 0 && `${i.verknuepft} automatisch verknüpft, `}{i.bekannt} schon bekannt, {i.pruefung} zur Prüfung, {i.uebergangen} übergangen
                  {i.fehlerhaft > 0 ? `, ${i.fehlerhaft} nicht lesbar` : ""}
                  {i.kontoMaske ? ` · Konto ${i.kontoMaske}` : ""}
                </p>
              </Karte>
            </li>
          ))}
        </ul>
      );
  } else {
    const [zuordnungen, regeln, auswahl] = await Promise.all([listeKontoZuordnungen(akteur), listeKontoRegeln(akteur), schreiben ? kontoAuswahl(akteur) : Promise.resolve(null)]);
    inhalt = (
      <div className="raster-liste">
        <Karte>
          <KarteKopf
            titel="Gemerkte Zuordnungen"
            beschreibung="Woran die App Umsätze erkennt. Entstehen beim Bestätigen mit „Zuordnung merken“ oder hier von Hand."
            aktionen={
              schreiben && auswahl ? (
                <>
                  <FormularDialog knopf="Hinterlegen" icon="plus" titel="Zuordnung hinterlegen" aktion={hinterlegeZuordnungAktion} felder={hinterlegenFelder(auswahl.ziele)} absenden="Anlegen" />
                  <FormularDialog
                    adresse={formularName("aufteilung")}
                    knopf="Für mehrere Einheiten"
                    icon="plus"
                    titel="Kassenzeichen für mehrere Einheiten"
                    beschreibung="Zum Beispiel ein Kassenzeichen der Gemeinde für zwei Wohnungen. Dafür wird kein Umsatz gebucht."
                    aktion={hinterlegeAufteilungAktion}
                    felder={aufteilungHinterlegenFelder(auswahl.orte)}
                    werte={{ kategorie: "GRUNDSTEUER", regel: "GRUNDSTEUER" }}
                    absenden="Anlegen"
                  />
                </>
              ) : undefined
            }
          />
          <KarteInhalt>
            {zuordnungen.length === 0 ? (
              <p className="text-sm text-gedaempft">Noch keine Zuordnungen.</p>
            ) : (
              <ul className="divide-y divide-rand">
                {zuordnungen.map((z) => (
                  <li key={z.id} className="flex items-start justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0">
                      <Abzeichen>{ZUORDNUNG_ART[z.art]}</Abzeichen>{" "}
                      {z.ibanMaske && <span className="whitespace-nowrap tabular-nums">IBAN {z.ibanMaske}</span>}
                      {z.schluessel && <span className="ml-2 whitespace-nowrap tabular-nums">Nr. {z.schluessel}</span>}
                      {z.betragCent !== null && <span className="ml-2 text-gedaempft">zuletzt {euroText(z.betragCent)}</span>}
                      {z.gueltigBis && <span className="ml-2 text-gedaempft">gültig bis {formatiereDatum(z.gueltigBis)}</span>}
                      {z.art === "AUFGETEILT" ? (
                        <div data-aufteilung={z.id}>
                          <p className="text-gedaempft">
                            {z.kategorie ? KATEGORIE_BEZEICHNUNG[z.kategorie] : ""} · {z.regel ? AUFTEIL_REGEL_TEXT[z.regel] : ""}
                          </p>
                          <ul className="mt-1 flex flex-col gap-0.5">
                            {z.teile.map((t) => (
                              <li key={t.id} className="flex flex-wrap gap-x-2">
                                <span aria-hidden>→</span>
                                {t.ort ? (
                                  <Verweis href={t.ort.href}>{t.ort.text}</Verweis>
                                ) : (
                                  "Ort nicht mehr vorhanden"
                                )}
                                {z.regel === "FEST" && t.promille !== null && <span className="text-gedaempft tabular-nums">{(t.promille / 10).toLocaleString("de-DE")} %</span>}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                      <div className="text-gedaempft">
                        →{" "}
                        {z.ziel ? (
                          <Verweis href={z.ziel.href}>{z.ziel.text}</Verweis>
                        ) : (
                          "Ziel nicht mehr vorhanden"
                        )}
                      </div>
                      )}
                    </div>
                    {schreiben && z.art === "AUFGETEILT" && (
                      <FormularDialog
                        adresse={formularName("aufteilung", z.id)} mindestens="mittel"
                        knopf="Bearbeiten"
                        knopfVariante="geist"
                        titel="Aufteilung bearbeiten"
                        beschreibung="Die Orte bleiben; für andere Orte die Aufteilung löschen und beim nächsten Umsatz neu aufteilen."
                        aktion={aendereAufteilungAktion}
                        felder={aufteilungFelder(z.teile.map((t) => t.ort?.text ?? "Ort"))}
                        werte={{
                          kategorie: z.kategorie ?? "GRUNDSTEUER",
                          regel: z.regel ?? "FEST",
                          schluessel: z.schluessel ?? "",
                          ...Object.fromEntries(z.teile.map((t, i) => [`promille.${i}`, String(t.promille ?? Math.round(1000 / z.teile.length))])),
                        }}
                        versteckt={{ id: z.id }}
                        absenden="Speichern"
                      />
                    )}
                    {schreiben && <LoeschenDialog aktion={loescheZuordnungAktion} id={z.id} was="Zuordnung" art="entfernen" nurIcon text="Gleichartige Umsätze kommen dann wieder als Vorschlag in die Prüfliste." />}
                  </li>
                ))}
              </ul>
            )}
          </KarteInhalt>
        </Karte>
        <Karte>
          <KarteKopf
            titel="Regeln „nicht buchen“"
            beschreibung="Umsätze, die darunter fallen, erscheinen nicht mehr in der Prüfliste. Gelten nur für die eigenen Importe."
            aktionen={schreiben ? <FormularDialog knopf="Regel anlegen" icon="plus" titel="Regel „nicht buchen“ anlegen" aktion={legeRegelAnAktion} felder={REGEL_FELDER} werte={{ art: "STICHWORT" }} absenden="Anlegen" /> : undefined}
          />
          <KarteInhalt>
            {regeln.length === 0 ? (
              <p className="text-sm text-gedaempft">Noch keine Regeln.</p>
            ) : (
              <ul className="divide-y divide-rand">
                {regeln.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span>{r.anzeige}</span>
                    {schreiben && <LoeschenDialog aktion={loescheRegelAktion} id={r.id} was="Regel" art="entfernen" nurIcon />}
                  </li>
                ))}
              </ul>
            )}
          </KarteInhalt>
        </Karte>
      </div>
    );
  }

  return (
    <>
      {kopf}
      <LinkReiter
        reiter={[
          { id: "pruefliste", titel: "Prüfliste" },
          { id: "importe", titel: "Importe" },
          { id: "zuordnungen", titel: "Zuordnungen und Regeln" },
        ]}
        aktiv={reiter}
      >
        {inhalt}
      </LinkReiter>
    </>
  );
}
