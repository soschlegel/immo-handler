// „Anfahrt erfassen“ an der Einheit (Paket „steuer2“): legt je gewählter Einheit eine normale Buchung (Ausgabe,
// Fahrtkosten) an – keine eigene Fahrtenliste. Rechnung, Aufteilung und Text: `src/lib/fahrten/anfahrt.ts`; Satz des Jahres:
// `kilometersatz.ts`. Danach gelten Sperren, Beleg und Löschen wie für jede Buchung.
//
// Regeln:
// 1. Rechte: ändern an jeder Einheit der Aufteilung (ab EDITOR, auch über Keys). Alle Einheiten gehören zu demselben
//    Wohnobjekt; unbekannte oder fremde → 404.
// 2. Die Entfernung kommt aus der Eingabe, sonst vom Objekt; fehlt beides, gibt es einen Feldfehler. Mit
//    `entfernungSpeichern` steht sie danach am Objekt (nur mit Recht, das Objekt zu ändern).
// 3. Ohne Kilometersatz für das Jahr der Fahrt gilt der letzte bekannte davor, mit Hinweis (Paket „kaution2“); gibt es auch
//    davor keinen, ein Fehler, nie ein Betrag von 0.
// 4. „steuerrelevant“ wie bei Buchungen: ja, außer die Einheit ist am Tag der Fahrt selbst genutzt.

import { z } from "zod";
import { ANFAHRT_GRUENDE, anfahrtBeschreibung, anfahrtBetragCent, anfahrtRechenweg, kilometerText, teileAnfahrt } from "@/lib/fahrten/anfahrt";
import { hinweisUebernommen, kilometersatzFuer, meldungOhneSatz } from "@/lib/fahrten/kilometersatz";
import { centZuEingabe } from "@/lib/geld";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht, rechteAmOrt, undBereich, verlangeWohnobjekt, wohnungBedingung } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { legeBuchungAnInTx } from "./buchungen";
import { buchungSchema } from "./finanz-schemata";
import { verlangeFinanzOrt, type FinanzOrt } from "./finanz-ort";
import { pruefe } from "./gemeinsam";
import { eigeneKilometersaetze } from "./kilometersatz";
import { datumPflicht, entfernungOpt, jaNeinOpt, optText } from "./schemata";

const MELDUNG_FREMDE_EINHEIT = "Aufteilen geht nur auf Einheiten desselben Wohnobjekts.";

const anfahrtSchema = z
  .object({
    datum: datumPflicht("Bitte den Tag der Fahrt angeben."),
    grund: z.enum(ANFAHRT_GRUENDE, { error: "Bitte einen Grund wählen." }),
    /** freier Text; bei „Sonstiges“ Pflicht */
    naeheres: optText(200),
    entfernung: entfernungOpt(),
    hinUndZurueck: jaNeinOpt().transform((w) => w ?? true),
    entfernungSpeichern: jaNeinOpt().transform((w) => w ?? false),
    /** weitere Einheiten desselben Objekts, auf die der Betrag mit aufgeteilt wird */
    weitereEinheiten: z.array(z.string().max(50)).max(200).optional().transform((l) => l ?? []),
  })
  .superRefine((d, ctx) => {
    if (d.grund === "SONSTIGES" && !d.naeheres) ctx.addIssue({ code: "custom", path: ["naeheres"], message: "Bitte den Grund kurz nennen." });
  });

/** Vorgaben fürs Formular: Entfernung am Objekt, weitere Einheiten mit Schreibrecht, Sätze. */
export async function anfahrtVorgabe(akteur: Akteur, wohnungId: string) {
  verlangeLesen(akteur);
  await verlangeFinanzOrt(akteur, { art: "wohnung", id: wohnungId }, "lesen");
  const w = await db.wohnung.findUniqueOrThrow({ where: { id: wohnungId }, select: { wohnobjekt: { select: { id: true, name: true, entfernungZehntelKm: true } } } });
  const sicht = await ladeSicht(akteur);
  const andere = await db.wohnung.findMany({
    where: undBereich({ wohnobjektId: w.wohnobjekt.id, id: { not: wohnungId } }, wohnungBedingung(sicht)),
    select: { id: true, bezeichnung: true },
    orderBy: [{ bezeichnung: "asc" }, { id: "asc" }],
  });
  return {
    objektName: w.wohnobjekt.name,
    entfernung: w.wohnobjekt.entfernungZehntelKm ? kilometerText(w.wohnobjekt.entfernungZehntelKm) : "",
    entfernungSpeicherbar: (await rechteAmOrt(akteur, { wohnobjektId: w.wohnobjekt.id })).schreiben,
    andereEinheiten: andere.filter((x) => !sicht.bereich || sicht.bereich.wohnungen.aendern.has(x.id)),
    eigeneSaetze: await eigeneKilometersaetze(akteur),
  };
}

export async function erfasseAnfahrt(akteur: Akteur, wohnungId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  await verlangeFinanzOrt(akteur, { art: "wohnung", id: wohnungId }, "aendern");
  const d = pruefe(anfahrtSchema, eingabe);
  const ids = [...new Set([wohnungId, ...d.weitereEinheiten])];
  for (const id of ids.slice(1)) await verlangeFinanzOrt(akteur, { art: "wohnung", id }, "aendern");
  const einheiten = await db.wohnung.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      bezeichnung: true,
      wohnobjekt: { select: { id: true, entfernungZehntelKm: true } },
      selbstnutzungen: { where: { beginn: { lte: d.datum }, OR: [{ ende: null }, { ende: { gte: d.datum } }] }, select: { id: true }, take: 1 },
    },
  });
  const je = new Map(einheiten.map((e) => [e.id, e]));
  const objekt = je.get(wohnungId)!.wohnobjekt;
  if (einheiten.some((e) => e.wohnobjekt.id !== objekt.id)) throw new EingabeFehler({ weitereEinheiten: MELDUNG_FREMDE_EINHEIT }, MELDUNG_FREMDE_EINHEIT);

  // Regel 2
  const zehntelKm = d.entfernung ?? objekt.entfernungZehntelKm;
  if (zehntelKm === null) throw new EingabeFehler({ entfernung: "Am Objekt ist keine Entfernung hinterlegt. Bitte die einfache Strecke in Kilometern angeben." });
  const speichern = d.entfernungSpeichern && d.entfernung !== null && d.entfernung !== objekt.entfernungZehntelKm;
  if (speichern) await verlangeWohnobjekt(akteur, objekt.id, "aendern");

  // Regel 3
  const jahr = d.datum.getUTCFullYear();
  const satz = kilometersatzFuer(jahr, await eigeneKilometersaetze(akteur));
  if (!satz) throw new EingabeFehler({ datum: meldungOhneSatz(jahr) }, meldungOhneSatz(jahr));

  const strecke = { zehntelKm, hinUndZurueck: d.hinUndZurueck, satzCent: satz.cent };
  const betragCent = anfahrtBetragCent(strecke);
  const teile = teileAnfahrt(betragCent, ids.length);
  if (teile.some((t) => t <= 0)) throw new EingabeFehler({ entfernung: "Der Betrag ist zu klein, um ihn auf so viele Einheiten aufzuteilen." });
  const beschreibung = anfahrtBeschreibung(d.grund, d.naeheres, strecke, ids.length);

  const buchungen = await db.$transaction(async (tx) => {
    if (speichern) {
      await tx.wohnobjekt.update({ where: { id: objekt.id }, data: { entfernungZehntelKm: zehntelKm, version: { increment: 1 } } });
      await auditEintrag(tx, akteur, "aendern", "Wohnobjekt", objekt.id, { felder: ["entfernungZehntelKm"], anlass: "Anfahrt erfasst" });
    }
    const angelegt = [];
    for (const [i, id] of ids.entries()) {
      const ort: FinanzOrt = { art: "wohnung", id };
      const daten = pruefe(buchungSchema, {
        art: "AUSGABE",
        kategorie: "FAHRTKOSTEN",
        betrag: centZuEingabe(teile[i]),
        datum: d.datum.toISOString().slice(0, 10),
        beschreibung,
        steuerrelevant: je.get(id)!.selbstnutzungen.length === 0 ? "ja" : "nein",
      });
      angelegt.push({ ...(await legeBuchungAnInTx(tx, akteur, ort, daten, { herkunft: "anfahrt" })), einheit: je.get(id)!.bezeichnung });
    }
    return angelegt;
  });
  return { betragCent, rechenweg: anfahrtRechenweg(strecke), hinweis: hinweisUebernommen(satz), entfernungGespeichert: speichern, buchungen };
}
