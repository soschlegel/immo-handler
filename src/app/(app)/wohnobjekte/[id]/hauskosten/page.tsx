// Hauskosten eines Wohnobjekts ohne WEG je Jahr (Paket „nebenkosten“, Mehrparteienhaus im Alleineigentum): Posten,
// Verteilung auf Einheiten und Zeiträume (Leerstand beim Vermieter), Buchungen als Vorschlag, Abrechnungen erzeugen.

import { Calculator } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { STATUS } from "@/components/abrechnungen/felder";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { GesperrtKnopf } from "@/components/formular/gesperrt-knopf";
import { HauspostenDialog } from "@/components/nebenkosten/hausposten-dialog";
import { KostenAuswahl } from "@/components/nebenkosten/kosten-auswahl";
import { StichtagHinweis } from "@/components/nebenkosten/stichtag-hinweis";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { KARTE_UNTEN, KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { Verweis } from "@/components/ui/verweis";
import { ausgenommeneEinheiten, BEGRUENDUNG_MAX, BEGRUENDUNG_MIN, postenBeteiligung } from "@/lib/abrechnung-sperre";
import { cn } from "@/lib/cn";
import { formatiereDatum, heute } from "@/lib/datum";
import { KATEGORIE_BEZEICHNUNG, type BuchungsKategorie } from "@/lib/finanzen";
import { centZuEingabe, euroText } from "@/lib/geld";
import { kostenartText } from "@/lib/nebenkosten/kostenarten";
import { SCHLUESSEL_TEXT, type Umlageschluessel } from "@/lib/nebenkosten/schluessel";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeHauskostenStand, listeHauskosten } from "@/server/dienste/hauskosten";
import { holeWohnobjekt } from "@/server/dienste/wohnobjekte";
import {
  entferneHauspostenAktion,
  entscheideHauspostenStichtagAktion,
  erzeugeAbrechnungenAktion,
  legeHauskostenAnAktion,
  loescheHauskostenAktion,
  setzeAusnahmeBegruendungAktion,
  setzeHauspostenAktion,
  uebernimmHauskostenBuchungenAktion,
} from "./aktionen";

export const metadata: Metadata = { title: "Hauskosten" };

type HauspostenZeile = Awaited<ReturnType<typeof holeHauskostenStand>>["h"]["posten"][number];

const ART: Record<string, string> = { MIETE: "", LEER: "Leerstand (Vermieter)", SELBST: "Selbstnutzung (Vermieter)" };

export default async function HauskostenSeite({ params, searchParams }: PageProps<"/wohnobjekte/[id]/hauskosten">) {
  const { id } = await params;
  const sp = await searchParams;
  const akteur = await akteurFuerSeite();
  const objekt = await oder404(holeWohnobjekt(akteur, id));
  const [liste, rechte] = await Promise.all([oder404(listeHauskosten(akteur, { wohnobjektId: id })), rechteAmOrt(akteur, { wohnobjektId: id })]);
  const jahr = Number(sp.jahr) || liste[0]?.jahr || null;
  const gewaehlt = liste.find((h) => h.jahr === jahr) ?? null;
  const stand = gewaehlt ? await holeHauskostenStand(akteur, gewaehlt.id) : null;
  const schreiben = rechte.schreiben;
  const anlegen = schreiben ? (
    <FormularDialog
      knopf="Hauskosten anlegen"
      knopfVariante="primaer"
      icon="plus"
      titel="Hauskosten für ein Jahr anlegen"
      aktion={legeHauskostenAnAktion}
      felder={[{ name: "jahr", beschriftung: "Jahr", typ: "zahl", pflicht: true, hinweis: "Zeitraum: Kalenderjahr" }]}
      werte={{ jahr: String(heute().getUTCFullYear() - 1) }}
      versteckt={{ wohnobjektId: id }}
      absenden="Anlegen"
    />
  ) : null;
  // Pakete „sperre2“/„sperre3“: Was in einer versendeten Abrechnung steckt, ist fest (Knöpfe erklären Grund und Weg); neue
  // Posten gehen, mit Hinweis, wer den Anteil des schon abgerechneten Mieters trägt.
  const sperre = stand?.sperre ?? null;
  const nachtrag = stand?.nachtrag ?? undefined;
  // Pakete „kaution2“ und „nacharbeit3“: schon abgerechnete Einheiten nur mit Begründung ausnehmen – bei vorhandenen Posten
  // nicht, wenn sie schon bisher ohne Begründung ausgenommen sind.
  const ohneAnteil = (p: HauspostenZeile) => ausgenommeneEinheiten(stand?.einheiten ?? [], postenBeteiligung(p));
  const einheiten = (p: HauspostenZeile | null) => {
    const bisher = new Set(p && !p.ausnahmeBegruendung ? ohneAnteil(p).map((e) => e.id) : []);
    return stand?.einheiten.map((e) => ({ id: e.id, bezeichnung: e.bezeichnung, art: e.art, fest: stand.festeEinheiten.includes(e.id) && !bisher.has(e.id) })) ?? [];
  };
  const versteckt: Record<string, string> = stand ? { id: stand.h.id, baseVersion: String(stand.h.version) } : {};

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Wohnobjekte", href: "/wohnobjekte" }, { text: objekt.name, href: `/wohnobjekte/${id}` }, { text: "Hauskosten" }]} />}
        titel="Hauskosten"
        erklaerung="Kosten des ganzen Hauses je Jahr; daraus entstehen die Nebenkostenabrechnungen aller Mieter. Heizkosten eines Hauses verteilt die App nicht selbst (Messdienst)."
        aktionen={anlegen}
      />
      {objekt.weg && <Meldung ton="hinweis" className="mb-4">Dieses Wohnobjekt hat eine WEG; dort ist die Hausgeldabrechnung je Einheit die Grundlage.</Meldung>}
      {liste.length > 0 && (
        <nav data-druck-auswahl aria-label="Jahre" className="mb-4 flex flex-wrap gap-1.5">
          {liste.map((h) => (
            <Link
              key={h.id}
              href={`/wohnobjekte/${id}/hauskosten?jahr=${h.jahr}`}
              aria-current={h.jahr === jahr ? "true" : undefined}
              className={cn("rounded-full border px-2.5 py-1 text-xs font-medium", h.jahr === jahr ? "border-akzent bg-akzent-weich text-akzent-weich-text" : "border-rand text-gedaempft")}
            >
              {h.jahr}
            </Link>
          ))}
        </nav>
      )}
      {!stand ? (
        <LeererZustand icon={Calculator} titel="Noch keine Hauskosten" text="Kosten des Hauses für ein Jahr erfassen, dann die Abrechnungen erzeugen." aktion={anlegen} />
      ) : (
        <div className="flex flex-col gap-6">
          {sperre && (
            <Meldung ton="hinweis">
              {sperre.meldung}{" "}
              {sperre.abrechnungen.map((x, i) => (
                <span key={x.href}>
                  {i > 0 && ", "}
                  <Verweis imText href={x.href}>{x.text}</Verweis>
                </span>
              ))}
            </Meldung>
          )}
          {stand.nachtrag && <Meldung ton="hinweis">{stand.nachtrag}</Meldung>}
          {stand.hinweise.map((t) => (
            <Meldung key={t}>{t}</Meldung>
          ))}
          <div className="spalten-liste">
          <Karte>
            <KarteKopf
              titel={`Posten ${stand.h.jahr}`}
              beschreibung={`${formatiereDatum(stand.zeitraum.von)} – ${formatiereDatum(stand.zeitraum.bis)} · Summe ${euroText(stand.h.posten.reduce((s, p) => s + p.betragCent, 0))}`}
              aktionen={
                schreiben && (
                  <>
                    <HauspostenDialog adresse="hauskosten-neu" knopf="Posten hinzufügen" icon="plus" titel="Posten der Hauskosten" beschreibung={nachtrag} aktion={setzeHauspostenAktion} einheiten={einheiten(null)} start={[]} werte={{ umlageschluessel: "WOHNFLAECHE" }} versteckt={versteckt} absenden="Hinzufügen" />
                    {rechte.verwalten && sperre && <GesperrtKnopf knopf="Hauskosten löschen" nurIcon variante="geist" titel="Hauskosten lassen sich nicht löschen" meldung={sperre.meldung} />}
                    {rechte.verwalten && !sperre && <LoeschenDialog aktion={loescheHauskostenAktion} id={stand.h.id} was="Hauskosten" nurIcon text="Die Hauskosten dieses Jahres werden gelöscht; erzeugte Abrechnungen bleiben (ohne Herkunft)." />}
                  </>
                )
              }
            />
            <KarteInhalt className="flex flex-col gap-3">
              {stand.h.posten.length === 0 && <p className="text-sm text-gedaempft">Noch keine Posten.</p>}
              {stand.h.posten.map((p) => {
                const v = stand.verteilung[p.id];
                const postenSperre = sperre?.posten[p.id];
                const einzel = (p.einzelbetraege as Record<string, number> | null) ?? {};
                return (
                  <details key={p.id} className="rounded-lg border border-rand p-3">
                    <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0">
                        <span className="font-medium">{p.bezeichnung}</span>
                        <span className="block text-xs text-gedaempft">
                          {kostenartText(p.kostenart)} · {SCHLUESSEL_TEXT[p.umlageschluessel as Umlageschluessel]}
                          {p.buchungId && " · aus Buchung"}
                          {!v?.ok && " · nicht verteilt"}
                          {p.ausnahmeBegruendung && " · Ausnahme mit Begründung"}
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums">{euroText(p.betragCent)}</span>
                    </summary>
                    {v?.ok && (
                      <ul className="mt-2 flex flex-col divide-y divide-rand text-sm">
                        {v.zeilen.map((z) => (
                          <li key={`${z.einheitId}-${z.periode.von.toISOString()}`} className="flex flex-wrap justify-between gap-2 py-1">
                            <span>
                              {stand.einheiten.find((e) => e.id === z.einheitId)?.bezeichnung} · {formatiereDatum(z.periode.von)} – {formatiereDatum(z.periode.bis)}
                              {ART[z.periode.art] && <Abzeichen className="ml-2">{ART[z.periode.art]}</Abzeichen>}
                            </span>
                            <span className="tabular-nums">{euroText(z.betragCent)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {stand.stichtage
                      .filter((f) => f.postenId === p.id)
                      .map((f) => (
                        <StichtagHinweis key={f.regel} fund={f} betragCent={p.betragCent} aktion={schreiben ? entscheideHauspostenStichtagAktion : undefined} versteckt={versteckt} nurBestaetigen className="mt-2" />
                      ))}
                    {p.ausnahmeBegruendung && (
                      <p className="mt-2 text-sm break-words" data-ausnahme>
                        <span className="text-gedaempft">Ohne Anteil: {ohneAnteil(p).map((e) => e.bezeichnung).join(", ")} – </span>
                        {p.ausnahmeBegruendung}
                      </p>
                    )}
                    {schreiben && postenSperre && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        <GesperrtKnopf knopf="Posten ändern" variante="geist" titel="Posten lässt sich nicht ändern" meldung={postenSperre} />
                        {/* Paket „kuendigung“: Die Begründung ist auch an einem festen Posten frei (Zahlen ändern sich nicht). */}
                        {p.ausnahmeBegruendung && (
                          <FormularDialog
                            knopf="Begründung ändern"
                            icon="stift"
                            knopfVariante="geist"
                            titel="Begründung der Ausnahme ändern"
                            beschreibung={`Ohne Anteil: ${ohneAnteil(p).map((e) => e.bezeichnung).join(", ")}. Der Posten selbst bleibt fest. Löschen lässt sich die Begründung nicht, solange die Einheit ausgenommen ist.`}
                            aktion={setzeAusnahmeBegruendungAktion}
                            felder={[{ name: "ausnahmeBegruendung", beschriftung: "Begründung der Ausnahme", typ: "textbereich", pflicht: true, breit: true, hinweis: `${BEGRUENDUNG_MIN} bis ${BEGRUENDUNG_MAX} Zeichen` }]}
                            werte={{ ausnahmeBegruendung: p.ausnahmeBegruendung }}
                            versteckt={{ ...versteckt, postenId: p.id }}
                          />
                        )}
                      </div>
                    )}
                    {schreiben && !postenSperre && (
                      <div className="mt-2 flex gap-1">
                        <HauspostenDialog
                          adresse={formularName("hauskosten", p.id)}
                          knopf="Posten ändern"
                          icon="stift"
                          knopfVariante="geist"
                          titel="Posten ändern"
                          beschreibung={nachtrag}
                          aktion={setzeHauspostenAktion}
                          einheiten={einheiten(p)}
                          start={p.einheitIds}
                          begruendung={p.ausnahmeBegruendung ?? undefined}
                          werte={{
                            bezeichnung: p.bezeichnung,
                            kostenart: String(p.kostenart),
                            umlageschluessel: p.umlageschluessel,
                            betrag: centZuEingabe(p.betragCent),
                            zaehlerArt: p.zaehlerArt ?? "",
                            ...Object.fromEntries(stand.einheiten.map((e) => [`einzel_${e.id}`, centZuEingabe(einzel[e.id] ?? null)])),
                          }}
                          versteckt={{ ...versteckt, postenId: p.id }}
                        />
                        <LoeschenDialog aktion={entferneHauspostenAktion} id={p.id} versteckt={{ hauskostenId: stand.h.id, baseVersion: String(stand.h.version) }} was="Posten" art="entfernen" />
                      </div>
                    )}
                  </details>
                );
              })}
            </KarteInhalt>
          </Karte>

          {schreiben && stand.buchungen.length > 0 && (
            <Karte>
              <KarteKopf titel="Ausgaben des Jahres am Objekt" beschreibung="Vorschläge aus den Buchungen (ohne Instandhaltung, Verwaltung, Zinsen, Tilgung); Schlüssel zunächst Wohnfläche." />
              <KarteInhalt>
                <KostenAuswahl
                  zeilen={stand.buchungen.map((b) => ({
                    id: b.id,
                    liste: "buchungen",
                    titel: b.bezeichnung,
                    unter: `Buchung ${formatiereDatum(b.datum)} · ${KATEGORIE_BEZEICHNUNG[b.kategorie as BuchungsKategorie]}`,
                    betrag: euroText(b.betragCent),
                    anteil: null,
                    kostenart: b.kostenart,
                    verknuepfen: false,
                  }))}
                  aktion={uebernimmHauskostenBuchungenAktion}
                  versteckt={versteckt}
                />
              </KarteInhalt>
            </Karte>
          )}

          <section aria-labelledby="abrechnungen-titel">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 id="abrechnungen-titel" className="text-base font-semibold tracking-tight">
                Abrechnungen der Mieter
              </h2>
              {schreiben && (
                <FormularDialog
                  knopf="Abrechnungen erzeugen bzw. aktualisieren"
                  knopfVariante="primaer"
                  titel="Abrechnungen erzeugen?"
                  beschreibung="Für jedes Mietverhältnis im Zeitraum entsteht ein Entwurf bzw. ein Entwurf wird aus den Hauskosten neu gerechnet. Versendete Abrechnungen bleiben unverändert; weichen sie ab, steht es dabei."
                  aktion={erzeugeAbrechnungenAktion}
                  felder={[]}
                  versteckt={{ id: stand.h.id }}
                  absenden="Erzeugen"
                  rueckmeldung="Erzeugt"
                />
              )}
            </div>
            <Tabelle karten>
              <TabellenKopf>
                <tr>
                  <KopfZelle>Einheit</KopfZelle>
                  <KopfZelle>Mieter</KopfZelle>
                  <KopfZelle>Abrechnung</KopfZelle>
                </tr>
              </TabellenKopf>
              <TabellenRumpf>
                {stand.abrechnungen.map((a) => (
                  <Zeile key={a.mietverhaeltnisId}>
                    <Zelle>{a.einheit}</Zelle>
                    <Zelle className={KARTE_UNTEN}>{a.mieter.join(", ")}</Zelle>
                    <Zelle>
                      {a.abrechnung ? (
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <Verweis imText href={`/abrechnungen/${a.abrechnung.id}/nebenkosten?schritt=verteilung`}>{STATUS[a.abrechnung.status].text}</Verweis>
                          {a.abweichend > 0 && <Abzeichen ton="warnung">weicht ab</Abzeichen>}
                        </span>
                      ) : (
                        <span className="text-gedaempft">noch keine</span>
                      )}
                    </Zelle>
                  </Zeile>
                ))}
              </TabellenRumpf>
            </Tabelle>
          </section>
          </div>
        </div>
      )}
    </>
  );
}
