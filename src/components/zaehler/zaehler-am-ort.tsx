import { SICHTBAR_IN_KARTE } from "@/lib/kurzliste";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { KurzListe } from "@/components/ui/kurz-liste";
import { Gauge } from "lucide-react";
import {
  aendereZaehlerAktion,
  aendereZaehlerstandAktion,
  legeZaehlerAnAktion,
  legeZaehlerstandAnAktion,
  loescheZaehlerAktion,
  loescheZaehlerstandAktion,
} from "@/app/(app)/zaehler/aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { datumZuEingabe, formatiereDatum, heute } from "@/lib/datum";
import { formatiereStand, QUELLE_BEZEICHNUNG, ZAEHLER_ART_BEZEICHNUNG } from "@/lib/zaehler";
import type { Akteur } from "@/server/access/regeln";
import { rechteAmOrt, type OrtRechte } from "@/server/access/sicht";
import { finanzOrtFelder } from "@/server/dienste/finanz-ort";
import type { FinanzOrt } from "@/server/dienste/finanz-ort";
import { listeZaehler, type ZaehlerMitStaenden } from "@/server/dienste/zaehler";
import { STAND_ERFASSEN_FELDER, standBearbeitenFelder, standWerte, ZAEHLER_FELDER, zaehlerWerte } from "./felder";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Verweis } from "@/components/ui/verweis";

function ZaehlerKarte({ z, schreiben, loeschen }: { z: ZaehlerMitStaenden; schreiben: boolean; loeschen: boolean }) {
  const titel = `${ZAEHLER_ART_BEZEICHNUNG[z.art]} · ${z.nummer}`;
  const beschreibung = [
    z.lage,
    z.einheit,
    z.eingebautAm && `eingebaut ${formatiereDatum(z.eingebautAm)}`,
    z.ausgebautAm && `ausgebaut ${formatiereDatum(z.ausgebautAm)}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Karte className="min-w-0">
      <KarteKopf
        titel={
          <span className="flex flex-wrap items-center gap-2">
            <span className="break-all">{titel}</span>
            {z.ausgebautAm && <Abzeichen>ausgebaut</Abzeichen>}
          </span>
        }
        beschreibung={beschreibung}
        aktionen={
          schreiben && (
            <>
              <FormularDialog
                adresse={formularName("zaehler", z.id)}
                knopf="Zähler bearbeiten"
                nurIcon
                icon="stift"
                titel="Zähler bearbeiten"
                aktion={aendereZaehlerAktion}
                felder={ZAEHLER_FELDER}
                werte={zaehlerWerte(z)}
                versteckt={{ id: z.id, baseVersion: String(z.version) }}
              />
              {loeschen && z.staende.length === 0 && (
                <LoeschenDialog
                  knopf="Zähler löschen"
                  nurIcon
                  was="Zähler"
                  aktion={loescheZaehlerAktion}
                  id={z.id}
                  text="Das lässt sich nicht rückgängig machen. Zähler mit Ständen lassen sich nicht löschen; dann „ausgebaut am“ setzen."
                />
              )}
            </>
          )
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
        <p>
          {z.letzter ? (
            <>
              <span className="text-gedaempft">Letzter Stand </span>
              <span className="font-semibold tabular-nums">
                {formatiereStand(z.letzter.stand)} {z.einheit}
              </span>
              <span className="text-gedaempft"> am {formatiereDatum(z.letzter.datum)}</span>
            </>
          ) : (
            <span className="text-gedaempft">Noch kein Stand erfasst.</span>
          )}
        </p>
        {schreiben && (
          <FormularDialog
            adresse={`zaehlerstand-neu.${z.id}`} mindestens="mittel"
            knopf="Stand erfassen"
            icon="plus"
            knopfVariante="primaer"
            titel="Stand erfassen"
            beschreibung={titel}
            aktion={legeZaehlerstandAnAktion}
            felder={STAND_ERFASSEN_FELDER}
            werte={{ datum: datumZuEingabe(heute()), quelle: "ABLESUNG" }}
            versteckt={{ zaehlerId: z.id }}
            absenden="Erfassen"
          />
        )}
      </div>
      {z.staende.length > 0 && (
        <KurzListe className="border-t border-rand" aria-label={`Stände ${titel}`} grenze={SICHTBAR_IN_KARTE}>
          {z.staende.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 text-sm">
              <span className="w-24 shrink-0 text-gedaempft tabular-nums">{formatiereDatum(s.datum)}</span>
              <span className="min-w-24 font-medium tabular-nums">
                {formatiereStand(s.stand)} <span className="font-normal text-gedaempft">{z.einheit}</span>
              </span>
              <span className="min-w-20 tabular-nums">
                {s.niedriger ? (
                  <Abzeichen ton="warnung">niedriger als zuvor</Abzeichen>
                ) : s.verbrauch !== null ? (
                  <span title="Verbrauch seit dem vorherigen Stand">+{formatiereStand(s.verbrauch)}</span>
                ) : (
                  <span className="text-gedaempft">–</span>
                )}
              </span>
              {s.dokumentId && (
                <DateiVerweis art="schlicht" href={`/api/dokumente/${s.dokumentId}/datei`} className="shrink-0" title="Foto der Ablesung öffnen">
                  {/* eslint-disable-next-line @next/next/no-img-element -- Vorschau aus der eigenen Ablage */}
                  <img src={`/api/dokumente/${s.dokumentId}/datei?klein=1`} alt={`Foto der Ablesung vom ${formatiereDatum(s.datum)}`} loading="lazy" className="size-10 rounded-md border border-rand bg-flaeche-2 object-cover" />
                </DateiVerweis>
              )}
              {s.quelle === "UEBERGABE" && s.uebergabeprotokollId ? (
                <Verweis href={`/uebergaben/${s.uebergabeprotokollId}`}>
                  <Abzeichen ton="akzent">Übergabe</Abzeichen>
                </Verweis>
              ) : (
                <Abzeichen>{QUELLE_BEZEICHNUNG[s.quelle]}</Abzeichen>
              )}
              {schreiben && s.quelle !== "UEBERGABE" && (
                <span className="ml-auto flex items-center gap-1">
                  <FormularDialog
                    adresse={formularName("zaehlerstand", s.id)} mindestens="mittel"
                    knopf="Stand bearbeiten"
                    nurIcon
                    icon="stift"
                    knopfVariante="geist"
                    titel="Stand bearbeiten"
                    beschreibung={titel}
                    aktion={aendereZaehlerstandAktion}
                    felder={standBearbeitenFelder(Boolean(s.dokumentId))}
                    werte={standWerte(s)}
                    versteckt={{ id: s.id, baseVersion: String(s.version) }}
                  />
                  {loeschen && (
                    <LoeschenDialog
                      knopf="Stand löschen"
                      nurIcon
                      was="Stand"
                      aktion={loescheZaehlerstandAktion}
                      id={s.id}
                      text={`Stand vom ${formatiereDatum(s.datum)}: ${formatiereStand(s.stand)} ${z.einheit}. Das lässt sich nicht rückgängig machen.`}
                    />
                  )}
                </span>
              )}
              {s.notiz && (
                <div className="w-full">
                  <Klapptext text={s.notiz} zeilenumbrueche className="text-xs text-gedaempft" />
                </div>
              )}
            </li>
          ))}
        </KurzListe>
      )}
    </Karte>
  );
}

/**
 * Zähler eines Orts (Reiter „Zähler“ der Wohnung; Allgemeinzähler am Wohnobjekt) mit Ständen und Verbrauch. Am
 * Wohnobjekt erscheint ohne Zähler und ohne Schreibrecht nichts.
 */
export async function ZaehlerAmOrt({
  akteur,
  ort,
  ueberschrift,
  rechte: rechteVorab,
}: {
  akteur: Akteur;
  ort: FinanzOrt;
  ueberschrift?: string;
  /** Rechte am Ort, wenn die Seite sie schon kennt (spart die Abfrage). */
  rechte?: OrtRechte;
}) {
  const rechte = rechteVorab ?? (await rechteAmOrt(akteur, finanzOrtFelder(ort)));
  const schreiben = rechte.schreiben;
  const zaehler = await listeZaehler(akteur, ort);
  const istWohnung = ort.art === "wohnung";
  if (!istWohnung && zaehler.length === 0 && !schreiben) return null;
  const anlegen = schreiben && (
    <FormularDialog
      adresse="zaehler-neu"
      knopf="Zähler anlegen"
      icon="plus"
      titel="Zähler anlegen"
      beschreibung={istWohnung ? "für diese Einheit" : "Allgemeinzähler am Wohnobjekt (z. B. Treppenhauslicht)"}
      aktion={legeZaehlerAnAktion}
      felder={ZAEHLER_FELDER}
      werte={{ art: "STROM" }}
      versteckt={{ ort: `${ort.art}:${ort.id}` }}
      absenden="Anlegen"
    />
  );
  return (
    <section aria-labelledby={`zaehler-${ort.id}`} className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={`zaehler-${ort.id}`} className="text-base font-semibold tracking-tight">
          {ueberschrift ?? "Zähler"}
          {zaehler.length > 0 ? ` (${zaehler.length})` : ""}
        </h2>
        {anlegen}
      </div>
      {zaehler.length === 0 ? (
        <LeererZustand
          kompakt
          icon={Gauge}
          titel={
            <>
              {istWohnung
                ? "Noch keine Zähler. Legen Sie Strom-, Gas-, Wasser- oder Wärmezähler mit Nummer an; Stände erfassen Sie hier oder im Übergabeprotokoll."
                : "Keine Allgemeinzähler am Objekt."}
            </>
          }
        />
      ) : (
        // Karten, die einzeln wachsen (Stände aufklappen), stehen in einem Raster.
        <KurzListe listenKlasse="raster-breit items-start" knopfKlasse="mt-3">
          {zaehler.map((z) => (
            <li key={z.id}>
              <ZaehlerKarte z={z} schreiben={schreiben} loeschen={rechte.unterangabeLoeschen} />
            </li>
          ))}
        </KurzListe>
      )}
    </section>
  );
}
