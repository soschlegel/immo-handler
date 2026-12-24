// Seite „Kontoabgleich“ (Paket „konto“): Kontoauszug hochladen, Prüfliste, Protokoll der Importe, gemerkte
// Zuordnungen und Regeln. Kein Bankzugang: Die Umsätze kommen als CSV-Datei der Bank.

import { ArrowLeftRight, LifeBuoy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { EinlesenFormular } from "@/components/kontoabgleich/einlesen-formular";
import { aufteilungFelder, hinterlegenFelder, REGEL_FELDER } from "@/components/kontoabgleich/felder";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { AUFTEIL_REGEL_TEXT } from "@/lib/kontoabgleich/aufteilung";
import { Pruefliste } from "@/components/kontoabgleich/pruefliste";
import { Abzeichen } from "@/components/ui/abzeichen";
import { buttonKlassen } from "@/components/ui/button";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { LinkReiter } from "@/components/ui/link-reiter";
import { reiterAusSuche } from "@/components/ui/reiter-stil";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { formatiereDatum, formatiereZeitpunkt } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { listeKontoimporte } from "@/server/dienste/kontoabgleich";
import { listeKontoVorschlaege } from "@/server/dienste/kontoabgleich-pruefliste";
import { listeKontoRegeln, listeKontoZuordnungen } from "@/server/dienste/kontoabgleich-zuordnungen";
import { ladeAufteilGrundlagen } from "@/server/dienste/kontoabgleich-aufteilen";
import { aendereAufteilungAktion, einlesenAktion, hinterlegeZuordnungAktion, legeRegelAnAktion, loescheRegelAktion, loescheZuordnungAktion } from "./aktionen";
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

export default async function KontoabgleichSeite({ searchParams }: PageProps<"/kontoabgleich">) {
  const akteur = await akteurFuerSeite();
  const s = await searchParams;
  const reiter = reiterAusSuche(s.reiter, REITER);
  const schreiben = darfSchreiben(akteur);
  const importId = typeof s.import === "string" ? s.import.slice(0, 50) : undefined;

  const kopf = (
    <Seitenkopf
      titel="Kontoabgleich"
      beschreibung="Kontoauszug als CSV-Datei der Bank einlesen: Die App bucht sichere Treffer sofort und legt den Rest zur Prüfung vor. Kein Zugriff auf das Bankkonto."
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
    const [umsaetze, auswahl] = await Promise.all([listeKontoVorschlaege(akteur, { importId }), schreiben ? kontoAuswahl(akteur) : Promise.resolve(null)]);
    // Paket „aufteilen“: Orte mit Änderungsrecht samt Wohnfläche und Grundsteuer der Jahre der offenen Umsätze
    const aufteilOrte = schreiben && umsaetze.length > 0 ? await ladeAufteilGrundlagen(akteur, umsaetze.map((u) => u.vorschlag.ziel.jahr ?? u.datum.getUTCFullYear())) : [];
    inhalt = (
      <div className={schreiben ? "grid items-start gap-6 min-[100rem]:grid-cols-[24rem_minmax(0,1fr)]" : undefined}>
        {schreiben && (
          <Karte className="min-w-0">
            <KarteKopf titel="Kontoauszug hochladen" beschreibung="Gleiche oder überlappende Dateien erneut einlesen ist unbedenklich: Bekannte Umsätze werden übersprungen." />
            <KarteInhalt>
              <EinlesenFormular aktion={einlesenAktion} />
            </KarteInhalt>
          </Karte>
        )}
        <div className="min-w-0">
          <h2 className="mb-3 text-base font-semibold">
            Zur Prüfung ({umsaetze.length}){importId && <span className="ml-2 text-sm font-normal text-gedaempft">aus einem Import · <Link href="/kontoabgleich" className="underline">alle zeigen</Link></span>}
          </h2>
          <Pruefliste umsaetze={umsaetze} auswahl={auswahl ?? { mvs: [], darlehen: [], orte: [] }} schreiben={schreiben} aufteilOrte={aufteilOrte} />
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
              <Karte className="p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`/kontoabgleich/import/${i.id}`} className="font-medium underline-offset-2 hover:underline">
                    {i.dateiname}
                  </Link>
                  <span className="text-sm text-gedaempft">{formatiereZeitpunkt(i.erstelltAm)}</span>
                </div>
                <p className="mt-1 text-sm text-gedaempft">
                  {i.vonDatum && i.bisDatum ? `${formatiereDatum(i.vonDatum)} bis ${formatiereDatum(i.bisDatum)} · ` : ""}
                  {i.zeilen} Zeilen: {i.gebucht} gebucht, {i.bekannt} schon bekannt, {i.pruefung} zur Prüfung, {i.uebergangen} übergangen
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
                <FormularDialog knopf="Hinterlegen" icon="plus" titel="Zuordnung hinterlegen" aktion={hinterlegeZuordnungAktion} felder={hinterlegenFelder(auswahl.ziele)} absenden="Anlegen" />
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
                                  <Link href={t.ort.href} className="underline-offset-2 hover:underline">
                                    {t.ort.text}
                                  </Link>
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
                          <Link href={z.ziel.href} className="underline-offset-2 hover:underline">
                            {z.ziel.text}
                          </Link>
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
