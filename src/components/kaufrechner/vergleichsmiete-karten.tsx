// Karten zur ortsüblichen Vergleichsmiete (Paket „kauf2“): am Wohnobjekt (Vorgabe für die Einheiten, Mietpreisbremse,
// Kappungsgrenze) und an der Einheit („Miete im Vergleich“ mit aktueller Kaltmiete je m²). Server-Komponenten; an
// Client-Komponenten gehen nur einfache Werte.

import Link from "next/link";
import { setzeVergleichsmieteAktion } from "@/app/(app)/kaufkandidaten/expose-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import type { FeldDefinition } from "@/components/formular/typen";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { BEGRUENDUNG_TEXT, BEGRUENDUNGEN, type Begruendung } from "@/lib/mieterhoehung/arten";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import type { DokumentEintrag } from "@/lib/dokumente/eintrag";
import { centZuEingabe, formatiereEuro } from "@/lib/geld";
import { EINORDNUNG_TEXT, spanneAus, type Spanne } from "@/lib/mietrecht/vergleichsmiete";

const qm = (cent: number) => `${formatiereEuro(cent)}/m²`;
export const spanneText = (s: Spanne | null) => (s ? `${qm(s.vonCent)} – ${qm(s.bisCent)}${s.mittelCent !== null ? ` (Mittel ${qm(s.mittelCent)})` : ""}` : null);

function felder(dokumente: DokumentEintrag[], mitSchaltern: boolean): FeldDefinition[] {
  return [
    { name: "vergleichsmieteVon", beschriftung: "Vergleichsmiete von (je m²)", typ: "euro", platzhalter: "8,00" },
    { name: "vergleichsmieteBis", beschriftung: "bis (je m²)", typ: "euro", platzhalter: "11,00", hinweis: "einzelner Wert: von = bis" },
    { name: "vergleichsmieteMittel", beschriftung: "Mittelwert (je m², optional)", typ: "euro" },
    { name: "vergleichsmieteStand", beschriftung: "Stand", typ: "datum" },
    { name: "vergleichsmieteQuelle", beschriftung: "Quelle", breit: true, platzhalter: "z. B. Mietspiegel Leipzig 2025, Baualter 1991–2002, 60–80 m², mittlere Lage" },
    // Paket „mieterhoehung“
    { name: "vergleichsmieteBegruendung", beschriftung: "Art der Begründung", typ: "auswahl", leer: "nicht angegeben", optionen: BEGRUENDUNGEN.map((b) => ({ wert: b, text: BEGRUENDUNG_TEXT[b] })), breit: true, hinweis: "Womit eine Mieterhöhung begründet wird (§ 558a Abs. 2 BGB)." },
    ...(dokumente.length
      ? [{ name: "vergleichsmieteDokumentId", beschriftung: "Mietspiegel (Dokument)", typ: "dokument" as const, leer: "keins", auswahlTitel: "Mietspiegel wählen", auswahl: { dokumente, verwendung: "mietspiegel" as const }, breit: true }]
      : []),
    ...(mitSchaltern
      ? [
          { name: "mietpreisbremse", beschriftung: "Mietpreisbremse gilt hier", typ: "schalter" as const, hinweis: "§ 556d BGB – ob ein Gebiet dazugehört, legt die Verordnung des Landes fest.", breit: true },
          { name: "kappungsgrenze15", beschriftung: "Abgesenkte Kappungsgrenze 15 %", typ: "schalter" as const, hinweis: "§ 558 Abs. 3 BGB, ebenfalls per Landesverordnung.", breit: true },
          { name: "kappungsgrenzeQuelle", beschriftung: "Verordnung (Quelle)", platzhalter: "z. B. Kappungsgrenzenverordnung des Landes vom …", nurWenn: { feld: "kappungsgrenze15", werte: ["ja"] } },
          { name: "kappungsgrenzeBis", beschriftung: "Gilt bis", typ: "datum" as const, nurWenn: { feld: "kappungsgrenze15", werte: ["ja"] } },
        ]
      : []),
  ];
}

export interface VergleichsmieteWerte {
  vergleichsmieteVonCent: number | null;
  vergleichsmieteBisCent: number | null;
  vergleichsmieteMittelCent: number | null;
  vergleichsmieteQuelle: string | null;
  vergleichsmieteStand: Date | null;
  vergleichsmieteDokumentId: string | null;
  vergleichsmieteBegruendung: Begruendung | null;
}

function werte(w: VergleichsmieteWerte, extra: Record<string, string> = {}): Record<string, string> {
  return {
    vergleichsmieteVon: centZuEingabe(w.vergleichsmieteVonCent),
    vergleichsmieteBis: centZuEingabe(w.vergleichsmieteBisCent),
    vergleichsmieteMittel: centZuEingabe(w.vergleichsmieteMittelCent),
    vergleichsmieteQuelle: w.vergleichsmieteQuelle ?? "",
    vergleichsmieteStand: datumZuEingabe(w.vergleichsmieteStand),
    vergleichsmieteDokumentId: w.vergleichsmieteDokumentId ?? "",
    vergleichsmieteBegruendung: w.vergleichsmieteBegruendung ?? "",
    ...extra,
  };
}

/** Am Wohnobjekt: Spanne, Quelle, Stand, Mietspiegel, Mietpreisbremse und Kappungsgrenze. */
export function VergleichsmieteObjektKarte({
  objekt,
  mietspiegel,
  schreiben,
  offeneVorschlaege,
}: {
  objekt: VergleichsmieteWerte & { id: string; version: number; mietpreisbremse: boolean; kappungsgrenze15: boolean; kappungsgrenzeQuelle: string | null; kappungsgrenzeBis: Date | null };
  mietspiegel: DokumentEintrag[];
  schreiben: boolean;
  offeneVorschlaege: number;
}) {
  const s = spanneAus(objekt);
  const dok = mietspiegel.find((d) => d.id === objekt.vergleichsmieteDokumentId);
  return (
    <Karte>
      <KarteKopf
        titel="Vergleichsmiete"
        aktionen={
          schreiben && (
            <FormularDialog
              adresse="vergleichsmiete"
              knopf="Vergleichsmiete eintragen"
              icon="stift"
              titel="Ortsübliche Vergleichsmiete"
              beschreibung="Vorgabe für alle Einheiten dieses Objekts; an einer Einheit lässt sie sich abweichend eintragen. Überschlag, keine Rechtsberatung."
              aktion={setzeVergleichsmieteAktion}
              felder={felder(mietspiegel, true)}
              werte={werte(objekt, {
                mietpreisbremse: objekt.mietpreisbremse ? "ja" : "nein",
                kappungsgrenze15: objekt.kappungsgrenze15 ? "ja" : "nein",
                kappungsgrenzeQuelle: objekt.kappungsgrenzeQuelle ?? "",
                kappungsgrenzeBis: datumZuEingabe(objekt.kappungsgrenzeBis),
              })}
              versteckt={{ wohnobjektId: objekt.id, baseVersion: String(objekt.version) }}
            />
          )
        }
      />
      <KarteInhalt className="space-y-3 text-sm">
        <Datenliste
          eintraege={[
            { titel: "Spanne je m²", wert: spanneText(s) ?? "nicht eingetragen", breit: true },
            { titel: "Quelle", wert: objekt.vergleichsmieteQuelle, breit: true },
            { titel: "Begründung", wert: objekt.vergleichsmieteBegruendung ? BEGRUENDUNG_TEXT[objekt.vergleichsmieteBegruendung] : null, breit: true },
            { titel: "Stand", wert: objekt.vergleichsmieteStand ? formatiereDatum(objekt.vergleichsmieteStand) : null },
            {
              titel: "Mietspiegel",
              wert: dok ? (
                <Link href={`/dokumente/${dok.id}`} className="text-akzent underline-offset-4 hover:underline">
                  {dok.titel}
                </Link>
              ) : null,
            },
            { titel: "Mietpreisbremse", wert: objekt.mietpreisbremse ? "gilt hier" : "nicht eingetragen" },
            { titel: "Kappungsgrenze", wert: objekt.kappungsgrenze15 ? `15 % (abgesenkt)${objekt.kappungsgrenzeBis ? `, gilt bis ${formatiereDatum(objekt.kappungsgrenzeBis)}` : ""}` : "20 %" },
            ...(objekt.kappungsgrenze15 && objekt.kappungsgrenzeQuelle ? [{ titel: "Verordnung", wert: objekt.kappungsgrenzeQuelle, breit: true }] : []),
          ]}
        />
        {offeneVorschlaege > 0 && (
          <p>
            <Link href={`/wohnobjekte/${objekt.id}/vorschlaege`} className="font-medium text-akzent underline-offset-4 hover:underline">
              {offeneVorschlaege === 1 ? "1 offener Vorschlag" : `${offeneVorschlaege} offene Vorschläge`} – prüfen
            </Link>
          </p>
        )}
        <p className="text-xs text-gedaempft">
          Einen Mietspiegel als Dokument (Kategorie „Mietspiegel“) hochladen; am Dokument schlägt „Vergleichsmiete vorschlagen“ die passende Spanne vor.
        </p>
      </KarteInhalt>
    </Karte>
  );
}

export interface MieteImVergleich {
  wohnungId: string;
  version: number;
  eigene: Spanne | null;
  eigeneQuelle: string | null;
  eigeneBegruendung: Begruendung | null;
  eigenerStand: string | null;
  spanne: Spanne | null;
  herkunft: "einheit" | "objekt" | null;
  quelle: string | null;
  stand: string | null;
  dokument: { id: string; titel: string } | null;
  basisQmCent: number | null;
  basisArt: "mittelwert" | "oberwert" | null;
  aktuelleKaltmieteCent: number | null;
  aktuellQmCent: number | null;
  einordnung: "unter" | "in" | "ueber" | null;
  vergleichMonatCent: number | null;
  mietpreisbremse: boolean;
  kappung: { grenzeBp: number; runden: number[]; hoechstCent: number } | null;
}

/** An der Einheit im Bestand: aktuelle Kaltmiete je m² gegenüber der Spanne. */
export function MieteImVergleichKarte({ m, schreiben, mietspiegel }: { m: MieteImVergleich; schreiben: boolean; mietspiegel: DokumentEintrag[] }) {
  const eigenWerte = {
    vergleichsmieteVonCent: m.eigene?.vonCent ?? null,
    vergleichsmieteBisCent: m.eigene?.bisCent ?? null,
    vergleichsmieteMittelCent: m.eigene?.mittelCent ?? null,
    vergleichsmieteQuelle: m.eigeneQuelle,
    vergleichsmieteStand: m.eigenerStand ? new Date(`${m.eigenerStand}T00:00:00Z`) : null,
    vergleichsmieteDokumentId: null,
    vergleichsmieteBegruendung: m.eigeneBegruendung,
  };
  return (
    <Karte>
      <KarteKopf
        titel="Miete im Vergleich"
        aktionen={
          schreiben && (
            <FormularDialog
              adresse={formularName("vergleichsmiete", m.wohnungId)} mindestens="mittel"
              knopf="Abweichend eintragen"
              icon="stift"
              titel="Vergleichsmiete dieser Einheit"
              beschreibung="Leer lassen, damit die Vorgabe des Wohnobjekts gilt."
              aktion={setzeVergleichsmieteAktion}
              felder={felder(mietspiegel, false)}
              werte={werte(eigenWerte)}
              versteckt={{ wohnungId: m.wohnungId, baseVersion: String(m.version) }}
            />
          )
        }
      />
      <KarteInhalt className="space-y-3 text-sm">
        {!m.spanne ? (
          <p className="text-gedaempft">Keine Vergleichsmiete eingetragen – am Wohnobjekt (gilt für alle Einheiten) oder hier abweichend.</p>
        ) : (
          <Datenliste
            eintraege={[
              { titel: "Vergleichsmiete", wert: `${spanneText(m.spanne)}${m.herkunft === "objekt" ? " – Vorgabe des Objekts" : ""}`, breit: true },
              { titel: "Quelle", wert: [m.quelle, m.stand ? `Stand ${formatiereDatum(new Date(`${m.stand}T00:00:00Z`))}` : null].filter(Boolean).join(", ") || null, breit: true },
              {
                titel: "Aktuelle Kaltmiete",
                wert:
                  m.aktuelleKaltmieteCent === null ? (
                    "kein laufendes Mietverhältnis"
                  ) : (
                    <span className="inline-flex flex-wrap items-center gap-2">
                      {formatiereEuro(m.aktuelleKaltmieteCent)}
                      {m.aktuellQmCent !== null && ` = ${qm(m.aktuellQmCent)}`}
                      {m.einordnung && <Abzeichen ton={m.einordnung === "ueber" ? "warnung" : m.einordnung === "unter" ? "akzent" : "erfolg"}>{EINORDNUNG_TEXT[m.einordnung]}</Abzeichen>}
                    </span>
                  ),
                breit: true,
              },
              { titel: "Vergleichsmiete im Monat", wert: m.vergleichMonatCent !== null ? `${formatiereEuro(m.vergleichMonatCent)} (${m.basisArt === "mittelwert" ? "mit dem Mittelwert" : "mit dem Oberwert – ohne Mittelwert, die tatsächliche kann niedriger liegen"})` : "Wohnfläche fehlt", breit: true },
              ...(m.kappung && m.kappung.runden.length > 0
                ? [{ titel: `Mögliche Erhöhung (Kappung ${m.kappung.grenzeBp / 100} %)`, wert: m.kappung.runden.map((r) => formatiereEuro(r)).join(" → "), breit: true }]
                : []),
              ...(m.dokument
                ? [
                    {
                      titel: "Mietspiegel",
                      wert: (
                        <Link href={`/dokumente/${m.dokument.id}`} className="text-akzent underline-offset-4 hover:underline">
                          {m.dokument.titel}
                        </Link>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
        <p className="text-xs text-gedaempft">Überschlag, keine Rechtsberatung. Erhöhungen nur mit Begründung (§ 558a BGB), frühestens 15 Monate nach Beginn bzw. der letzten Erhöhung.</p>
      </KarteInhalt>
    </Karte>
  );
}
