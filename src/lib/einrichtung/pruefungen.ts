// Liste „Was noch fehlt“ (Paket „einstieg“): Registry der Prüfungen. Reine Funktionen über die gesammelt geladenen
// Angaben (./typen.ts); keine Abfragen. Neue Prüfungen als weiterer Eintrag in `PRUEFUNGEN` (ein Eintrag je Block).
//
// Abgrenzung: Hier stehen fehlende Angaben, keine Fristen und Termine (die stehen unter „Was steht an“,
// src/server/erinnerungen/). Kaufkandidaten zählen nicht (der Lader nimmt nur den Bestand), Sicht und Rechte gelten
// (der Lader filtert über sicht.ts; Betreiber, Eigentum und Automatik nur für Administratoren in der Web-Sitzung).
//
// Regeln (Stichtag `heute`; „laufend“ = Mietverhältnis mit Beginn ≤ heute und ohne Ende bzw. Ende ≥ heute):
//  1. betreiber: Es gibt keine Betreiber-Angaben (Vermieterangaben ohne Wohnobjekt). Nur Administratoren.
//  2. objekt-ohne-einheit: Wohnobjekt ohne jede Einheit.
//  3. wohnflaeche: Wohnung oder Haus ohne Wohnfläche (Stellplätze brauchen keine).
//  4. objekt-angaben: Wohnobjekt ohne Bundesland oder ohne Baujahr (empfohlen).
//  5. energieausweis: Wohnobjekt mit Wohnungen ohne Energieausweis-Angabe; Haus ohne Angabe an der Einheit, wenn auch
//     das Objekt keine hat. „Liegt noch nicht vor“ zählt als Angabe (empfohlen).
//  6. eigentum: Einheit mit laufendem Mietverhältnis, deren wirksame Anteile fehlen oder nicht 100 % ergeben (Anteile
//     setzen nur Administratoren, darum nur für sie).
//  7. mieter-email: laufendes Mietverhältnis, bei dem kein Mieter eine E-Mail-Adresse hat (empfohlen).
//  8. kaution: laufendes Mietverhältnis (nicht an einem Stellplatz) ohne Angabe zur Kaution; 0 € ist eine Angabe
//     (empfohlen).
//  9. personen: laufendes Mietverhältnis ohne Personenzahl in einem Objekt, dessen Neben- oder Hauskosten etwas nach
//     Personen verteilen.
// 10. mietkonto-alt: Mietverhältnis ohne „Konto geführt ab“, dessen Rückstand (nach der Schonfrist, laut Mietkonto)
//     seit mehr als zwölf Monaten besteht – meist der Scheinrückstand alter Mietverhältnisse, deren Zahlungen nie
//     erfasst wurden. Beispiel: Beginn 01.03.2019, keine Zahlungen gebucht, heute 22.12.2026 → Fund.
// 11. mietbuchungen-ohne-mv: Einnahmen Miete bzw. Nebenkosten-Vorauszahlung an einer Einheit ohne Mietverhältnis, deren
//     Datum in der Laufzeit eines Mietverhältnisses dieser Einheit liegt (dieselbe Regel wie der Knopf „Zuordnen“ in
//     src/server/dienste/mietkonto-zuordnen.ts); ein Fund je Mietverhältnis.
// 12. abschreibung: dieselbe Regel wie „Bitte prüfen“ im Steuer-Report (`pruefPunkte`, Art „afaFehlt“) für das
//     laufende Jahr: vermietet im Jahr, keine Reihe an Einheit oder Objekt, nicht „bewusst ohne“.
// 13. ruecklage: dieselbe Regel wie im Steuer-Report (`pruefPunkte` mit `ruecklageFuer`, Art „ruecklageUnbekannt“) für
//     das abgeschlossene Vorjahr: Hausgeld gebucht, aber weder Zuführung laut Hausgeld-Abrechnung noch Wirtschaftsplan.
// 14. zaehler: Wohnung oder Haus ohne eigenen Zähler (empfohlen).
// 15. zaehlerstand: eingebauter Zähler ohne Stand in den letzten zwölf Monaten (empfohlen).
// 16. texterkennung, ki, gmail: Automatik nicht eingerichtet (möglich, nicht nötig). Nur Administratoren.
// 18. kaution-eingang (Paket „kaution“): laufendes Mietverhältnis mit vereinbarter Kaution (> 0), aber ohne erfasste
//     Einzahlung, außer bei einer Bürgschaft (empfohlen).
// 19. kaution-buchungen (Paket „kaution“): Buchungen der Kategorie „Sonstige“ mit „Kaution“ in der Beschreibung – die
//     Kaution ist kein Mietertrag; nur ein Hinweis zum Prüfen, nichts wird umgebucht (empfohlen, ein Fund je Ort).
// 17. mitteilungen: Die Person hat auf keinem Gerät Mitteilungen eingeschaltet (empfohlen; entfällt, wenn die
//     Installation Mitteilungen ausgeschaltet hat).
// 18. kontoauszug (Paket „konto“): Die Person darf buchen, es gibt Einheiten im Bestand, aber sie hat noch keinen
//     Kontoauszug eingelesen (möglich, nicht nötig).
// 20. objekt-eigentuemer (Paket „einstieg2“): Wohnobjekt ohne eigene Eigentumsanteile, bei dem auch keine Einheit
//     wirksame Anteile hat – Schreiben nennen dann den Betreiber als Vermieter (empfohlen, nur Administratoren).
// 21. bankverbindung (Paket „einstieg2“): Einheit mit laufendem oder künftigem Mietverhältnis, für die Schreiben keine
//     IBAN finden (dieselbe Regel: Einheit, Wohnobjekt, Vermieter; `bankFuerSchreiben`) und darum „auf das Ihnen bekannte Konto“
//     schreiben. Ein Fund je zu behebender Stelle: je wirksamem Eigentümer ohne IBAN bzw. einmal für die
//     Betreiber-Angaben, mit der Zahl der betroffenen Einheiten (empfohlen, nur Administratoren).
// 23. mietvertrag-unterschrift (Paket „vertrag“): erzeugter Mietvertrag ohne vollständig unterschriebenes Exemplar –
//     dieselbe Regel wie „Was steht an“ (`unterschriftErinnerung`: ab 14 Tage nach dem Erzeugen, nicht beendet, nicht
//     abgeschaltet); liegt ein später abgelegtes Dokument „Mietvertrag“ am Mietverhältnis, lautet der Zusatz
//     „Unterschriebenes Exemplar verknüpfen?“ (empfohlen).
// 22. zugang-ohne-zuordnung (Paket „einstieg2“): Person mit eingeschränktem Zugriff ohne Eigentümer und ohne Freigabe –
//     sie sieht nichts und kann kein Wohnobjekt anlegen (nötig, nur Administratoren).
// 24. fernablesung (Paket „stichtage“): Objekt mit laufend vermieteter Wohnung oder mit umgelegten Heiz- bzw. Warmwasserkosten
//     (Kostenarten 4–6), dessen Prüfpunkt „Verbrauchserfassung fernablesbar?“ nicht mit „ja“ oder „nicht nötig“ beantwortet ist
//     (`fernablesungOffen`). Ein vermietetes Haus allein zählt nicht: ohne umgelegte Heizkosten gibt es nichts zu verteilen (empfohlen).

import { einheitAbschnittHref, einheitReiterHref } from "@/lib/einheit-reiter";
import { objektAbschnittHref, objektReiterHref } from "@/lib/objekt-reiter";
import { mvAbschnittHref, mvReiterHref, type MvAbschnitt } from "@/lib/mietverhaeltnis-reiter";
import { plusJahre } from "@/lib/datum";
import { GANZ } from "@/lib/eigentum";
import { pruefPunkte, type PruefWohnung } from "@/lib/steuer/pruefen";
import { ruecklageFuer, type RuecklageErgebnis } from "@/lib/steuer/ruecklage";
import { fernablesungZusatz } from "@/lib/nebenkosten/fernablesung";
import { ZAEHLER_ART_BEZEICHNUNG, type ZaehlerArt } from "@/lib/zaehler";
import { unterschriftErinnerung } from "@/lib/mietvertrag/unterschrift";
import type { EEinheit, EinrichtungsDaten, EMietverhaeltnis, Eintrag, Fund, Wichtigkeit } from "./typen";

export const BEREICHE = [
  // Ein Bereich je Zeile (Reihenfolge = Anzeige).
  { id: "betrieb", titel: "Betrieb" },
  { id: "bestand", titel: "Wohnobjekte und Einheiten" },
  { id: "eigentum", titel: "Eigentum" },
  { id: "vermietung", titel: "Mietverhältnisse" },
  { id: "mietkonto", titel: "Mietkonto" },
  { id: "steuer", titel: "Steuer" },
  { id: "zaehler", titel: "Zähler" },
  { id: "automatik", titel: "Automatik" },
  { id: "erinnerungen", titel: "Erinnerungen" },
] as const;

export type BereichId = (typeof BEREICHE)[number]["id"];

export interface Pruefung {
  id: string;
  bereich: BereichId;
  /** kurze Aussage, z. B. „Einheiten ohne Wohnfläche“ */
  titel: string;
  /** Aussage ohne Fund, z. B. „Wohnfläche bei allen Wohnungen und Häusern“ */
  erledigt: string;
  wichtigkeit: Wichtigkeit;
  /** Nutzen in einem Satz */
  nutzen: string;
  /** nur für Administratoren in der Web-Sitzung */
  nurVerwalten?: boolean;
  finde(d: EinrichtungsDaten): Eintrag[];
}

export const WICHTIGKEIT_TEXT: Record<Wichtigkeit, string> = { noetig: "nötig", empfohlen: "empfohlen", moeglich: "möglich" };

const laufend = (mv: Pick<EMietverhaeltnis, "beginn" | "ende">, heute: Date) =>
  mv.beginn.getTime() <= heute.getTime() && (mv.ende === null || mv.ende.getTime() >= heute.getTime());

const einheitTitel = (w: Pick<EEinheit, "objektName" | "bezeichnung">) => `${w.objektName} · ${w.bezeichnung}`;

function einheitEintrag(w: EEinheit, href = `/wohnungen/${w.id}`, zusatz?: string): Eintrag {
  return { art: "wohnung", id: w.id, titel: einheitTitel(w), href, wohnobjektId: w.wohnobjektId, ...(zusatz ? { zusatz } : {}) };
}

/** Mietverhältnisse mit ihrer Einheit (nur solche, deren Einheit geladen ist). */
function mitEinheit(d: EinrichtungsDaten): { mv: EMietverhaeltnis; w: EEinheit }[] {
  const einheit = new Map(d.einheiten.map((w) => [w.id, w]));
  return d.mietverhaeltnisse.flatMap((mv) => {
    const w = einheit.get(mv.wohnungId);
    return w ? [{ mv, w }] : [];
  });
}

function mvEintrag(mv: EMietverhaeltnis, w: EEinheit, abschnitt?: MvAbschnitt, zusatz?: string): Eintrag {
  const namen = mv.mieter.map((m) => m.name).join(", ");
  return {
    art: "mietverhaeltnis",
    id: mv.id,
    titel: `${einheitTitel(w)}${namen ? ` · ${namen}` : ""}`,
    href: abschnitt ? mvAbschnittHref(mv.id, abschnitt) : mvReiterHref(mv.id, "uebersicht"),
    wohnobjektId: w.wohnobjektId,
    ...(zusatz ? { zusatz } : {}),
  };
}

const einstellung = (id: string, titel: string, href: string): Eintrag => ({ art: "einstellung", id, titel, href, wohnobjektId: null });

const monat = new Intl.DateTimeFormat("de-DE", { month: "2-digit", year: "numeric", timeZone: "UTC" });

/** Steuer-Regeln über `pruefPunkte` (dieselbe Funktion wie der Steuer-Report). */
function steuerPunkte(d: EinrichtungsDaten, jahr: number, ruecklage: Map<string, RuecklageErgebnis>) {
  const jahrAnfang = Date.UTC(jahr, 0, 1);
  const jahrEnde = Date.UTC(jahr, 11, 31);
  const vermietet = new Set(
    d.mietverhaeltnisse.filter((m) => m.beginn.getTime() <= jahrEnde && (m.ende === null || m.ende.getTime() >= jahrAnfang)).map((m) => m.wohnungId),
  );
  const wohnungen: PruefWohnung[] = d.einheiten.map((w) => ({
    id: w.id,
    titel: einheitTitel(w),
    wohnobjektId: w.wohnobjektId,
    vermietetImJahr: vermietet.has(w.id),
    selbstnutzungen: w.selbstnutzungen,
    mietvergleich: null,
    ohneAbschreibung: w.ohneAbschreibung,
    version: w.version,
  }));
  return pruefPunkte({
    jahr,
    wohnungen,
    objekte: d.objekte.map((o) => ({ id: o.id, name: o.name })),
    abschreibungen: d.abschreibungen.filter((r) => r.beginn.getTime() <= jahrEnde),
    ruecklage,
    hausgeld: d.hausgeldAngaben,
    instandhaltung: [],
    verteilt: [],
    tilgung: [],
  });
}

export const PRUEFUNGEN: readonly Pruefung[] = [
  {
    id: "betreiber",
    bereich: "betrieb",
    titel: "Betreiber-Angaben fehlen",
    erledigt: "Betreiber-Angaben eingetragen",
    wichtigkeit: "noetig",
    nutzen: "Ohne Betreiber-Angaben bleiben Impressum und Datenschutzerklärung unvollständig, und Dokumente ohne Eigentümer nennen keinen Vermieter.",
    nurVerwalten: true,
    finde: (d) => (d.betreiber && !d.betreiber.vorhanden ? [einstellung("betreiber", "Einstellungen › Betreiber", "/einstellungen#vermieter")] : []),
  },
  {
    id: "objekt-ohne-einheit",
    bereich: "bestand",
    titel: "Wohnobjekte ohne Einheit",
    erledigt: "Jedes Wohnobjekt hat Einheiten",
    wichtigkeit: "noetig",
    nutzen: "Mietverhältnisse, Zähler, Abrechnungen und Buchungen hängen an Einheiten – ohne Einheit bleibt das Objekt leer.",
    finde: (d) =>
      d.objekte.filter((o) => o.einheitenGesamt === 0).map((o) => ({ art: "wohnobjekt", id: o.id, titel: o.name, href: objektReiterHref(o.id, "einheiten"), wohnobjektId: o.id })),
  },
  {
    id: "wohnflaeche",
    bereich: "bestand",
    titel: "Wohnungen und Häuser ohne Wohnfläche",
    erledigt: "Wohnfläche bei allen Wohnungen und Häusern",
    wichtigkeit: "noetig",
    nutzen: "Ohne Wohnfläche keine Umlage nach Fläche in der Nebenkostenabrechnung und keine Miete je m² im Vergleich mit dem Mietspiegel.",
    finde: (d) => d.einheiten.filter((w) => w.art !== "STELLPLATZ" && !w.wohnflaeche).map((w) => einheitEintrag(w)),
  },
  {
    id: "objekt-angaben",
    bereich: "bestand",
    titel: "Wohnobjekte ohne Bundesland oder Baujahr",
    erledigt: "Bundesland und Baujahr bei allen Wohnobjekten",
    wichtigkeit: "empfohlen",
    nutzen: "Das Baujahr braucht der Energieausweis und der Mietspiegel, das Bundesland die Grunderwerbsteuer im Kaufrechner.",
    finde: (d) =>
      d.objekte.flatMap((o) => {
        const fehlt = [!o.bundesland && "Bundesland", !o.baujahr && "Baujahr"].filter((x): x is string => Boolean(x));
        if (fehlt.length === 0) return [];
        return [{ art: "wohnobjekt" as const, id: o.id, titel: o.name, href: `/wohnobjekte/${o.id}`, wohnobjektId: o.id, zusatz: `${fehlt.join(" und ")} fehlt` }];
      }),
  },
  {
    id: "energieausweis",
    bereich: "bestand",
    titel: "Gebäude ohne Angaben zum Energieausweis",
    erledigt: "Energieausweis-Angaben bei allen Gebäuden",
    wichtigkeit: "empfohlen",
    nutzen: "Die Angaben aus dem Energieausweis sind Pflicht in jeder Anzeige und erscheinen im Exposé; „liegt noch nicht vor“ genügt als Angabe.",
    finde: (d) => {
      const objekt = new Map(d.objekte.map((o) => [o.id, o]));
      const objekte: Eintrag[] = d.objekte
        .filter((o) => o.arten.includes("WOHNUNG") && !o.energieausweis)
        .map((o) => ({ art: "wohnobjekt", id: o.id, titel: o.name, href: `/wohnobjekte/${o.id}`, wohnobjektId: o.id }));
      const haeuser = d.einheiten
        .filter((w) => w.art === "HAUS" && !w.energieausweis && !objekt.get(w.wohnobjektId)?.energieausweis)
        .map((w) => einheitEintrag(w, einheitReiterHref(w.id, "expose")));
      return [...objekte, ...haeuser];
    },
  },
  {
    id: "fernablesung",
    bereich: "bestand",
    titel: "Verbrauchserfassung fernablesbar?",
    erledigt: "Fernablesung der Verbrauchserfassung geklärt",
    wichtigkeit: "empfohlen",
    nutzen: "Bei zentraler Heizung müssen Zähler und Heizkostenverteiler bis 31.12.2026 aus der Ferne ablesbar sein; danach darf der Mieter die Heizkosten um 3 % kürzen (§ 5 Abs. 3, § 12 Abs. 1 HeizkostenV). „Nicht nötig“ ist auch eine Antwort.",
    finde: (d) => {
      const vermietet = new Set(mitEinheit(d).filter(({ mv, w }) => laufend(mv, d.heute) && w.art === "WOHNUNG").map(({ w }) => w.wohnobjektId));
      return d.objekte
        .filter((o) => o.fernablesbar !== undefined && (vermietet.has(o.id) || o.heizkosten))
        .flatMap((o): Eintrag[] => {
          const zusatz = fernablesungZusatz(o.fernablesbar!, o.weg, d.heute);
          return zusatz ? [{ art: "wohnobjekt", id: o.id, titel: o.name, href: objektAbschnittHref(o.id, "verbrauchserfassung"), wohnobjektId: o.id, zusatz }] : [];
        });
    },
  },
  {
    id: "eigentum",
    bereich: "eigentum",
    titel: "Vermietete Einheiten ohne vollständige Eigentümer-Zuordnung",
    erledigt: "Eigentümer bei allen vermieteten Einheiten",
    wichtigkeit: "noetig",
    nutzen: "Ohne Eigentümer nennen Mietvertrag und Abrechnungen nur den Betreiber als Vermieter, und Steuer-Report und Jahresmappe je Eigentümer fehlen.",
    nurVerwalten: true,
    finde: (d) => {
      const vermietet = new Set(d.mietverhaeltnisse.filter((m) => laufend(m, d.heute)).map((m) => m.wohnungId));
      return d.einheiten
        .filter((w) => vermietet.has(w.id))
        .flatMap((w) => {
          if (w.anteile.length === 0) return [einheitEintrag(w, `/wohnungen/${w.id}`, "kein Eigentümer zugeordnet")];
          const summe = w.anteile.reduce((s, a) => s + a, 0);
          return summe === GANZ ? [] : [einheitEintrag(w, `/wohnungen/${w.id}`, "Anteile ergeben nicht 100 %")];
        });
    },
  },
  {
    id: "mieter-email",
    bereich: "vermietung",
    titel: "Mietverhältnisse ohne E-Mail-Adresse eines Mieters",
    erledigt: "E-Mail-Adresse bei allen Mietverhältnissen",
    wichtigkeit: "empfohlen",
    nutzen: "Mit der Adresse ordnet die App Post der Mieter aus dem Postfach zu, und Mieter können einen eigenen Zugang bekommen.",
    finde: (d) =>
      mitEinheit(d)
        .filter(({ mv }) => laufend(mv, d.heute) && !mv.mieter.some((m) => m.email))
        .map(({ mv, w }) => mvEintrag(mv, w)),
  },
  {
    id: "kaution",
    bereich: "vermietung",
    titel: "Mietverhältnisse ohne Angabe zur Kaution",
    erledigt: "Kaution bei allen Mietverhältnissen angegeben",
    wichtigkeit: "empfohlen",
    nutzen: "Die Kaution steht im Mietvertrag und wird beim Auszug abgerechnet; 0 € ist auch eine Angabe.",
    finde: (d) =>
      mitEinheit(d)
        .filter(({ mv, w }) => laufend(mv, d.heute) && w.art !== "STELLPLATZ" && mv.kautionCent === null)
        .map(({ mv, w }) => mvEintrag(mv, w)),
  },
  {
    id: "kaution-eingang",
    bereich: "vermietung",
    titel: "Kaution vereinbart, aber kein Eingang erfasst",
    erledigt: "Eingang der Kaution bei allen Mietverhältnissen erfasst",
    wichtigkeit: "empfohlen",
    nutzen: "Mit den erfassten Einzahlungen zeigt die App, ob die Kaution vollständig ist, und rechnet sie beim Auszug ab.",
    finde: (d) =>
      d.kaution
        ? mitEinheit(d)
            .filter(({ mv }) => laufend(mv, d.heute) && (mv.kautionCent ?? 0) > 0 && !d.kaution!.buergschaft.has(mv.id) && !(d.kaution!.eingezahlt.get(mv.id) ?? 0))
            .map(({ mv, w }) => mvEintrag(mv, w, "kaution"))
        : [],
  },
  {
    id: "kaution-buchungen",
    bereich: "vermietung",
    titel: "Kaution als Buchung erfasst",
    erledigt: "Keine Kaution unter den Buchungen",
    wichtigkeit: "empfohlen",
    nutzen: "Die Kaution ist kein Mietertrag und gehört nicht in den Steuer-Report; bitte prüfen und als Kautionsbewegung am Mietverhältnis erfassen.",
    finde: (d) => {
      if (!d.kaution) return [];
      const einheit = new Map(d.einheiten.map((w) => [w.id, w]));
      const objekt = new Map(d.objekte.map((o) => [o.id, o]));
      return d.kaution.buchungen.flatMap((b): Eintrag[] => {
        const zusatz = b.anzahl === 1 ? "1 Buchung „Sonstige“" : `${b.anzahl} Buchungen „Sonstige“`;
        const w = b.wohnungId ? einheit.get(b.wohnungId) : undefined;
        if (w) return [einheitEintrag(w, `/finanzen?ort=wohnung:${w.id}&kategorie=SONSTIGE`, zusatz)];
        const o = b.wohnobjektId ? objekt.get(b.wohnobjektId) : undefined;
        return o ? [{ art: "wohnobjekt", id: o.id, titel: o.name, href: `/finanzen?ort=wohnobjekt:${o.id}&kategorie=SONSTIGE`, wohnobjektId: o.id, zusatz }] : [];
      });
    },
  },
  {
    id: "mietvertrag-unterschrift",
    bereich: "vermietung",
    titel: "Mietvertrag erzeugt, aber nicht unterschrieben",
    erledigt: "Zu allen erzeugten Mietverträgen ist das unterschriebene Exemplar angehängt",
    wichtigkeit: "empfohlen",
    nutzen: "Mit dem Scan des unterschriebenen Vertrags ist erkennbar, welcher Vertrag gilt; das erzeugte PDF allein belegt das nicht.",
    finde: (d) =>
      d.unterschriften
        ? mitEinheit(d).flatMap(({ mv, w }) => {
            const stand = d.unterschriften!.get(mv.id);
            const e = stand ? unterschriftErinnerung(stand, d.heute) : null;
            if (!e) return [];
            return [mvEintrag(mv, w, "mietvertrag", e.art === "verknuepfen" ? "Unterschriebenes Exemplar verknüpfen?" : "unterschriebenes Exemplar fehlt")];
          })
        : [],
  },
  {
    id: "personen",
    bereich: "vermietung",
    titel: "Mietverhältnisse ohne Personenzahl, obwohl nach Personen umgelegt wird",
    erledigt: "Personenzahl, wo nach Personen umgelegt wird",
    wichtigkeit: "noetig",
    nutzen: "Ohne Personenzahl lässt sich der Schlüssel „Personen“ in der Nebenkostenabrechnung nicht rechnen.",
    finde: (d) => {
      const personen = new Set(d.objekte.filter((o) => o.personenUmlage).map((o) => o.id));
      return mitEinheit(d)
        .filter(({ mv, w }) => laufend(mv, d.heute) && mv.personen === null && personen.has(w.wohnobjektId))
        .map(({ mv, w }) => mvEintrag(mv, w));
    },
  },
  {
    id: "mietkonto-alt",
    bereich: "mietkonto",
    titel: "Mietkonten mit Rückstand seit mehr als zwölf Monaten",
    erledigt: "Keine Mietkonten mit Rückstand seit mehr als zwölf Monaten",
    wichtigkeit: "noetig",
    nutzen: "Ohne „Konto geführt ab“ zählen alle Monate seit Mietbeginn – Übersicht und Erinnerungen melden dann einen Rückstand, der nur aus nicht erfassten Zahlungen besteht.",
    finde: (d) => {
      const grenze = plusJahre(d.heute, -1).getTime();
      return mitEinheit(d)
        .filter(({ mv }) => mv.kontoAb === null && mv.rueckstandSeit !== null && mv.rueckstandSeit.getTime() < grenze)
        .map(({ mv, w }) =>
          mvEintrag(mv, w, "mietkonto", `offen seit ${monat.format(mv.rueckstandSeit!)} – „Konto geführt ab“ setzen oder Zahlungen erfassen`),
        );
    },
  },
  {
    id: "mietbuchungen-ohne-mv",
    bereich: "mietkonto",
    titel: "Mietbuchungen an Einheiten ohne Mietverhältnis",
    erledigt: "Alle Mietbuchungen einem Mietverhältnis zugeordnet",
    wichtigkeit: "noetig",
    nutzen: "Mietzahlungen ohne Mietverhältnis zählen im Mietkonto nicht; „Zuordnen“ am Mietverhältnis hängt sie an.",
    finde: (d) =>
      mitEinheit(d).flatMap(({ mv, w }) => {
        const n = d.mietbuchungenOhneMv.filter(
          (b) => b.wohnungId === mv.wohnungId && b.datum.getTime() >= mv.beginn.getTime() && (mv.ende === null || b.datum.getTime() <= mv.ende.getTime()),
        ).length;
        return n > 0 ? [mvEintrag(mv, w, "mietkonto", n === 1 ? "1 Buchung zuordnen" : `${n} Buchungen zuordnen`)] : [];
      }),
  },
  {
    id: "abschreibung",
    bereich: "steuer",
    titel: "Vermietete Einheiten ohne Abschreibung",
    erledigt: "Abschreibung bei allen vermieteten Einheiten",
    wichtigkeit: "noetig",
    nutzen: "Die Abschreibung ist oft der größte Posten der Werbungskosten im Steuer-Report; Stellplätze ohne Gebäudeanteil können „bewusst ohne“ bekommen.",
    finde: (d) => {
      const einheit = new Map(d.einheiten.map((w) => [w.id, w]));
      return steuerPunkte(d, d.heute.getUTCFullYear(), new Map())
        .filter((p) => p.art === "afaFehlt" && p.wohnungId && einheit.has(p.wohnungId))
        .map((p) => einheitEintrag(einheit.get(p.wohnungId!)!, einheitReiterHref(p.wohnungId!, "geld")));
    },
  },
  {
    id: "ruecklage",
    bereich: "steuer",
    titel: "Hausgeld ohne Angabe zur Rücklage im Vorjahr",
    erledigt: "Rücklage zum Hausgeld des Vorjahres angegeben",
    wichtigkeit: "noetig",
    nutzen: "Ohne Zuführung zur Rücklage (Hausgeld-Abrechnung oder Wirtschaftsplan) steht das Hausgeld im Steuer-Report vorläufig voll als Ausgabe.",
    finde: (d) => {
      const jahr = d.heute.getUTCFullYear() - 1;
      const angaben = new Map(d.hausgeldAngaben.map((a) => [a.wohnungId, a]));
      const ruecklage = new Map<string, RuecklageErgebnis>();
      for (const [wohnungId, cent] of d.hausgeldVorjahr) ruecklage.set(wohnungId, ruecklageFuer(cent, angaben.get(wohnungId)));
      const einheit = new Map(d.einheiten.map((w) => [w.id, w]));
      return steuerPunkte(d, jahr, ruecklage)
        .filter((p) => p.art === "ruecklageUnbekannt" && p.wohnungId && einheit.has(p.wohnungId))
        .map((p) => einheitEintrag(einheit.get(p.wohnungId!)!, einheitAbschnittHref(p.wohnungId!, "abrechnungen"), `Hausgeld ${jahr}`));
    },
  },
  {
    id: "zaehler",
    bereich: "zaehler",
    titel: "Wohnungen und Häuser ohne Zähler",
    erledigt: "Zähler bei allen Wohnungen und Häusern",
    wichtigkeit: "empfohlen",
    nutzen: "Zähler mit Ständen braucht die Verteilung nach Verbrauch, das Übergabeprotokoll und der Auszug.",
    finde: (d) => d.einheiten.filter((w) => w.art !== "STELLPLATZ" && w.zaehler === 0).map((w) => einheitEintrag(w, einheitReiterHref(w.id, "zaehler"))),
  },
  {
    id: "zaehlerstand",
    bereich: "zaehler",
    titel: "Zähler ohne Stand im letzten Jahr",
    erledigt: "Stände aller Zähler aus dem letzten Jahr",
    wichtigkeit: "empfohlen",
    nutzen: "Ohne aktuellen Stand lässt sich der Verbrauch des Jahres nicht rechnen.",
    finde: (d) => {
      const grenze = plusJahre(d.heute, -1).getTime();
      const einheit = new Map(d.einheiten.map((w) => [w.id, w]));
      const objekt = new Map(d.objekte.map((o) => [o.id, o]));
      return d.zaehler
        .filter((z) => z.letzterStand === null || z.letzterStand.getTime() < grenze)
        .flatMap((z): Eintrag[] => {
          const art = ZAEHLER_ART_BEZEICHNUNG[z.art as ZaehlerArt] ?? z.art;
          const w = z.wohnungId ? einheit.get(z.wohnungId) : undefined;
          const o = z.wohnobjektId ? objekt.get(z.wohnobjektId) : undefined;
          const zusatz = z.letzterStand ? `letzter Stand ${monat.format(z.letzterStand)}` : "noch kein Stand";
          if (w) return [{ art: "zaehler", id: z.id, titel: `${einheitTitel(w)} · ${art} ${z.nummer}`, href: einheitReiterHref(w.id, "zaehler"), wohnobjektId: w.wohnobjektId, zusatz }];
          if (o) return [{ art: "zaehler", id: z.id, titel: `${o.name} · ${art} ${z.nummer}`, href: objektAbschnittHref(o.id, "zaehler"), wohnobjektId: o.id, zusatz }];
          return [];
        });
    },
  },
  {
    id: "texterkennung",
    bereich: "automatik",
    titel: "Texterkennung nicht verfügbar",
    erledigt: "Texterkennung verfügbar",
    wichtigkeit: "moeglich",
    nutzen: "Mit Texterkennung findet die Suche auch Text in gescannten Belegen und Fotos.",
    nurVerwalten: true,
    finde: (d) => (d.automatik && !d.automatik.texterkennung ? [einstellung("texterkennung", "Einstellungen › Automatik › Texterkennung", "/einstellungen/automatik#texterkennung")] : []),
  },
  {
    id: "ki",
    bereich: "automatik",
    titel: "Kein KI-Endpunkt eingerichtet",
    erledigt: "KI-Endpunkt eingerichtet",
    wichtigkeit: "moeglich",
    nutzen: "Mit einem KI-Endpunkt liest die App auf Wunsch Abrechnungen und Dokumente aus und schlägt Werte vor.",
    nurVerwalten: true,
    finde: (d) => (d.automatik && !d.automatik.ki ? [einstellung("ki", "Einstellungen › Automatik › KI", "/einstellungen/automatik#ki")] : []),
  },
  {
    id: "gmail",
    bereich: "automatik",
    titel: "Gmail nicht verbunden",
    erledigt: "Gmail verbunden",
    wichtigkeit: "moeglich",
    nutzen: "Mit verbundenem Gmail landen Mails von Hausverwaltung und Mietern an der richtigen Stelle.",
    nurVerwalten: true,
    finde: (d) => (d.automatik && !d.automatik.gmail ? [einstellung("gmail", "Einstellungen › Automatik › Gmail", "/einstellungen/automatik#gmail")] : []),
  },
  {
    id: "mitteilungen",
    bereich: "erinnerungen",
    titel: "Auf keinem Gerät Mitteilungen eingeschaltet",
    erledigt: "Mitteilungen auf einem Gerät eingeschaltet",
    wichtigkeit: "empfohlen",
    nutzen: "Mit Mitteilungen am Handy oder Rechner meldet sich die App, wenn eine Frist näher rückt oder eine Miete ausbleibt.",
    finde: (d) =>
      d.mitteilungen && (d.mitteilungen.geraete === 0 || !d.mitteilungen.eingeschaltet)
        ? [einstellung("mitteilungen", "Einstellungen › Erinnerungen", "/einstellungen/erinnerungen#geraete")]
        : [],
  },
  {
    id: "kontoauszug",
    bereich: "mietkonto",
    titel: "Noch kein Kontoauszug eingelesen",
    erledigt: "Kontoauszug eingelesen",
    wichtigkeit: "moeglich",
    nutzen: "Aus einem Kontoauszug (CSV der Bank) bucht die App Mieten, Darlehensraten, Hausgeld und Grundsteuer und legt den Rest zur Prüfung vor.",
    finde: (d) =>
      d.kontoauszug && d.kontoauszug.importe === 0 && d.einheiten.length > 0
        ? [einstellung("kontoauszug", "Geld › Kontoabgleich", "/kontoabgleich")]
        : [],
  },
  {
    id: "objekt-eigentuemer",
    bereich: "eigentum",
    titel: "Wohnobjekte ohne Eigentümer",
    erledigt: "Eigentümer bei allen Wohnobjekten",
    wichtigkeit: "empfohlen",
    nutzen: "Ohne Eigentümer nennen Schreiben und Mietvertrag den Betreiber als Vermieter, und Steuer-Report und Jahresmappe je Eigentümer lassen das Objekt aus.",
    nurVerwalten: true,
    finde: (d) => {
      const mitAnteil = new Set(d.einheiten.filter((w) => w.anteile.length > 0).map((w) => w.wohnobjektId));
      return d.objekte
        .filter((o) => o.eigeneAnteile === false && !mitAnteil.has(o.id))
        .map((o) => ({ art: "wohnobjekt" as const, id: o.id, titel: o.name, href: `/wohnobjekte/${o.id}`, wohnobjektId: o.id, zusatz: "Eigentümer am Objekt zuordnen" }));
    },
  },
  {
    id: "bankverbindung",
    bereich: "eigentum",
    titel: "Vermieter ohne Bankverbindung",
    erledigt: "Bankverbindung für alle vermieteten Einheiten hinterlegt",
    wichtigkeit: "empfohlen",
    nutzen: "Ohne IBAN bitten Mahnung, Nebenkostenabrechnung und Kautionsabrechnung um Zahlung „auf das Ihnen bekannte Konto“. Es genügt auch eine abweichende Bankverbindung am Wohnobjekt oder an der Einheit.",
    nurVerwalten: true,
    finde: (d) => {
      const vermietet = new Set(d.mietverhaeltnisse.filter((m) => m.ende === null || m.ende.getTime() >= d.heute.getTime()).map((m) => m.wohnungId));
      const eigentuemer = new Map<string, { name: string; einheiten: number }>();
      let betreiber = 0;
      let betreiberFehlt = false;
      for (const w of d.einheiten) {
        if (!vermietet.has(w.id) || !w.bank || w.bank.hinterlegt) continue;
        if (w.bank.quelle === "eigentuemer") {
          for (const e of w.bank.eigentuemer) eigentuemer.set(e.id, { name: e.name, einheiten: (eigentuemer.get(e.id)?.einheiten ?? 0) + 1 });
        } else {
          betreiber++;
          if (w.bank.quelle === "keine") betreiberFehlt = true;
        }
      }
      const zahl = (n: number) => (n === 1 ? "1 vermietete Einheit" : `${n} vermietete Einheiten`);
      const funde: Eintrag[] = [...eigentuemer].map(([id, e]) => ({
        art: "eigentuemer",
        id,
        titel: e.name,
        href: `/eigentuemer/${id}`,
        wohnobjektId: null,
        zusatz: `keine IBAN – betrifft ${zahl(e.einheiten)}`,
      }));
      if (betreiber > 0) {
        funde.push({
          ...einstellung("betreiber-bank", "Einstellungen › Betreiber", "/einstellungen#vermieter"),
          zusatz: `${betreiberFehlt ? "Betreiber-Angaben fehlen" : "keine IBAN"} – gilt für ${zahl(betreiber)} ohne Eigentümer`,
        });
      }
      return funde;
    },
  },
  {
    id: "zugang-ohne-zuordnung",
    bereich: "betrieb",
    titel: "Personen mit eingeschränktem Zugriff ohne Zuordnung",
    erledigt: "Jede eingeschränkte Person hat einen Eigentümer oder eine Freigabe",
    wichtigkeit: "noetig",
    nutzen: "Ohne Eigentümer oder Freigabe sieht die Person kein Objekt und kann keines anlegen; unter „Zugriff“ beides wählen.",
    nurVerwalten: true,
    finde: (d) =>
      (d.zugaenge ?? [])
        .filter((z) => z.eigentuemer === 0 && z.freigaben === 0)
        .map((z) => ({ ...einstellung(`zugang-${z.id}`, z.email, `/einstellungen/zugang/${z.id}`), zusatz: "weder Eigentümer noch Freigabe gewählt" })),
  },
];

export function pruefungMit(id: string): Pruefung | undefined {
  return PRUEFUNGEN.find((p) => p.id === id);
}

/** Prüfungen, die für diese Person gelten (Administratoren alle, sonst ohne `nurVerwalten`). */
export function geltendePruefungen(verwalten: boolean): Pruefung[] {
  return PRUEFUNGEN.filter((p) => verwalten || !p.nurVerwalten);
}

/** Alle Funde je geltender Prüfung (auch ausgeblendeter; das Ausblenden wertet `auswertung.ts` aus). */
export function findeAlles(d: EinrichtungsDaten): Map<string, Fund[]> {
  const ergebnis = new Map<string, Fund[]>();
  for (const p of geltendePruefungen(d.verwalten)) {
    ergebnis.set(
      p.id,
      p.finde(d).map((eintrag) => ({ schluessel: `${p.id}:${eintrag.id}`, pruefung: p.id, eintrag })),
    );
  }
  return ergebnis;
}
