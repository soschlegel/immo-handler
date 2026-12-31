// Prüfliste des Kontoabgleichs (Paket „konto“): offene Umsätze als Karten (am Handy bedienbar), gruppiert nach Art
// des Vorschlags, je Umsatz Vorschlag mit Begründung und die Aktionen „Buchen“, „Mit vorhandener Buchung
// verknüpfen“, „Andere Zuordnung wählen“, „Nicht buchen“; je Gruppe gesammeltes Buchen. Server-Komponente.
// Paket „aufteilen“: „Auf mehrere Einheiten aufteilen“ (nicht bei Miete, Darlehen und Kaution) und die Zeilen einer
// gemerkten Aufteilung.

import type { OrtsOption } from "@/lib/orts-optionen";
import { ArrowLeftRight } from "lucide-react";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { FormularLink } from "@/components/formular/formular-link";
import { formularName, formularSeite } from "@/lib/formular/adresse";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte } from "@/components/ui/karte";
import { Klapptext } from "@/components/ui/klapptext";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Verweis } from "@/components/ui/verweis";
import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { anteilVorschlag } from "@/lib/kontoabgleich/anteile";
import { BEFUND_KURZ, befundText, erkanntText, grundText } from "@/lib/kontoabgleich/texte";
import { VORSCHLAG_ART_TEXT, type Vorschlag, type VorschlagArt } from "@/lib/kontoabgleich/typen";
import type { ZielAnzeige } from "@/server/kontoabgleich/anzeige";
import { bucheAktion, bucheAndersAktion, bucheGesammeltAktion, restschuldAktion, uebergeheAktion, verknuepfeAktion } from "@/app/(app)/kontoabgleich/aktionen";
import { AUFTEIL_REGEL_TEXT, istAufteilbar, monatVon } from "@/lib/kontoabgleich/aufteilung";
import type { AufteilenProps } from "./aufteilen-formular";
import { andereZuordnungFelder, MERKEN_FELD, SONDERUMLAGE_KATEGORIE, TROTZDEM_FELD, UEBERGEHEN_FELDER } from "./felder";

export interface PruefUmsatz {
  id: string;
  datum: Date;
  betragCent: number;
  gegenseite: string | null;
  verwendungszweck: string | null;
  ibanMaske: string | null;
  vorschlag: Vorschlag;
  ziele: ZielAnzeige;
}

/** Hat der Vorschlag alles, was das Buchen braucht? */
export function buchbar(v: Vorschlag): boolean {
  const z = v.ziel;
  switch (v.art) {
    case "MIETE":
    case "NK_ABRECHNUNG":
    case "KAUTION":
      return !!z.mietverhaeltnisId;
    case "MIETE_MIT_NACHZAHLUNG":
      return !!z.mietverhaeltnisId && z.mieteCent !== undefined && z.nachzahlungCent !== undefined;
    case "DARLEHEN":
      return !!z.darlehenId && z.zinsCent !== undefined && z.tilgungCent !== undefined;
    case "HAUSGELD":
    case "SONDERUMLAGE":
    case "WEG_ERGEBNIS":
    case "GRUNDSTEUER":
      return !!z.wohnungId;
    case "BUCHUNG":
      return !!z.kategorie && (!!z.wohnungId || !!z.wohnobjektId);
    default:
      return false;
  }
}

const REIHENFOLGE: VorschlagArt[] = ["MIETE", "MIETE_MIT_NACHZAHLUNG", "NK_ABRECHNUNG", "DARLEHEN", "HAUSGELD", "SONDERUMLAGE", "WEG_ERGEBNIS", "GRUNDSTEUER", "AUFTEILUNG", "KAUTION", "KAUTION_WEITERLEITUNG", "BUCHUNG", "OHNE_BEZUG", "UNBEKANNT"];

/**
 * Paket „aufteilen“: Aufteilen gibt es nicht für Mietzahlungen und Nebenkostenabrechnung (das Mietkonto verteilt je
 * Mietverhältnis), nicht für Darlehensraten (ein Darlehen, Restschuld) und nicht für Kaution.
 */
export const AUFTEILBAR: VorschlagArt[] = ["HAUSGELD", "SONDERUMLAGE", "WEG_ERGEBNIS", "GRUNDSTEUER", "AUFTEILUNG", "BUCHUNG", "OHNE_BEZUG", "UNBEKANNT"];

/** Vorbelegung der Formularseite „Aufteilen“ aus dem Vorschlag. */
export function aufteilProps(u: PruefUmsatz): Omit<AufteilenProps, "orte"> {
  const v = u.vorschlag;
  const z = v.ziel;
  const a = v.aufteilung;
  const jahr = z.jahr ?? u.datum.getUTCFullYear();
  const kategorie = a
    ? a.kategorie
    : v.art === "GRUNDSTEUER"
      ? "GRUNDSTEUER"
      : v.art === "HAUSGELD" || v.art === "WEG_ERGEBNIS"
        ? "HAUSGELD"
        : v.art === "SONDERUMLAGE"
          ? (z.kategorie ?? "INSTANDHALTUNG")
          : istAufteilbar(z.kategorie)
            ? z.kategorie
            : "SONSTIGE";
  const ort = (o: { wohnungId?: string; wohnobjektId?: string }) => (o.wohnungId ? `wohnung:${o.wohnungId}` : o.wohnobjektId ? `wohnobjekt:${o.wohnobjektId}` : "");
  const zeilen = a?.zeilen
    ? a.zeilen.map((x) => ({ ort: ort(x), cent: x.betragCent }))
    : a?.orte?.length
      ? a.orte.map((x) => ({ ort: ort(x), cent: null }))
      : z.wohnungId
        ? [{ ort: `wohnung:${z.wohnungId}`, cent: null }]
        : [];
  return {
    umsatz: { id: u.id, betragCent: u.betragCent, jahr, monat: monatVon(u.datum), text: `${formatiereDatum(u.datum)} · ${euroText(u.betragCent)}` },
    kategorie,
    zeilen,
    regel: a?.regel,
    schluessel: z.kassenzeichen ?? z.vertragsnummer ?? "",
    ibanBekannt: !!u.ibanMaske,
    schonGemerkt: !!a?.zuordnungId,
    // Paket „konto3“: von selbst erkannte gemeinsame Lastschrift (nicht gemerkt; „Aufteilung merken“ wird angeboten)
    vorbelegung: a?.zeilen && a.erkannt
      ? `Vorschlag: ${erkanntText(v.gruende.find((g) => g.code === "aufteilung_erkannt") ?? { code: "aufteilung_erkannt" }, (u.ziele.zeilen ?? []).map((z) => z.ort.text))}`
      : a?.zeilen && a.regel
        ? `Vorschlag aus der gemerkten Aufteilung (${AUFTEIL_REGEL_TEXT[a.regel]}) – bitte prüfen.`
        : undefined,
  };
}

function zahlen(v: Vorschlag): string[] {
  const z = v.ziel;
  const e = (c: number | undefined) => (c === undefined ? "" : euroText(c));
  const aus: string[] = [];
  if (z.zinsCent !== undefined && z.tilgungCent !== undefined) aus.push(`Zins ${e(z.zinsCent)}, Tilgung ${e(z.tilgungCent)}`);
  if (z.saldoCent !== undefined) aus.push(`neuer Saldo ${e(z.saldoCent)}`);
  if (z.ruecklageCent !== undefined && v.art === "HAUSGELD") aus.push(`davon Rücklage ${e(z.ruecklageCent)} (vorläufige Zuführung)`);
  if (z.mieteCent !== undefined && z.nachzahlungCent !== undefined) aus.push(`Miete ${e(z.mieteCent)} + Nachzahlung ${e(z.nachzahlungCent)}`);
  return aus;
}

function ZielZeile({ ziele }: { ziele: ZielAnzeige }) {
  const verweise = [ziele.mietverhaeltnis, ziele.darlehen, ziele.mietverhaeltnis ? undefined : ziele.wohnung, ziele.wohnobjekt, ziele.abrechnung].filter((x) => !!x);
  if (verweise.length === 0) return <span className="text-gedaempft">Ziel noch nicht gewählt</span>;
  return (
    <>
      {verweise.map((x, i) => (
        <span key={x!.id}>
          {i > 0 && " · "}
          <Verweis imText href={x!.href}>{x!.text}</Verweis>
        </span>
      ))}
    </>
  );
}

function UmsatzKarte({ u, auswahl, schreiben, herkunft }: { u: PruefUmsatz; auswahl: Auswahl; schreiben: boolean; herkunft?: string }) {
  const v = u.vorschlag;
  const eingang = u.betragCent > 0;
  // Paket „abgleich“: Ein Klick genügt, wenn die vorhandenen Buchungen den Umsatz ganz decken und der Ort feststeht (oder nur
  // eine Buchung in Frage kommt); sonst wählt der Mensch auf der Seite „Mit Buchungen verknüpfen“.
  const plan = u.ziele.vorhandene.length > 0 ? anteilVorschlag(u.betragCent, v, u.ziele.vorhandene) : null;
  const direkt = plan !== null && plan.ungedecktCent === 0 && (!v.ortUnsicher || u.ziele.vorhandene.length === 1);
  const mehrereOrte = new Set(u.ziele.vorhandene.map((b) => b.ort)).size > 1;
  const merkbar = v.art !== "UNBEKANNT" && v.art !== "OHNE_BEZUG" && v.art !== "BUCHUNG" && v.art !== "AUFTEILUNG";
  return (
    <Karte className="p-4" data-umsatz={u.id} data-eintrag>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
          <span className="text-sm text-gedaempft tabular-nums">{formatiereDatum(u.datum)}</span>
          <span className="truncate font-medium">{u.gegenseite ?? "Angaben aus der Datei gelöscht"}</span>
          {u.ibanMaske && <span className="text-xs text-gedaempft">IBAN {u.ibanMaske}</span>}
        </div>
        <span className={eingang ? "font-semibold text-erfolg tabular-nums" : "font-semibold tabular-nums"}>{euroText(u.betragCent)}</span>
      </div>
      {u.verwendungszweck && <Klapptext text={u.verwendungszweck} className="mt-1 text-sm text-gedaempft" />}
      <div className="mt-3 rounded-lg bg-flaeche-2 px-3 py-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Abzeichen ton={v.art === "UNBEKANNT" || v.art === "OHNE_BEZUG" || v.art === "KAUTION_WEITERLEITUNG" ? "neutral" : v.art === "KAUTION" ? "warnung" : "akzent"}>{VORSCHLAG_ART_TEXT[v.art]}</Abzeichen>
          {v.befund && (
            <Abzeichen ton="warnung" data-befund={v.befund}>
              {BEFUND_KURZ[v.befund]}
            </Abzeichen>
          )}
          {!u.ziele.zeilen && <ZielZeile ziele={u.ziele} />}
        </div>
        {zahlen(v).length > 0 && <p className="mt-1 tabular-nums">{zahlen(v).join(" · ")}</p>}
        {v.befund && (
          <p className="mt-1 font-medium text-warnung" data-befund-text>
            {befundText(v.befund, u.ziele.vorhandene)}
          </p>
        )}
        {u.ziele.vorhandene.length > 0 && (
          <p className="mt-1">
            {u.ziele.vorhandene.length === 1 ? "Vorhandene Buchung" : "Vorhandene Buchungen"}:{" "}
            {u.ziele.vorhandene.map((b, i) => (
              <span key={b.id}>
                {i > 0 && ", "}
                <Verweis imText href={b.href}>{formatiereDatum(b.datum)} {b.text} {euroText(b.betragCent)}</Verweis>
                {b.restCent !== b.betragCent && ` (noch ${euroText(b.restCent)} offen)`}
                {(v.ortUnsicher || mehrereOrte) && b.ort && ` · ${b.ort}`}
              </span>
            ))}
          </p>
        )}
        {u.ziele.zeilen && (
          <ul className="mt-2 flex flex-col gap-1" aria-label="Aufteilung" data-aufteilung-zeilen>
            {u.ziele.zeilen.map((zl, i) => (
              <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3">
                <Verweis href={zl.ort.href} className="min-w-0">{zl.ort.text}</Verweis>
                <span className="flex items-center gap-2 tabular-nums">
                  {zl.befund && (
                    <Abzeichen ton="warnung" data-befund={zl.befund}>
                      {BEFUND_KURZ[zl.befund]}
                    </Abzeichen>
                  )}
                  {zl.betragCent === null ? <span className="text-gedaempft">Betrag von Hand</span> : euroText(zl.betragCent)}
                </span>
              </li>
            ))}
          </ul>
        )}
        {v.gruende.length > 0 && (
          <ul className="mt-1 list-disc pl-5 text-xs text-gedaempft">
            {v.gruende.map((g, i) => (
              <li key={i}>{g.code === "aufteilung_erkannt" ? erkanntText(g, (u.ziele.zeilen ?? []).map((z) => z.ort.text)) : grundText(g)}</li>
            ))}
          </ul>
        )}
      </div>
      {schreiben && (
        <div className="mt-3 flex flex-wrap gap-2">
          {direkt && (
            <FormularDialog
              knopf="Verknüpfen"
              knopfVariante="primaer"
              titel={plan!.anteile.length === 1 ? "Mit vorhandener Buchung verknüpfen" : "Mit vorhandenen Buchungen verknüpfen"}
              beschreibung={
                <>
                  Der Umsatz gilt als erledigt; es wird nichts neu gebucht.
                  {plan!.anteile.map((a) => {
                    const b = u.ziele.vorhandene.find((x) => x.id === a.buchungId)!;
                    return (
                      <span key={a.buchungId} className="mt-2 block text-text tabular-nums" data-anteil={a.cent}>
                        <span className="font-medium">{euroText(a.cent)}</span> aus {b.text} vom {formatiereDatum(b.datum)}
                        <span className="block text-xs text-gedaempft">
                          {b.ort} · Buchung {euroText(b.betragCent)}, Rest danach {euroText(b.restCent - a.cent)}
                        </span>
                      </span>
                    );
                  })}
                </>
              }
              aktion={verknuepfeAktion}
              felder={merkbar ? [MERKEN_FELD] : []}
              werte={merkbar ? { merken: "ja" } : {}}
              versteckt={{ id: u.id, anteile: plan!.anteile.map((a) => `${a.buchungId}=${a.cent}`).join(",") }}
              absenden="Verknüpfen"
              rueckmeldung={false}
            />
          )}
          {v.art !== "KAUTION" && v.art !== "KAUTION_WEITERLEITUNG" && (
            <FormularLink href={formularSeite(`/kontoabgleich/umsatz/${u.id}/verknuepfen`, {}, herkunft)} variante={v.befund && !direkt ? "primaer" : undefined}>
              {direkt ? "Andere Buchungen wählen" : v.befund ? "Buchungen zum Verknüpfen wählen" : "Mit Buchung verknüpfen"}
            </FormularLink>
          )}
          {v.befund && v.art === "DARLEHEN" && v.ziel.darlehenId && v.ziel.saldoCent !== undefined && (
            <FormularDialog
              knopf="Nur Restschuld nachführen"
              titel="Nur Restschuld nachführen, nichts buchen"
              beschreibung={`Setzt die Restschuld des Darlehens auf ${euroText(v.ziel.saldoCent)} (wenn dieser Stand neuer ist) und erledigt den Umsatz ohne Buchung.`}
              aktion={restschuldAktion}
              felder={[]}
              versteckt={{ id: u.id }}
              absenden="Nachführen"
              rueckmeldung={false}
            />
          )}
          {buchbar(v) && (
            <FormularDialog
              knopf={v.befund ? "Trotzdem buchen" : "Buchen"}
              knopfVariante={u.ziele.vorhandene.length > 0 || v.befund ? "sekundaer" : "primaer"}
              titel={v.befund ? "Trotzdem buchen" : `${VORSCHLAG_ART_TEXT[v.art]} buchen`}
              beschreibung={
                v.art === "KAUTION"
                  ? `Erfasst eine ${u.betragCent > 0 ? "Einzahlung" : "Rückzahlung"} der Kaution am Mietverhältnis (keine Buchung, kein Mietkonto).`
                  : v.befund
                    ? `${befundText(v.befund, u.ziele.vorhandene)} Buchen legt eine weitere Buchung an. Nur nach Prüfung.`
                    : u.ziele.vorhandene.length > 0
                      ? "Achtung: Es gibt schon eine passende Buchung – Buchen legt eine weitere an."
                      : "Bucht den Umsatz wie vorgeschlagen."
              }
              aktion={bucheAktion}
              felder={[...(v.art === "SONDERUMLAGE" ? [SONDERUMLAGE_KATEGORIE] : []), MERKEN_FELD, ...(v.befund ? [TROTZDEM_FELD] : [])]}
              werte={{ merken: "ja", ...(v.art === "SONDERUMLAGE" ? { kategorie: v.ziel.kategorie ?? "INSTANDHALTUNG" } : {}) }}
              versteckt={{ id: u.id, ...(v.art === "SONDERUMLAGE" && v.ziel.wohnungId ? { wohnungId: v.ziel.wohnungId } : {}) }}
              absenden="Buchen"
            />
          )}
          {v.art === "AUFTEILUNG" && (
            <FormularLink href={formularSeite(`/kontoabgleich/umsatz/${u.id}/aufteilen`, {}, herkunft)} variante={v.befund ? undefined : "primaer"}>
              Aufteilung prüfen und buchen
            </FormularLink>
          )}
          {v.art !== "KAUTION_WEITERLEITUNG" && (
            <FormularDialog
              adresse={formularName("umsatz", u.id)}
              knopf="Andere Zuordnung wählen"
              titel="Andere Zuordnung wählen"
              beschreibung={`${formatiereDatum(u.datum)} · ${euroText(u.betragCent)}`}
              aktion={bucheAndersAktion}
              felder={andereZuordnungFelder({ ...auswahl, art: v.art })}
              werte={{
                art: v.art === "UNBEKANNT" || v.art === "OHNE_BEZUG" ? "BUCHUNG" : v.art === "AUFTEILUNG" ? (v.aufteilung?.kategorie === "GRUNDSTEUER" ? "GRUNDSTEUER" : "BUCHUNG") : v.art,
                mietverhaeltnisId: v.ziel.mietverhaeltnisId ?? "",
                darlehenId: v.ziel.darlehenId ?? "",
                ort: v.ziel.wohnungId ? `wohnung:${v.ziel.wohnungId}` : v.ziel.wohnobjektId ? `wohnobjekt:${v.ziel.wohnobjektId}` : "",
                kategorie: v.ziel.kategorie ?? "",
                zins: v.ziel.zinsCent !== undefined ? (v.ziel.zinsCent / 100).toFixed(2).replace(".", ",") : "",
                tilgung: v.ziel.tilgungCent !== undefined ? (v.ziel.tilgungCent / 100).toFixed(2).replace(".", ",") : "",
                nachzahlung: v.ziel.nachzahlungCent !== undefined ? (v.ziel.nachzahlungCent / 100).toFixed(2).replace(".", ",") : "",
                merken: "ja",
              }}
              versteckt={{ id: u.id }}
              absenden="Buchen"
            />
          )}
          {AUFTEILBAR.includes(v.art) && v.art !== "AUFTEILUNG" && (
            <FormularLink href={formularSeite(`/kontoabgleich/umsatz/${u.id}/aufteilen`, {}, herkunft)}>Auf mehrere Einheiten aufteilen</FormularLink>
          )}
          <FormularDialog
            knopf="Nicht buchen"
            knopfVariante="geist"
            titel="Nicht buchen"
            beschreibung="Für Umsätze ohne Bezug zur Vermietung (z. B. Zinsen der Bank, private Zahlungen). Gespeichert bleibt nur ein Fingerabdruck."
            aktion={uebergeheAktion}
            felder={UEBERGEHEN_FELDER}
            versteckt={{ id: u.id }}
            absenden="Nicht buchen"
            rueckmeldung={false}
          />
        </div>
      )}
    </Karte>
  );
}

export interface Auswahl {
  mvs: AuswahlOption[];
  darlehen: AuswahlOption[];
  orte: OrtsOption[];
}

export function Pruefliste({ umsaetze, auswahl, schreiben, herkunft }: { umsaetze: PruefUmsatz[]; auswahl: Auswahl; schreiben: boolean; /** Adresse der Liste (z. B. nur ein Import) für den Weg zurück */ herkunft?: string }) {
  if (umsaetze.length === 0) {
    return <LeererZustand icon={ArrowLeftRight} kompakt titel="Nichts zu prüfen." text="Neue Umsätze kommen mit dem nächsten Kontoauszug." />;
  }
  const gruppen = REIHENFOLGE.map((art) => ({ art, liste: umsaetze.filter((u) => u.vorschlag.art === art) })).filter((g) => g.liste.length > 0);
  return (
    <div className="flex flex-col gap-6">
      {gruppen.map((g) => {
        // Paket „konto2“: „möglicherweise schon gebucht“, „Jahresbetrag“ und „Doppelzahlung?“ nie gesammelt
        const sammel = g.liste.filter((u) => buchbar(u.vorschlag) && u.ziele.vorhandene.length === 0 && !u.vorschlag.befund);
        return (
          <section key={g.art} aria-labelledby={`gruppe-${g.art}`} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 id={`gruppe-${g.art}`} className="text-sm font-semibold">
                {VORSCHLAG_ART_TEXT[g.art]} ({g.liste.length})
              </h3>
              {schreiben && sammel.length > 1 && (
                <FormularDialog
                  knopf={`Alle ${sammel.length} buchen`}
                  titel={`${sammel.length} Vorschläge „${VORSCHLAG_ART_TEXT[g.art]}“ buchen`}
                  beschreibung="Bucht jeden dieser Vorschläge wie angezeigt (ohne die mit vorhandener Buchung)."
                  aktion={bucheGesammeltAktion}
                  felder={[MERKEN_FELD]}
                  werte={{ merken: "ja" }}
                  versteckt={{ ids: sammel.map((u) => u.id).join(",") }}
                  absenden="Buchen"
                  rueckmeldung={false}
                />
              )}
            </div>
            {g.liste.map((u) => (
              <UmsatzKarte key={u.id} u={u} auswahl={auswahl} schreiben={schreiben} herkunft={herkunft} />
            ))}
          </section>
        );
      })}
    </div>
  );
}
