// Reiter „Übersicht“ des Wohnobjekts (Paket „objektseite“): Stammdaten, Eigentümer, Einheiten in Kürze, was offen ist, Kontakte.

import type { ReactNode } from "react";
import { BankverbindungKarte } from "@/components/eigentuemer/bankverbindung-karte";
import { EigentumKarte } from "@/components/eigentuemer/eigentum-karte";
import { ObjektVersandwegKarte } from "@/components/eigentuemer/objekt-versandweg-karte";
import { WerSiehtKarte } from "@/components/einstellungen/zugriff-karten";
import { EnergieausweisAmObjekt } from "@/components/expose/energieausweis-am-objekt";
import { VergleichsmieteObjektKarte } from "@/components/kaufrechner/vergleichsmiete-karten";
import { KontaktListe } from "@/components/kontakte/kontakt-liste";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { istUeberfaellig } from "@/lib/aufgaben";
import { formatiereDatum, heute as heuteBerechnen } from "@/lib/datum";
import { feldAnker } from "@/lib/formular/adresse";
import { kilometerText } from "@/lib/fahrten/anfahrt";
import { BUNDESLAENDER } from "@/lib/kaufrechner/grunderwerbsteuer";
import { SICHTBAR_IN_KARTE } from "@/lib/kurzliste";
import { objektAbschnittHref } from "@/lib/objekt-reiter";
import { SCHADEN_STATUS_TEXT } from "@/lib/schaeden/arten";
import { listeAufgaben } from "@/server/dienste/aufgaben";
import { listeAuslesevorschlaege } from "@/server/dienste/auslesevorschlaege";
import { listeDokumenteGefiltert } from "@/server/dienste/dokumente";
import { listeSchaeden } from "@/server/dienste/schaeden";
import { EinheitenKarte } from "./einheiten";
import type { ObjektAngaben } from "./objekt";

function Stammdaten({ objekt, rechte }: Pick<ObjektAngaben, "objekt" | "rechte">) {
  const eintragen = (feld: string) => rechte.schreiben && `/wohnobjekte/${objekt.id}/bearbeiten#${feldAnker(feld)}`;
  return (
    <Karte>
      <KarteKopf titel="Stammdaten" />
      <KarteInhalt>
        <Datenliste
          eintraege={[
            { titel: "Hausverwaltung", wert: objekt.hausverwaltung && <Verweis href={`/hausverwaltungen/${objekt.hausverwaltung.id}`}>{objekt.hausverwaltung.name}</Verweis>, breit: true, eintragen: eintragen("hausverwaltungId") },
            { titel: "Anschrift", wert: `${objekt.strasse}\n${objekt.plz} ${objekt.ort}` },
            { titel: "Baujahr", wert: objekt.baujahr, eintragen: eintragen("baujahr") },
            // Paket „schnell“: auch im Bestand sichtbar (bearbeitbar unter „Bearbeiten“)
            { titel: "Bundesland", wert: BUNDESLAENDER.find((b) => b.kuerzel === objekt.bundesland)?.name ?? null, eintragen: eintragen("bundesland") },
            { titel: "WEG", wert: objekt.weg ? "ja" : "nein (ohne Wohnungseigentümergemeinschaft)" },
            // Paket „steuer2“: Vorgabe für „Anfahrt erfassen“
            { titel: "Entfernung (einfach)", wert: objekt.entfernungZehntelKm ? `${kilometerText(objekt.entfernungZehntelKm)} km` : null, eintragen: eintragen("entfernung") },
            { titel: "Notiz", wert: objekt.notiz, aufklappbar: true },
          ]}
        />
      </KarteInhalt>
    </Karte>
  );
}

/** Die nächsten offenen Aufgaben und Schäden in Kürze; alles im Reiter „Vorgänge“. */
async function WasStehtAn({ akteur, objekt }: ObjektAngaben) {
  const ort = { art: "wohnobjekt", id: objekt.id } as const;
  const [aufgaben, schaeden] = await Promise.all([
    listeAufgaben(akteur, { ort, status: "offen", proSeite: SICHTBAR_IN_KARTE }),
    listeSchaeden(akteur, { ort, status: "offen", proSeite: SICHTBAR_IN_KARTE }),
  ]);
  const heute = heuteBerechnen();
  const gesamt = aufgaben.gesamt + schaeden.gesamt;
  return (
    <Karte data-testid="objekt-steht-an">
      <KarteKopf titel={gesamt > 0 ? `Was steht an (${gesamt})` : "Was steht an"} />
      {gesamt === 0 ? (
        <KarteInhalt className="text-sm text-gedaempft">Keine offenen Aufgaben und Schäden.</KarteInhalt>
      ) : (
        <ul className="divide-y divide-rand text-sm">
          {schaeden.eintraege.map((s) => (
            <li key={s.id} data-linkzeile className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-2.5">
              <span className="min-w-0">
                <ZeilenLink href={`/schaeden/${s.id}`}>{s.titel}</ZeilenLink>
                <span className="block text-xs text-gedaempft">Schaden{s.wohnung && ` · ${s.wohnung.bezeichnung}`} · gemeldet {formatiereDatum(s.gemeldetAm)}</span>
              </span>
              <Abzeichen>{SCHADEN_STATUS_TEXT[s.status]}</Abzeichen>
            </li>
          ))}
          {aufgaben.eintraege.map((a) => (
            <li key={a.id} data-linkzeile className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-2.5">
              <span className="min-w-0">
                <ZeilenLink href={objektAbschnittHref(objekt.id, "aufgaben")}>{a.titel}</ZeilenLink>
                <span className="block text-xs text-gedaempft">Aufgabe{a.faelligAm && ` · fällig ${formatiereDatum(a.faelligAm)}`}</span>
              </span>
              {istUeberfaellig(a, heute) && <Abzeichen ton="fehler">überfällig</Abzeichen>}
            </li>
          ))}
        </ul>
      )}
      {gesamt > schaeden.eintraege.length + aufgaben.eintraege.length && (
        <p className="border-t border-rand px-5 py-3 text-sm">
          <Verweis href={objektAbschnittHref(objekt.id, "schaeden")}>Alle Vorgänge</Verweis>
        </p>
      )}
    </Karte>
  );
}

/** Kontakte, Vergleichsmiete, Energieausweis und die Einstellungen des Objekts. */
async function WeitereKarten({ akteur, objekt, rechte, eintraege }: ObjektAngaben) {
  const mitVergleich = eintraege && sichtbarFuer(akteur)("mietanpassung");
  // Paket „kauf2“: Kaufrechner, Vorschläge und Vergleichsmiete gehören zu den Einträgen am Objekt (nicht zur Hülle).
  const [mietspiegel, vorschlaege] = mitVergleich
    ? await Promise.all([
        listeDokumenteGefiltert(akteur, { ort: { art: "wohnobjekt", id: objekt.id }, mitUntergeordneten: true, kategorie: "MIETSPIEGEL" }),
        listeAuslesevorschlaege(akteur, { wohnobjektId: objekt.id, nurOffen: true }),
      ])
    : [null, null];
  const bestand = objekt.status === "BESTAND";
  return (
    <>
      <KontaktListe kontakte={objekt.kontakte} ort="wohnobjekt" ortId={objekt.id} ueberschrift="Kontakte" schreiben={rechte.schreiben} />
      {mitVergleich && (
        <VergleichsmieteObjektKarte
          objekt={{
            id: objekt.id,
            version: objekt.version,
            vergleichsmieteVonCent: objekt.vergleichsmieteVonCent,
            vergleichsmieteBisCent: objekt.vergleichsmieteBisCent,
            vergleichsmieteMittelCent: objekt.vergleichsmieteMittelCent,
            vergleichsmieteQuelle: objekt.vergleichsmieteQuelle,
            vergleichsmieteStand: objekt.vergleichsmieteStand,
            vergleichsmieteDokumentId: objekt.vergleichsmieteDokumentId,
            mietpreisbremse: objekt.mietpreisbremse,
            kappungsgrenze15: objekt.kappungsgrenze15,
            kappungsgrenzeQuelle: objekt.kappungsgrenzeQuelle,
            kappungsgrenzeBis: objekt.kappungsgrenzeBis,
            vergleichsmieteBegruendung: objekt.vergleichsmieteBegruendung,
          }}
          mietspiegel={(mietspiegel?.eintraege ?? []).map((d) => d.eintrag)}
          schreiben={rechte.schreiben}
          offeneVorschlaege={vorschlaege?.gesamt ?? 0}
        />
      )}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
        <EnergieausweisAmObjekt akteur={akteur} wohnobjektId={objekt.id} baujahr={objekt.baujahr} />
        {bestand && eintraege && sichtbarFuer(akteur)("mietbank") && <BankverbindungKarte akteur={akteur} ort={{ wohnobjektId: objekt.id }} />}
        {bestand && <ObjektVersandwegKarte akteur={akteur} wohnobjektId={objekt.id} />}
        <WerSiehtKarte akteur={akteur} wohnobjektId={objekt.id} />
      </div>
    </>
  );
}

/**
 * Links der Steckbrief, rechts der Hauptteil; darunter weitere Karten als Reihe. `hauptteil` ersetzt beim Kaufkandidaten die
 * kurzen Karten durch die vollen Listen.
 */
export async function ReiterUebersicht({ hauptteil, ...angaben }: ObjektAngaben & { hauptteil?: ReactNode }) {
  const { akteur, objekt, eintraege } = angaben;
  return (
    <>
      <div className="detail">
        {/* Am Handy zuerst, was sich ändert (Einheiten, „Was steht an“); der Steckbrief rückt darunter. Ab 64rem nebeneinander wie gehabt. */}
        <div className="spalten-karte max-lg:order-2">
          <Stammdaten objekt={objekt} rechte={angaben.rechte} />
          <EigentumKarte akteur={akteur} ort={{ wohnobjektId: objekt.id }} />
        </div>
        {hauptteil ?? (
          <div className="raster-karte items-start">
            <EinheitenKarte {...angaben} />
            {eintraege && <WasStehtAn {...angaben} />}
          </div>
        )}
      </div>
      <div className="raster-karte mt-6 items-start">
        <WeitereKarten {...angaben} />
      </div>
    </>
  );
}
