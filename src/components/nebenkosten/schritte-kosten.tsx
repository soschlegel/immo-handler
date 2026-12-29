// Schritte „Zeitraum“, „Kosten“ und „Verteilung“ des geführten Wegs (Paket „nebenkosten“). Server-Komponenten; die
// Formulare sind Client-Komponenten (FormularDialog, KostenAuswahl) mit einfachen Werten.

import Link from "next/link";
import type { ReactNode } from "react";
import { aktualisiereNebenkostenAktion, entscheideCo2Aktion, entscheideStichtagAktion, entferneNebenkostenPostenAktion, setzeNebenkostenPostenAktion, uebernimmKostenAktion } from "@/app/(app)/abrechnungen/nebenkosten-aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { buttonKlassen } from "@/components/ui/button";
import { formularName, formularSeite } from "@/lib/formular/adresse";
import { GesperrtKnopf } from "@/components/formular/gesperrt-knopf";
import { Gruppe, Wert } from "@/components/kaufrechner/ergebnis-bausteine";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { formatiereDatum } from "@/lib/datum";
import { centZuEingabe, euroText } from "@/lib/geld";
import { kostenartText } from "@/lib/nebenkosten/kostenarten";
import { KATEGORIE_BEZEICHNUNG, type BuchungsKategorie } from "@/lib/finanzen";
import { objektAbschnittHref } from "@/lib/objekt-reiter";
import type { NebenkostenStand } from "@/server/dienste/nebenkosten";
import { FALL_TEXT } from "@/server/dienste/nebenkosten-kontext";
import { NEBENKOSTEN_POSTEN_FELDER, postenFelder } from "./felder";
import { Co2Hinweis } from "./co2-hinweis";
import { StichtagHinweis } from "./stichtag-hinweis";
import { KostenAuswahl, type KostenZeile } from "./kosten-auswahl";

/** `gesperrt`: Grund und Weg an einer versendeten Abrechnung (Paket „sperre2“), nur für Personen mit Schreibrecht */
type Props = { s: NebenkostenStand; schreiben: boolean; gesperrt?: string };
const versteckt = (s: NebenkostenStand) => ({ id: s.abrechnung.id, baseVersion: String(s.abrechnung.version) });
const PERIODE: Record<string, string> = { MIETE: "Mietverhältnis", LEER: "Leerstand (trägt der Vermieter)", SELBST: "Selbstnutzung (trägt der Vermieter)" };

/**
 * Knöpfe eines Schritts (Paket „breitbild2“): in allen Schritten oben links unter der Schrittleiste. Unter dem Inhalt
 * stünden sie je nach Länge der Listen an einer anderen Stelle.
 */
export function SchrittKnoepfe({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-wrap gap-2">{children}</div>;
}

/** Knopf zu dem Ort, an dem sich der Hinweis erledigt (Paket „wegweiser“); null = keiner. */
function wegZu(kennung: string, s: NebenkostenStand, hauskosten: boolean): { text: string; href: string } | null {
  const weg = `/abrechnungen/${s.abrechnung.id}/nebenkosten`;
  const fehlt = (k: string) => s.hinweise.some((h) => h.kennung === k);
  if (kennung === "HAUSKOSTEN_FEHLEN") return hauskosten ? { text: "Hauskosten eintragen", href: `/wohnobjekte/${s.wohnung.wohnobjekt.id}/hauskosten?jahr=${s.abrechnung.jahr}` } : null;
  if (kennung === "HAUSGELDABRECHNUNG_FEHLT") return { text: "Hausgeldabrechnung anlegen", href: formularSeite("/abrechnungen/neu", { wohnung: s.wohnung.id }, `${weg}?schritt=kosten`) };
  if (kennung !== "OHNE_KOSTEN" || fehlt("HAUSKOSTEN_FEHLEN")) return null;
  if (s.fall === "MEHRPARTEIEN" && hauskosten) return { text: "Hauskosten öffnen", href: `/wohnobjekte/${s.wohnung.wohnobjekt.id}/hauskosten?jahr=${s.abrechnung.jahr}` };
  return { text: "Kosten eintragen", href: `${weg}?schritt=kosten` };
}

/** `hauskosten`: Die Person darf die Hauskosten am Wohnobjekt öffnen. */
export function Hinweise({ s, schreiben, hauskosten }: { s: NebenkostenStand; schreiben: boolean; hauskosten: boolean }) {
  if (s.hinweise.length === 0) return null;
  return (
    <div className="flex flex-col gap-2" aria-label="Hinweise">
      {s.hinweise.map((h) => {
        const ziel = schreiben ? wegZu(h.kennung, s, hauskosten) : null;
        return (
          <Meldung key={h.text} ton={h.ton === "info" ? "hinweis" : "fehler"} className={h.ton === "warnung" ? "border-warnung/30 bg-warnung-weich text-warnung" : undefined}>
            {ziel ? (
              <div className="flex flex-col items-start gap-2">
                <span>{h.text}</span>
                <Link href={ziel.href} className={buttonKlassen("sekundaer", "klein")}>
                  {ziel.text}
                </Link>
              </div>
            ) : (
              h.text
            )}
          </Meldung>
        );
      })}
    </div>
  );
}

export function SchrittZeitraum({ s }: Props) {
  const z = s.kostenzeitraum;
  return (
    <div className="raster-breit tabellenbreite items-start">
      <Gruppe titel="Abrechnungszeitraum" annahme={`${FALL_TEXT[s.fall]}. Die Frist ist das Ende des Abrechnungszeitraums plus zwölf Monate (§ 556 Abs. 3 BGB).`}>
        <Wert name="Zeitraum der Kosten" wert={`${formatiereDatum(z.von)} – ${formatiereDatum(z.bis)}`} />
        <Wert name="Mietzeit darin" wert={s.mietzeit ? `${formatiereDatum(s.mietzeit.von)} – ${formatiereDatum(s.mietzeit.bis)} (${s.mietzeitTage} Tage)` : "–"} />
        <Wert name="Mieter" wert={s.mietverhaeltnis?.mieter.join(", ")} />
        <Wert name="Personen" wert={s.personen ?? "nicht angegeben"} erklaerung="für den Schlüssel „Personen“; änderbar unter Vorauszahlungen" />
        <Wert
          name="Abrechnen bis"
          wert={
            <span className="inline-flex items-center gap-2">
              {formatiereDatum(s.frist.frist)}
              <Abzeichen ton={s.frist.ampel === "gruen" ? "erfolg" : s.frist.ampel === "gelb" ? "warnung" : "fehler"}>
                {s.frist.tageBis >= 0 ? `noch ${s.frist.tageBis} Tage` : "abgelaufen"}
              </Abzeichen>
            </span>
          }
        />
      </Gruppe>
      <Gruppe titel="Zeiträume der Einheit" annahme="Kosten der Einheit werden auf alle Zeiträume zugleich geteilt; Leerstand und Selbstnutzung trägt der Vermieter.">
        {s.zeitraeume.map((p) => (
          <Wert
            key={`${p.art}-${p.von.toISOString()}`}
            name={
              <span>
                {p.art === "MIETE" ? p.mieter.join(", ") : PERIODE[p.art]}
                {p.mietverhaeltnisId === s.mietverhaeltnis?.id && <Abzeichen ton="akzent" className="ml-2">diese Abrechnung</Abzeichen>}
              </span>
            }
            wert={`${formatiereDatum(p.von)} – ${formatiereDatum(p.bis)} · ${p.tage} Tage`}
          />
        ))}
      </Gruppe>
    </div>
  );
}

export function SchrittKosten({ s, schreiben, gesperrt }: Props) {
  const zeilen: KostenZeile[] = [
    ...s.vorschlaege.grundlage.map((g) => ({
      id: g.id,
      liste: "grundlage" as const,
      titel: g.bezeichnung,
      unter: `Hausgeldabrechnung ${s.abrechnung.grundlage?.jahr ?? ""}`,
      betrag: euroText(g.betragCent),
      anteil: g.anteilCent === null ? null : euroText(g.anteilCent),
      kostenart: g.kostenart,
      verknuepfen: g.gleicherPostenId !== null,
    })),
    ...s.vorschlaege.buchungen.map((b) => ({
      id: b.id,
      liste: "buchungen" as const,
      titel: b.beschreibung || KATEGORIE_BEZEICHNUNG[b.kategorie as BuchungsKategorie],
      unter: `Buchung ${formatiereDatum(b.datum)} · ${KATEGORIE_BEZEICHNUNG[b.kategorie as BuchungsKategorie]}${b.wohnobjektId ? " (am Objekt)" : ""}`,
      betrag: euroText(b.betragCent),
      anteil: b.anteilCent === null ? null : euroText(b.anteilCent),
      kostenart: b.kostenart,
      verknuepfen: b.gleicherPostenId !== null,
    })),
  ];
  return (
    <>
      {gesperrt && (
        <SchrittKnoepfe>
          <GesperrtKnopf knopf="Eigenen Posten hinzufügen" titel="Posten lassen sich nicht ändern" meldung={gesperrt} />
        </SchrittKnoepfe>
      )}
      {schreiben && (
        <SchrittKnoepfe>
          <FormularDialog
            adresse="posten-neu"
            knopf="Eigenen Posten hinzufügen"
            icon="plus"
            titel="Posten mit Angaben"
            beschreibung="Betrag der Einheit = Gesamtbetrag × Anteil; der Teil des Mieters folgt aus der Aufteilung."
            aktion={setzeNebenkostenPostenAktion}
            felder={NEBENKOSTEN_POSTEN_FELDER}
            werte={{ umlageschluessel: "DIREKT" }}
            versteckt={versteckt(s)}
            absenden="Hinzufügen"
          />
        </SchrittKnoepfe>
      )}
      <div className="flex flex-col gap-6">
        {s.fall === "MEHRPARTEIEN" && (
          <Meldung ton="hinweis">
            Die Kosten des ganzen Hauses stehen in den{" "}
            <Verweis imText href={`/wohnobjekte/${s.wohnung.wohnobjekt.id}/hauskosten?jahr=${s.abrechnung.jahr}`}>Hauskosten {s.abrechnung.jahr}</Verweis>
            ; von dort entstehen die Posten aller Mieter. Hier kommen nur Kosten dazu, die allein diese Einheit betreffen.
          </Meldung>
        )}
        <Karte className={zeilen.length === 0 ? "hinweisbreite" : "tabellenbreite-weit"}>
          <KarteKopf
            titel="Vorgeschlagene Kosten"
            beschreibung="Umlagefähige Posten der Hausgeldabrechnung und Ausgaben des Zeitraums (ohne Instandhaltung, Verwaltung, Zinsen, Tilgung). Übernommen wird nur, was angekreuzt ist."
          />
          <KarteInhalt>
            {zeilen.length === 0 ? (
              <p className="text-sm text-gedaempft">Keine weiteren Kosten vorgeschlagen.</p>
            ) : schreiben ? (
              <KostenAuswahl zeilen={zeilen} aktion={uebernimmKostenAktion} versteckt={versteckt(s)} />
            ) : (
              <div className="flex flex-col items-start gap-3">
                <ul className="text-sm">{zeilen.map((z) => <li key={z.id}>{z.titel} · {z.betrag}</li>)}</ul>
                {gesperrt && <GesperrtKnopf knopf="Kosten übernehmen" titel="Kosten lassen sich nicht übernehmen" meldung={gesperrt} />}
              </div>
            )}
          </KarteInhalt>
        </Karte>
      </div>
    </>
  );
}

export function SchrittVerteilung({ s, schreiben, gesperrt }: Props) {
  const umlage = s.posten.filter((p) => p.umlagefaehig);
  const andere = s.posten.filter((p) => !p.umlagefaehig);
  return (
    <div className="tabellenbreite-weit flex flex-col gap-4">
      {s.abweichungen.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-warnung/30 bg-warnung-weich px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-warnung">
            Die Quellen haben sich geändert ({s.abweichungen.map((a) => `${a.bezeichnung}: ${a.bisherCent === null ? "neu" : euroText(a.bisherCent)} → ${euroText(a.neuCent)}`).join("; ")}).
          </p>
          {gesperrt && <GesperrtKnopf knopf="Verteilung aktualisieren" titel="Verteilung lässt sich nicht aktualisieren" meldung={gesperrt} />}
          {schreiben && (
            <FormularDialog knopf="Verteilung aktualisieren" titel="Verteilung aktualisieren?" beschreibung="Die Posten werden aus ihren Quellen neu gerechnet; Summen und Ergebnis danach neu." aktion={aktualisiereNebenkostenAktion} felder={[]} versteckt={versteckt(s)} absenden="Aktualisieren" />
          )}
        </div>
      )}
      {umlage.length === 0 && <p className="text-sm text-gedaempft">Noch keine umlagefähigen Posten.</p>}
      <ul className="@container flex flex-col gap-3" aria-label="Verteilung je Posten">
        {umlage.map((p) => (
          <li
            key={p.id}
            // Breit eine Zeile: Posten, Rechenweg, Betrag und Knöpfe; sonst der Rechenweg darunter.
            className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 rounded-xl border border-rand bg-flaeche p-4 shadow-karte @5xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_13rem]"
          >
            <div className="min-w-0">
              <p className="font-medium">{p.bezeichnung}</p>
              <p className="text-xs text-gedaempft">
                {[kostenartText(p.kostenart) || "ohne Kostenart", p.zeile?.schluessel, p.herkunft && `aus ${p.herkunft}`].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="flex items-center justify-end gap-1 @5xl:col-start-3 @5xl:row-start-1">
              <span className="text-base font-semibold tabular-nums">{euroText(p.betragCent)}</span>
              {gesperrt && <GesperrtKnopf knopf={`Posten „${p.bezeichnung}“ ändern`} nurIcon variante="geist" titel="Posten lassen sich nicht ändern" meldung={gesperrt} />}
              {schreiben && (
                <>
                  <FormularDialog
                    adresse={formularName("posten", p.id)}
                    knopf="Posten ändern"
                    nurIcon
                    icon="stift"
                    knopfVariante="geist"
                    titel="Posten ändern"
                    aktion={setzeNebenkostenPostenAktion}
                    felder={postenFelder(p.mengenEinheit)}
                    werte={{
                      bezeichnung: p.bezeichnung,
                      kostenart: p.kostenart ? String(p.kostenart) : "",
                      umlageschluessel: p.umlageschluessel ?? "DIREKT",
                      gesamtbetrag: centZuEingabe(p.gesamtbetragCent ?? p.betragCent),
                      anteilZaehler: p.anteilZaehler === null ? "" : String(p.anteilZaehler).replace(".", ","),
                      anteilNenner: p.anteilNenner === null ? "" : String(p.anteilNenner).replace(".", ","),
                      mengenEinheit: p.mengenEinheit ?? "",
                      // Nur eine bewusste Wahl; der Ersatz ohne Zählerstände darf sich nicht festschreiben.
                      aufteilung: p.aufteilungGewaehlt ?? "",
                    }}
                    versteckt={{ ...versteckt(s), postenId: p.id }}
                  />
                  <LoeschenDialog aktion={entferneNebenkostenPostenAktion} id={p.id} versteckt={{ abrechnungId: s.abrechnung.id, baseVersion: String(s.abrechnung.version) }} was="Posten" art="entfernen" nurIcon />
                </>
              )}
            </div>
            {p.zeile && (
              <p className="lesebreite col-span-2 mt-2 text-xs text-gedaempft @5xl:col-span-1 @5xl:col-start-2 @5xl:row-start-1 @5xl:mt-0.5">
                So gerechnet: {p.zeile.soGerechnet}
                {p.zeile.vermerk && <span className="mt-1 block text-warnung">Vermerk: {p.zeile.vermerk}</span>}
              </p>
            )}
            {/* Paket „stichtage“; an einer versendeten Abrechnung steht der Hinweis nur oben */}
            {!gesperrt &&
              p.stichtage.map((f) => (
                <StichtagHinweis key={f.regel} fund={f} betragCent={p.betragCent} vorschlag={f.vorschlag} aktion={schreiben ? entscheideStichtagAktion : undefined} versteckt={versteckt(s)} className="col-span-full mt-3" />
              ))}
            {/* Paket „co2angaben“: Entscheidung am ersten Heizposten, an den übrigen nur der Verweis */}
            {!gesperrt && s.co2 && s.co2.postenIds[0] === p.id && (
              <Co2Hinweis fund={s.co2} aktion={schreiben ? entscheideCo2Aktion : undefined} versteckt={versteckt(s)} bearbeitenHref={`/abrechnungen/${s.abrechnung.id}/bearbeiten`} className="col-span-full mt-3" />
            )}
            {!gesperrt && s.co2?.stand === "offen" && s.co2.postenIds.indexOf(p.id) > 0 && <p className="lesebreite col-span-full mt-2 text-xs text-warnung">{s.co2.kurz}, siehe Hinweis oben.</p>}
            {p.heizungHinweis && (
              <p className="lesebreite col-span-full mt-2 text-xs text-gedaempft">
                Kürzungsrecht bei den Heizkosten prüfen: siehe Hinweis oben und <Verweis imText href={objektAbschnittHref(s.wohnung.wohnobjekt.id, "verbrauchserfassung")}>Prüfpunkt am Wohnobjekt</Verweis>.
              </p>
            )}
          </li>
        ))}
      </ul>
      {andere.length > 0 && (
        <p className="text-xs text-gedaempft">
          Nicht umlagefähig (nicht im Schreiben): {andere.map((p) => `${p.bezeichnung} ${euroText(p.betragCent)}`).join(", ")}
        </p>
      )}
    </div>
  );
}
