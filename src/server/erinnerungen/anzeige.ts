// Anzeige der Hinweise (Paket „erinnerungen“): Titel, Text und Ziel entstehen beim Lesen aus dem Verweis, gesammelt
// je Anlass in einer Abfrage und nur, wenn der Verweis im Bereich der Person liegt (`sicht.ts`) und zum Bestand
// gehört (`bestand.ts`). Gespeichert ist nur der Bezug (AGENTS.md: gespeicherte Texte nennen keine Titel).
// Hinweise, deren Verweis nicht mehr sichtbar ist, fehlen (der nächste Abgleich zieht sie zurück).

import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { objektAbschnittHref } from "@/lib/objekt-reiter";
import { mvAbschnittHref, mvReiterHref } from "@/lib/mietverhaeltnis-reiter";
import { formatiereDatum } from "@/lib/datum";
import { ZIEL_LISTE } from "@/lib/erinnerungen/anlaesse";
import { euroText } from "@/lib/geld";
import { verjaehrungNachRueckgabe } from "@/lib/kaution/regeln";
import { BESTAND_AN_WOHNUNG, BESTAND_DOKUMENT, BESTAND_OBJEKT, BESTAND_OBJEKT_ODER_WOHNUNG, BESTAND_WOHNUNG } from "@/server/access/bestand";
import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, dokumentBedingung, energieausweisBedingung, ladeSicht, objektOderWohnungBedingung, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import { einheitAbschnittHref, einheitReiterHref } from "@/lib/einheit-reiter";
import { tagVon } from "@/lib/mietvertrag/unterschrift";
import { darfSchreiben, darfVerwalten } from "@/server/access/regeln";
import { wochenHinweise, wochenZahlen, zaehleEingang } from "./woche";

export interface GespeicherterHinweis {
  id: string;
  anlass: string;
  bezugId: string | null;
  datum: Date;
  daten: unknown;
}

export interface HinweisText {
  titel: string;
  text: string;
  ziel: string;
}

type Ort = { wohnobjekt?: { name: string } | null; wohnung?: { bezeichnung: string; wohnobjekt: { name: string } } | null };

function ortText(o: Ort): string {
  if (o.wohnung) return `${o.wohnung.wohnobjekt.name} · ${o.wohnung.bezeichnung}`;
  return o.wohnobjekt?.name ?? "";
}

const ORT_AUSWAHL = { wohnobjekt: { select: { name: true } }, wohnung: { select: { bezeichnung: true, wohnobjekt: { select: { name: true } } } } } as const;
const MV_AUSWAHL = {
  id: true,
  ende: true,
  mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE },
  wohnung: { select: { bezeichnung: true, wohnobjekt: { select: { name: true } } } },
} as const;

const zahl = (daten: unknown, feld: string): number => {
  const w = daten && typeof daten === "object" ? (daten as Record<string, unknown>)[feld] : undefined;
  return typeof w === "number" ? w : 0;
};
const verbinde = (...teile: (string | null | undefined)[]) => teile.filter(Boolean).join(" · ");
const mieterText = (m: { name: string }[]) => m.map((x) => x.name).join(", ") || "ohne Mieter";

/** Texte zu den Hinweisen einer Person (nur Sichtbares). */
export async function beschreibe(akteur: Akteur, hinweise: readonly GespeicherterHinweis[]): Promise<Map<string, HinweisText>> {
  const s = await ladeSicht(akteur);
  const ids = (anlaesse: string[]) => [...new Set(hinweise.filter((h) => anlaesse.includes(h.anlass) && h.bezugId).map((h) => h.bezugId!))];
  const leer = Promise.resolve([]);
  const aufgabenIds = ids(["aufgabe"]);
  const vertragIds = ids(["vertrag"]);
  const darlehenIds = ids(["zinsbindung"]);
  const ausweisIds = ids(["energieausweis"]);
  // Paket „vertrag“: Bezug ist der erzeugte Mietvertrag (Entwurf)
  const vertragsIds = ids(["unterschrift-fehlt", "unterschrift-verknuepfen"]);
  const mietvertraege = vertragsIds.length
    ? await db.mietvertragsentwurf.findMany({
        where: { id: { in: vertragsIds }, mietverhaeltnis: undBereich({ ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(s)) },
        select: { id: true, erzeugtAm: true, mietverhaeltnis: { select: MV_AUSWAHL } },
      })
    : [];
  // Paket „schaeden“
  const schadenIds = ids(["schaden-meldung", "schaden-notfallmeldung", "schaden-ergaenzung", "schaden-notfall", "schaden-stillstand"]);
  const schaeden = schadenIds.length
    ? await db.schaden.findMany({
        where: undBereich({ id: { in: schadenIds }, ...BESTAND_OBJEKT_ODER_WOHNUNG }, objektOderWohnungBedingung(s)),
        select: { id: true, titel: true, gemeldetVon: true, gemeldetAm: true, mietverhaeltnis: { select: { mieter: MV_AUSWAHL.mieter } }, ...ORT_AUSWAHL },
      })
    : [];
  // Paket „interessenten“: ohne Namen (sie können von Dritten stammen und gingen „mit Einzelheiten“ ans Gerät)
  const interessentIds = ids(["interessent-angaben", "interessent-loeschen"]);
  const interessenten = interessentIds.length
    ? await db.interessent.findMany({ where: undBereich({ id: { in: interessentIds }, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(s)), select: { id: true, wohnung: ORT_AUSWAHL.wohnung } })
    : [];
  const linkIds = ids(["interessent-link-gesperrt", "interessent-link-ablauf"]);
  const einladungslinks = linkIds.length
    ? await db.interessentLink.findMany({ where: undBereich({ id: { in: linkIds }, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(s)), select: { id: true, wohnungId: true, neuvermietungId: true, wohnung: ORT_AUSWAHL.wohnung } })
    : [];
  const loeschIds = ids(["dokument-loeschen"]);
  const zuLoeschen = loeschIds.length
    ? await db.dokument.findMany({ where: undBereich({ AND: [{ id: { in: loeschIds } }, BESTAND_DOKUMENT] }, dokumentBedingung(s)), select: { id: true, titel: true, geschuetzt: true, mietverhaeltnis: { select: { wohnung: ORT_AUSWAHL.wohnung } }, ...ORT_AUSWAHL } })
    : [];
  const mvIds = ids(["rueckstand", "ausgeglichen", "befristung", "nebenkosten", "kaution-offen", "kaution-abrechnen", "mahnfrist", "mieterhoehung-frist", "index-uebernehmen", "staffel"]);
  const [aufgaben, vertraege, darlehen, ausweise, mvs] = await Promise.all([
    aufgabenIds.length
      ? db.aufgabe.findMany({
          where: undBereich({ id: { in: aufgabenIds }, ...BESTAND_OBJEKT_ODER_WOHNUNG }, objektOderWohnungBedingung(s)),
          select: { id: true, titel: true, wohnobjektId: true, wohnungId: true, ...ORT_AUSWAHL },
        })
      : leer,
    vertragIds.length
      ? db.vertrag.findMany({
          where: undBereich({ id: { in: vertragIds }, OR: [BESTAND_OBJEKT_ODER_WOHNUNG, { wohnobjektId: null, wohnungId: null }] }, objektOderWohnungBedingung(s)),
          select: { id: true, name: true, anbieter: true, ...ORT_AUSWAHL },
        })
      : leer,
    darlehenIds.length
      ? db.darlehen.findMany({
          where: undBereich({ id: { in: darlehenIds }, ...BESTAND_OBJEKT_ODER_WOHNUNG }, objektOderWohnungBedingung(s)),
          select: { id: true, bank: true, ...ORT_AUSWAHL },
        })
      : leer,
    ausweisIds.length
      ? db.energieausweis.findMany({
          where: undBereich({ id: { in: ausweisIds }, OR: [{ wohnobjekt: BESTAND_OBJEKT }, { wohnung: BESTAND_WOHNUNG }] }, energieausweisBedingung(s)),
          select: { id: true, wohnobjektId: true, wohnungId: true, ...ORT_AUSWAHL },
        })
      : leer,
    mvIds.length
      ? db.mietverhaeltnis.findMany({ where: undBereich({ id: { in: mvIds }, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(s)), select: MV_AUSWAHL })
      : leer,
  ]);
  const je = <T extends { id: string }>(liste: T[]) => new Map(liste.map((x) => [x.id, x]));
  const a = je(aufgaben);
  const v = je(vertraege);
  const d = je(darlehen);
  const e = je(ausweise);
  const m = je(mvs);

  // Paket „kleinkram“: Die Wochenübersicht zählt beim Anzeigen neu, und nur Hinweise, die die Person heute sieht. Gespeichert ist der
  // Stand des letzten Abgleichs; dazwischen kann ihr eine Zuordnung entzogen worden sein.
  const wochenZahlenVon = new Map<string, ReturnType<typeof wochenZahlen>>();
  for (const h of hinweise.filter((x) => x.anlass === "woche")) {
    const nutzerId = akteur.nutzer.id;
    const zeile = await db.erinnerung.findUnique({ where: { id: h.id }, select: { erzeugtAm: true } });
    const offen = await db.erinnerung.findMany({ where: wochenHinweise(nutzerId, h.datum), select: { id: true, anlass: true, bezugId: true, datum: true, daten: true } });
    const sichtbar = await beschreibe(akteur, offen);
    wochenZahlenVon.set(h.id, wochenZahlen(offen.filter((o) => sichtbar.has(o.id)), h.datum, await zaehleEingang(db, nutzerId, zeile?.erzeugtAm ?? h.datum)));
  }

  const ergebnis = new Map<string, HinweisText>();
  for (const h of hinweise) {
    const datum = formatiereDatum(h.datum);
    const b = h.bezugId ?? "";
    let t: HinweisText | null = null;
    switch (h.anlass) {
      case "aufgabe": {
        const x = a.get(b);
        if (x)
          t = {
            titel: x.titel,
            text: verbinde(`fällig am ${datum}`, ortText(x)),
            ziel: x.wohnungId ? einheitAbschnittHref(x.wohnungId, "aufgaben") : objektAbschnittHref(x.wohnobjektId!, "aufgaben"),
          };
        break;
      }
      case "vertrag": {
        const x = v.get(b);
        if (x) t = { titel: `Kündigung bis ${datum}: ${x.name}`, text: verbinde(x.anbieter, ortText(x) || "übergreifend"), ziel: "/vertraege?handeln=ja" };
        break;
      }
      case "zinsbindung": {
        const x = d.get(b);
        if (x) t = { titel: `Zinsbindung endet am ${datum}`, text: verbinde(x.bank, ortText(x)), ziel: "/finanzen?reiter=darlehen" };
        break;
      }
      case "energieausweis": {
        const x = e.get(b);
        if (x) t = { titel: `Energieausweis gültig bis ${datum}`, text: ortText(x), ziel: x.wohnungId ? einheitReiterHref(x.wohnungId, "expose") : `/wohnobjekte/${x.wohnobjektId}` };
        break;
      }
      case "rueckstand":
      case "ausgeglichen":
      case "befristung":
      case "nebenkosten":
      case "kaution-offen":
      case "kaution-abrechnen":
      case "mahnfrist":
      case "mieterhoehung-frist":
      case "index-uebernehmen":
      case "staffel": {
        const x = m.get(b);
        if (!x) break;
        const ort = ortText(x);
        const ziel = mvReiterHref(x.id, "uebersicht");
        if (h.anlass === "rueckstand") t = { titel: `Mietrückstand: ${mieterText(x.mieter)}`, text: verbinde(ort, `${euroText(zahl(h.daten, "offenCent"))} offen seit ${datum}`), ziel: mvAbschnittHref(x.id, "mietkonto") };
        else if (h.anlass === "ausgeglichen") t = { titel: `Mietrückstand ausgeglichen: ${mieterText(x.mieter)}`, text: ort, ziel: mvAbschnittHref(x.id, "mietkonto") };
        else if (h.anlass === "befristung") t = { titel: `Mietverhältnis endet am ${datum}: ${mieterText(x.mieter)}`, text: ort, ziel };
        // Paket „kaution“
        else if (h.anlass === "kaution-offen") {
          const schwelle = zahl(h.daten, "schwelle") ? "Schwelle des § 569 Abs. 2a BGB erreicht – bitte rechtlich prüfen lassen" : null;
          t = { titel: `Kaution nicht vollständig: ${mieterText(x.mieter)}`, text: verbinde(ort, `${euroText(zahl(h.daten, "offenCent"))} offen seit ${datum}`, schwelle), ziel: mvAbschnittHref(x.id, "kaution") };
        } else if (h.anlass === "kaution-abrechnen") {
          const frist = formatiereDatum(verjaehrungNachRueckgabe(h.datum));
          const ab = zahl(h.daten, "abRueckgabe") ? `Rückgabe am ${datum}` : `Mietende am ${datum} (Rückgabe bitte prüfen)`;
          t = { titel: `Kaution abrechnen: ${mieterText(x.mieter)}`, text: verbinde(ort, ab, `Ersatzansprüche wegen Schäden verjähren sechs Monate nach der Rückgabe (§ 548 BGB), hier am ${frist}`), ziel: mvAbschnittHref(x.id, "kaution") };
        } else if (h.anlass === "mahnfrist") {
          const art = zahl(h.daten, "mahnung") ? "Mahnung" : "Zahlungserinnerung";
          t = { titel: `Frist der ${art} abgelaufen: ${mieterText(x.mieter)}`, text: verbinde(ort, `Frist ${datum}`, `${euroText(zahl(h.daten, "offenCent"))} noch offen`), ziel: mvAbschnittHref(x.id, "mahnungen") };
        } else if (h.anlass === "mieterhoehung-frist") {
          // Paket „mieterhoehung“
          const wort = zahl(h.daten, "abgelaufen") ? "abgelaufen" : "endet";
          t = { titel: `Zustimmungsfrist ${wort} am ${datum}: ${mieterText(x.mieter)}`, text: verbinde(ort, "Mieterhöhungsverlangen, noch kein Ergebnis festgehalten"), ziel: mvAbschnittHref(x.id, "mietanpassung") };
        } else if (h.anlass === "index-uebernehmen") {
          t = { titel: `Indexanpassung ab ${datum} übernehmen: ${mieterText(x.mieter)}`, text: verbinde(ort, `neue Kaltmiete ${euroText(zahl(h.daten, "neuCent"))}`), ziel: mvAbschnittHref(x.id, "mietanpassung") };
        } else if (h.anlass === "staffel") {
          t = { titel: `Neue Staffel ab ${datum}: ${mieterText(x.mieter)}`, text: verbinde(ort, `Kaltmiete dann ${euroText(zahl(h.daten, "neuCent"))}`), ziel: mvAbschnittHref(x.id, "mietanpassung") };
        } else {
          const jahr = zahl(h.daten, "jahr");
          t = { titel: `Nebenkostenabrechnung ${jahr}: Frist ${datum}`, text: verbinde(mieterText(x.mieter), ort), ziel: mvAbschnittHref(x.id, "abrechnungen") };
        }
        break;
      }
      case "unterschrift-fehlt":
      case "unterschrift-verknuepfen": {
        const x = mietvertraege.find((v) => v.id === b);
        if (!x) break;
        const erzeugt = x.erzeugtAm ? `erzeugt am ${formatiereDatum(tagVon(x.erzeugtAm))}` : null;
        t =
          h.anlass === "unterschrift-fehlt"
            ? { titel: `Mietvertrag noch nicht unterschrieben: ${mieterText(x.mietverhaeltnis.mieter)}`, text: verbinde(ortText(x.mietverhaeltnis), erzeugt, "unterschriebenes Exemplar anhängen"), ziel: darfSchreiben(akteur) ? `/mietvertraege/${x.id}` : mvAbschnittHref(x.mietverhaeltnis.id, "mietvertrag") }
            : { titel: `Unterschriebenes Exemplar verknüpfen? ${mieterText(x.mietverhaeltnis.mieter)}`, text: verbinde(ortText(x.mietverhaeltnis), erzeugt, "später abgelegtes Dokument „Mietvertrag“ gefunden"), ziel: darfSchreiben(akteur) ? `/mietvertraege/${x.id}` : mvAbschnittHref(x.mietverhaeltnis.id, "mietvertrag") };
        break;
      }
      case "schaden-meldung":
      case "schaden-notfallmeldung":
      case "schaden-ergaenzung":
      case "schaden-notfall":
      case "schaden-stillstand": {
        const x = schaeden.find((v) => v.id === b);
        if (!x) break;
        const wort = {
          "schaden-meldung": "Schaden vom Mieter gemeldet",
          "schaden-notfallmeldung": "Notfall vom Mieter gemeldet",
          "schaden-ergaenzung": "Neue Angaben des Mieters",
          "schaden-notfall": "Offener Notfall",
          "schaden-stillstand": "Schaden ohne Bewegung seit 14 Tagen",
        }[h.anlass];
        // Freitext eines Mieters steht nie im Hinweis (er geht „mit Einzelheiten“ auch als Mitteilung ans Gerät und über MCP hinaus).
        const was = x.gemeldetVon === "MIETERBEREICH" ? mieterText(x.mietverhaeltnis?.mieter ?? []) : x.titel;
        t = { titel: `${wort}: ${was}`, text: verbinde(ortText(x), `gemeldet am ${formatiereDatum(x.gemeldetAm)}`), ziel: `/schaeden/${x.id}` };
        break;
      }
      case "interessent-angaben":
      case "interessent-loeschen": {
        const x = interessenten.find((v) => v.id === b);
        if (!x) break;
        const loeschen = zahl(h.daten, "pruefdaten") ? "Nachweise und Prüfangaben nach dem Vertragsschluss" : "alles zu dieser Person";
        t =
          h.anlass === "interessent-angaben"
            ? { titel: "Neue Angaben eines Interessenten", text: verbinde(`Neuvermietung ${ortText(x)}`, `eingegangen am ${datum}`), ziel: `/interessenten/${x.id}` }
            : { titel: "Daten eines Interessenten löschen", text: verbinde(ortText(x), `${loeschen}, vorgemerkt ab ${datum}`), ziel: `/interessenten/${x.id}` };
        break;
      }
      case "interessent-link-gesperrt":
      case "interessent-link-ablauf": {
        const x = einladungslinks.find((v) => v.id === b);
        if (!x) break;
        const gesperrt = h.anlass === "interessent-link-gesperrt";
        t = {
          titel: gesperrt ? "Einladungslink gesperrt" : "Einladungslink läuft bald ab",
          text: verbinde(`Neuvermietung ${ortText(x)}`, gesperrt ? "nach mehreren falschen PINs" : `gültig bis ${datum}, noch nichts eingegangen`),
          ziel: x.neuvermietungId ? `/interessenten/links?neuvermietung=${x.neuvermietungId}` : `/interessenten/links?ort=wohnung:${x.wohnungId}`,
        };
        break;
      }
      case "dokument-loeschen": {
        const x = zuLoeschen.find((v) => v.id === b);
        if (!x) break;
        t = { titel: `Dokument löschen: ${x.titel}`, text: verbinde(ortText(x.mietverhaeltnis ?? x), `vorgemerkt ab ${datum}`), ziel: `/dokumente/${x.id}` };
        break;
      }
      case "mieter-eingang-voll": {
        if (!darfVerwalten(akteur)) break;
        t = { titel: "Dateien von Mietern wurden abgelehnt", text: `Speicher für neue Dateien voll · zuletzt am ${datum}`, ziel: "/einstellungen/mieter-adresse#eingang" };
        break;
      }
      case "woche": {
        const z = wochenZahlenVon.get(h.id)!;
        if (z.anzahl === 0) break;
        const [f, r, eg] = [z.faellig, z.rueckstaende, z.eingang];
        const teile = [`${f} ${f === 1 ? "Hinweis" : "Hinweise"} bis Sonntag (mit Überfälligem)`];
        if (r) teile.push(`${r} ${r === 1 ? "Mietrückstand" : "Mietrückstände"}`);
        if (eg) teile.push(`${eg} ${eg === 1 ? "neue Datei" : "neue Dateien"} im Eingang`);
        t = { titel: "Wochenübersicht", text: teile.join(", "), ziel: eg && !f ? "/eingang" : ZIEL_LISTE };
        break;
      }
    }
    if (t) ergebnis.set(h.id, t);
  }
  return ergebnis;
}
