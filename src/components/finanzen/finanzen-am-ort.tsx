import { legeBuchungAnAktion, legeDarlehenAnAktion, legeGrundsteuerAnAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { heute as heuteBerechnen } from "@/lib/datum";
import { SICHTBAR, SICHTBARE_BUCHUNGEN } from "@/lib/kurzliste";
import type { Akteur } from "@/server/access/regeln";
import { rechteAmOrt, type OrtRechte } from "@/server/access/sicht";
import { kontoStandZuBuchungen, listeBuchungen } from "@/server/dienste/buchungen";
import { buchungsSperrenFuer, herkunftHinweiseFuer } from "@/server/dienste/buchung-sperre";
import { listeDarlehen } from "@/server/dienste/darlehen";
import { finanzAuswahl } from "@/server/dienste/finanz-auswahl";
import { finanzOrtFelder, type FinanzOrt } from "@/server/dienste/finanz-ort";
import { grundsteuerSperrenFuer, listeGrundsteuer } from "@/server/dienste/grundsteuer";
import { abschreibungVorgabe, listeAbschreibungen } from "@/server/dienste/abschreibungen";
import { ohneAbschreibungStand } from "@/server/dienste/ohne-abschreibung";
import { AbschreibungAnlegen, AbschreibungListe } from "./abschreibung-liste";
import { BuchungDialog } from "./buchung-dialog";
import { BuchungsListe, SummenLeiste } from "./buchungs-liste";
import { DarlehenListe } from "./darlehen-liste";
import { belegWahl, buchungsOptionen, darlehenFelder, grundsteuerFelder } from "./felder";
import { GrundsteuerListe } from "./grundsteuer-liste";
import { OhneAbschreibungAbschnitt } from "./ohne-abschreibung";
import { WirtschaftsgutAnlegen } from "./wirtschaftsgut-dialog";
import { WirtschaftsgutListe } from "./wirtschaftsgut-liste";

/** Höchstzahl der Buchungen am Ort; mehr über /finanzen. */
const PRO_SEITE = 50;

/** Einträge des Abschnitts. */
async function ladeFinanzenAmOrt(akteur: Akteur, ort: FinanzOrt) {
  const [darlehen, grundsteuer, buchungen, abschreibungen] = await Promise.all([
    listeDarlehen(akteur, { ort }),
    ort.art === "wohnung" ? listeGrundsteuer(akteur, { wohnungId: ort.id }) : Promise.resolve([]),
    listeBuchungen(akteur, { ort, proSeite: PRO_SEITE }),
    // Paket „steuer“
    listeAbschreibungen(akteur, { ort }),
  ]);
  // Paket „abgleich“: Rest der Buchungen im Kontoabgleich
  return { darlehen, grundsteuer, buchungen, abschreibungen, kontoStand: await kontoStandZuBuchungen(akteur, buchungen.eintraege) };
}

/**
 * Darlehen, Grundsteuer (nur Wohnung) und Buchungen eines Orts. Am Wohnobjekt (`nurWennVorhanden`) erscheint der
 * Abschnitt nur, wenn es dort schon etwas gibt; sonst nur die Knöpfe zum Anlegen.
 */
export async function FinanzenAmOrt({
  akteur,
  ort,
  nurWennVorhanden = false,
  rechte: rechteVorab,
  rechnerHref,
}: {
  akteur: Akteur;
  ort: FinanzOrt;
  nurWennVorhanden?: boolean;
  /**
   * Paket „mietkonto“ (Entscheidung des Eigentümers): Link „Finanzierung durchrechnen“ zum Kaufrechner, z. B. für eine
   * Anschlussfinanzierung am Wohnobjekt im Bestand, auch ohne gespeichertes Szenario.
   */
  rechnerHref?: string;
  /** Rechte am Ort, wenn die Seite sie schon kennt (spart die Abfrage). */
  rechte?: OrtRechte;
}) {
  const heute = heuteBerechnen();
  // Eingeschränkte Sicht (Paket „zugang“): Knöpfe nach dem Recht an diesem Ort.
  const rechte = rechteVorab ?? (await rechteAmOrt(akteur, finanzOrtFelder(ort)));
  const schreiben = rechte.schreiben;
  const loeschen = rechte.unterangabeLoeschen;
  const istWohnung = ort.art === "wohnung";
  // Paket „ansicht“: Abschreibung zählt nur für die Vermietung
  const mitAfa = sichtbarFuer(akteur)("steuerVermietung");
  const [{ darlehen, grundsteuer, buchungen, abschreibungen, kontoStand }, auswahl, afaVorgabe, ohneAfa] = await Promise.all([
    ladeFinanzenAmOrt(akteur, ort),
    finanzAuswahl(akteur, ort),
    abschreibungVorgabe(akteur, ort),
    // Paket „hinweise“
    ohneAbschreibungStand(akteur, ort),
  ]);
  const optionen = buchungsOptionen(auswahl);
  // Paket „sperre“: gebündelt je Seite, nur wenn geändert oder gelöscht werden darf
  const buchungIds = buchungen.eintraege.map((b) => b.id);
  const [sperren, hinweise, grundsteuerSperren] = await Promise.all([
    schreiben || loeschen ? buchungsSperrenFuer(akteur, buchungIds) : {},
    loeschen ? herkunftHinweiseFuer(akteur, buchungIds) : {},
    schreiben || loeschen ? grundsteuerSperrenFuer(akteur, grundsteuer.map((g) => g.id)) : {},
  ]);
  const ortWert = `${ort.art}:${ort.id}`;
  // Paket „steuer2“: Gebäude-Reihen und bewegliche Wirtschaftsgüter getrennt
  const gebaeude = abschreibungen.filter((a) => a.art !== "BEWEGLICH");
  const bewegliche = abschreibungen.filter((a) => a.art === "BEWEGLICH");
  const belegOptionen = belegWahl(optionen, ortWert);
  const gutAnlegen = schreiben ? <WirtschaftsgutAnlegen ortWert={ortWert} belege={belegOptionen} knopf={istWohnung ? "Wirtschaftsgut anlegen" : "Wirtschaftsgut am Objekt"} /> : null;
  const leer = darlehen.length === 0 && grundsteuer.length === 0 && buchungen.gesamt === 0 && abschreibungen.length === 0;
  const afaAnlegen = schreiben ? (
    <AbschreibungAnlegen
      ortWert={ortWert}
      vorgabe={afaVorgabe}
      belege={belegOptionen}
      knopf={istWohnung ? "Abschreibung anlegen" : "Abschreibung am Objekt"}
      ohneAbschreibung={ohneAfa.gesetzt.map((w) => w.bezeichnung)}
    />
  ) : null;

  const darlehenAnlegen = schreiben ? (
    <FormularDialog
      adresse="darlehen-neu"
      knopf={istWohnung ? "Darlehen anlegen" : "Darlehen am Objekt"}
      icon="plus"
      titel="Darlehen anlegen"
      beschreibung={istWohnung ? "für diese Einheit" : "am Wohnobjekt (nicht einer Einheit zugeordnet)"}
      aktion={legeDarlehenAnAktion}
      felder={darlehenFelder()}
      versteckt={{ ort: ortWert }}
      absenden="Anlegen"
    />
  ) : null;
  const buchungAnlegen = schreiben ? (
    <BuchungDialog
      knopf={istWohnung ? "Buchung anlegen" : "Buchung am Objekt"}
      icon="plus"
      titel="Buchung anlegen"
      beschreibung={istWohnung ? "für diese Einheit" : "am Wohnobjekt (nicht einer Einheit zugeordnet)"}
      aktion={legeBuchungAnAktion}
      optionen={optionen}
      ortFest={ortWert}
      absenden="Anlegen"
    />
  ) : null;

  const rechnerLink = rechnerHref ? (
    <Verweis href={rechnerHref} className="text-sm">Finanzierung durchrechnen</Verweis>
  ) : null;

  if (nurWennVorhanden && leer) {
    if (!schreiben) return rechnerLink && <div className="text-sm">{rechnerLink}</div>;
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm text-gedaempft">
        <span className="mr-1">Finanzen am Objekt (z. B. Gebäudeversicherung):</span>
        {darlehenAnlegen}
        {buchungAnlegen}
        {mitAfa && afaAnlegen}
        {mitAfa && gutAnlegen}
        {rechnerLink}
      </div>
    );
  }

  const alleLink =
    buchungen.gesamt > SICHTBARE_BUCHUNGEN ? (
      <Verweis href={`/finanzen?reiter=buchungen&ort=${ortWert}`} className="text-sm">Alle {buchungen.gesamt} unter Buchungen</Verweis>
    ) : null;

  const inhalt = (
    <div className="flex flex-col gap-6">
      {/* Paket „breitbild“: die kurzen Listen nebeneinander, die Buchungen darunter über die volle Breite. */}
      <div className={istWohnung ? "spalten-liste" : "spalten-karte"}>
      <section aria-labelledby={`darlehen-${ort.id}`} className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h3 id={`darlehen-${ort.id}`} className="text-sm font-semibold tracking-tight">
            Darlehen
          </h3>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {rechnerLink}
            {darlehenAnlegen}
          </div>
        </div>
        <DarlehenListe grenze={SICHTBAR} darlehen={darlehen} heute={heute} schreiben={schreiben} loeschen={loeschen} />
      </section>
      {istWohnung && (
        <section aria-labelledby={`grundsteuer-${ort.id}`} className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h3 id={`grundsteuer-${ort.id}`} className="text-sm font-semibold tracking-tight">
              Grundsteuer
            </h3>
            {schreiben && (
              <FormularDialog
                adresse="grundsteuer-neu" mindestens="mittel"
                knopf="Grundsteuer anlegen"
                icon="plus"
                titel="Grundsteuer anlegen"
                beschreibung="Jahresbetrag laut Bescheid, je Jahr einmal."
                aktion={legeGrundsteuerAnAktion}
                felder={grundsteuerFelder()}
                werte={{ jahr: String(heute.getUTCFullYear()) }}
                versteckt={{ wohnungId: ort.id }}
                absenden="Anlegen"
              />
            )}
          </div>
          <GrundsteuerListe grenze={SICHTBAR} eintraege={grundsteuer} schreiben={schreiben} loeschen={loeschen} sperren={grundsteuerSperren} />
        </section>
      )}
      {/* Paket „steuer“: Abschreibung (Stammdaten; den Jahresbetrag rechnet die App) */}
      {mitAfa && <section aria-labelledby={`abschreibung-${ort.id}`} className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h3 id={`abschreibung-${ort.id}`} className="text-sm font-semibold tracking-tight">
            Abschreibung (Gebäude)
          </h3>
          {afaAnlegen}
        </div>
        <AbschreibungListe grenze={SICHTBAR} eintraege={gebaeude} jahr={heute.getUTCFullYear()} schreiben={schreiben} loeschen={loeschen} satzHinweis={afaVorgabe.satzText} belege={belegOptionen} />
        {istWohnung && ohneAfa.version !== null && gebaeude.length === 0 && (
          <OhneAbschreibungAbschnitt
            wohnungId={ort.id}
            version={ohneAfa.version}
            gesetzt={ohneAfa.gesetzt.length > 0}
            grund={ohneAfa.gesetzt[0]?.grund ?? null}
            schreiben={schreiben}
          />
        )}
      </section>}
      {mitAfa && <section aria-labelledby={`wirtschaftsgueter-${ort.id}`} className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h3 id={`wirtschaftsgueter-${ort.id}`} className="text-sm font-semibold tracking-tight">
            Bewegliche Wirtschaftsgüter
          </h3>
          {gutAnlegen}
        </div>
        <WirtschaftsgutListe grenze={SICHTBAR} eintraege={bewegliche} jahr={heute.getUTCFullYear()} schreiben={schreiben} loeschen={loeschen} belege={belegOptionen} />
      </section>}
      </div>
      <section aria-labelledby={`buchungen-${ort.id}`} className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h3 id={`buchungen-${ort.id}`} className="text-sm font-semibold tracking-tight">
            Buchungen{buchungen.gesamt > 0 ? ` (${buchungen.gesamt})` : ""}
          </h3>
          <div className="flex items-center gap-3">
            {alleLink}
            {buchungAnlegen}
          </div>
        </div>
        {buchungen.gesamt > 0 && <SummenLeiste summen={buchungen.summen} className="mb-3" />}
        <BuchungsListe buchungen={buchungen.eintraege} optionen={optionen} schreiben={schreiben} loeschen={loeschen} sperren={sperren} hinweise={hinweise} kontoStand={kontoStand} grenze={SICHTBARE_BUCHUNGEN} />
      </section>
    </div>
  );

  if (istWohnung) return inhalt;
  return (
    <Karte aria-label="Darlehen und Buchungen am Objekt" role="region">
      <KarteKopf titel="Darlehen und Buchungen am Objekt" beschreibung="Nicht einer Einheit zugeordnet; im Steuer-Report getrennt ausgewiesen – hat das Objekt nur eine Einheit, anteilig wie deren Buchungen." />
      <KarteInhalt>{inhalt}</KarteInhalt>
    </Karte>
  );
}
