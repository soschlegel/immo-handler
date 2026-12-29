// Zwei Kontakte von Hand zusammenführen (Paket „kleinkram“, Kontaktkarte). Einer bleibt, der andere geht darin auf und wird gelöscht.
// Welche Angaben gelten, steht in src/lib/kontakte/zusammenfuehren.ts. Es gibt keine automatische Suche nach Dubletten.
//
// Umgehängt werden alle Verweise auf `Kontakt`: Aufgaben, Schäden, E-Mails und die Zuordnungen zu Wohnobjekten (KontaktObjekt).
// Stehen beide am selben Objekt, bleibt die Zuordnung des bleibenden mit ihrer Freigabe für Mieter. War einer der beiden für alle
// Objekte wählbar, ist es der bleibende danach auch. Ein neuer Verweis auf `Kontakt` im Schema gehört in `VERWEISE`; der Test
// vergleicht die Liste mit der Datenbank.
//
// Rechte: nur Web-Sitzung (nicht REST oder MCP). Den bleibenden muss man ändern, den anderen löschen dürfen (also Recht an allen seinen
// Objekten; allgemeine nur ADMIN). Beide gehören an Wohnobjekte bzw. sind allgemein, oder beide an dasselbe Mietverhältnis.
//
// Die Vorschau ist verbindlich: Das Formular schickt beide Versionen mit; hat sich einer der Kontakte geändert, gibt es einen Konflikt.

import type { Prisma } from "@/generated/prisma/client";
import { kontaktAnzeigeName, KONTAKT_ROLLE_BEZEICHNUNG } from "@/lib/kontakt-rolle";
import { vergleicheText } from "@/lib/listen";
import { planeZusammenfuehrung } from "@/lib/kontakte/zusammenfuehren";
import { KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import { darfVerwalten, type Akteur } from "@/server/access/regeln";
import { emailBedingung, kontaktBedingung, ladeSicht, NUR_ADMIN_KONTAKT, objektOderWohnungBedingung, undBereich } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { markiereEmailHerkunft } from "@/server/gmail/adress-herkunft";
import { fuehreZuordnungNach, sperreKontakt, ZUERST } from "@/server/kontakte/zuordnung";
import { pruefeVersion } from "./gemeinsam";
import { UNBEKANNT_KONTAKT, verlangeKontakt, verlangeKontaktLoeschen } from "./kontakte";

export const MELDUNG_SELBER_KONTAKT = "Bitte einen anderen Kontakt wählen.";
export const MELDUNG_VERSCHIEDENE_ORTE = "Zusammenführen lassen sich nur zwei Kontakte an Wohnobjekten (oder allgemeine) oder zwei Kontakte am selben Mietverhältnis.";

/** Tabellen mit einer Spalte `kontaktId`, die umgehängt werden (Zuordnungen gesondert). */
export const VERWEISE = ["Aufgabe", "Schaden", "Email", "KontaktObjekt"] as const;

const MIT_OBJEKTEN = { objekte: { select: { wohnobjektId: true, fuerMieter: true, erstelltAm: true, wohnobjekt: { select: { name: true } } }, orderBy: [...ZUERST] } } satisfies Prisma.KontaktInclude;

/** Rechte an beiden und gleiche Art von Ort; liefert beide Kontakte. */
async function ladeBeide(client: Tx | typeof db, akteur: Akteur, id: string, andereId: string) {
  verlangeUnterangabeLoeschen(akteur);
  await verlangeKontakt(akteur, id, "aendern", client);
  if (id === andereId) throw new RegelFehler(MELDUNG_SELBER_KONTAKT);
  await verlangeKontaktLoeschen(akteur, andereId, client);
  const bleibt = await client.kontakt.findUnique({ where: { id }, include: MIT_OBJEKTEN });
  const weg = await client.kontakt.findUnique({ where: { id: andereId }, include: MIT_OBJEKTEN });
  if (!bleibt || !weg) throw new NichtGefundenFehler(UNBEKANNT_KONTAKT);
  if (bleibt.mietverhaeltnisId !== weg.mietverhaeltnisId) throw new RegelFehler(MELDUNG_VERSCHIEDENE_ORTE);
  return { bleibt, weg };
}

/** Kontakte, die in diesem aufgehen könnten: dieselbe Art von Ort und löschbar, nach Name. */
export async function kontakteZumZusammenfuehren(akteur: Akteur, id: string): Promise<{ id: string; text: string }[]> {
  verlangeUnterangabeLoeschen(akteur);
  await verlangeKontakt(akteur, id, "aendern");
  const s = await ladeSicht(akteur);
  const { mietverhaeltnisId } = await db.kontakt.findUniqueOrThrow({ where: { id }, select: { mietverhaeltnisId: true } });
  const liste = await db.kontakt.findMany({
    where: undBereich<Prisma.KontaktWhereInput>({ AND: [{ id: { not: id }, mietverhaeltnisId }, darfVerwalten(akteur) ? {} : { NOT: NUR_ADMIN_KONTAKT }] }, kontaktBedingung(s, "aendern")),
    select: { id: true, name: true, firma: true, rolle: true, objekte: { select: { wohnobjektId: true } } },
  });
  return liste
    .filter((k) => !s.bereich || k.objekte.every((o) => s.bereich!.objekte.aendern.has(o.wohnobjektId)))
    .map((k) => ({ id: k.id, text: [kontaktAnzeigeName(k), k.name ? k.firma : null, KONTAKT_ROLLE_BEZEICHNUNG[k.rolle]].filter(Boolean).join(" · ") }))
    .sort((a, b) => vergleicheText(a.text, b.text) || (a.id < b.id ? -1 : 1));
}

/** Vorschau: was bleibt, was übernommen wird, was entfällt und was umgehängt wird. Ändert nichts. */
export async function holeKontaktZusammenfuehrung(akteur: Akteur, id: string, andereId: string) {
  const { bleibt, weg } = await ladeBeide(db, akteur, id, andereId);
  const s = await ladeSicht(akteur);
  const amOrt = objektOderWohnungBedingung(s);
  const where = { kontaktId: andereId };
  const [aufgaben, schaeden, emails, aufgabenAlle, schaedenAlle, emailsAlle] = await Promise.all([
    db.aufgabe.count({ where: undBereich<Prisma.AufgabeWhereInput>(where, amOrt) }),
    db.schaden.count({ where: undBereich<Prisma.SchadenWhereInput>(where, amOrt) }),
    db.email.count({ where: undBereich<Prisma.EmailWhereInput>(where, emailBedingung(s)) }),
    db.aufgabe.count({ where }),
    db.schaden.count({ where }),
    db.email.count({ where }),
  ]);
  const schonDa = new Set(bleibt.objekte.map((o) => o.wohnobjektId));
  const kopf = (k: typeof bleibt) => ({ id: k.id, name: kontaktAnzeigeName(k), version: k.version });
  return {
    bleibt: kopf(bleibt),
    weg: kopf(weg),
    felder: planeZusammenfuehrung(bleibt, weg).felder,
    umgehaengt: {
      aufgaben,
      schaeden,
      emails,
      /** Vorgänge außerhalb der eigenen Sicht hängen auch um; genannt wird nur, dass es sie gibt */
      weitere: aufgabenAlle + schaedenAlle + emailsAlle > aufgaben + schaeden + emails,
      objekte: weg.objekte.filter((o) => !schonDa.has(o.wohnobjektId)).map((o) => ({ id: o.wohnobjektId, name: o.wohnobjekt.name, fuerMieter: o.fuerMieter })),
      doppelt: weg.objekte.filter((o) => schonDa.has(o.wohnobjektId)).map((o) => ({ id: o.wohnobjektId, name: o.wohnobjekt.name })),
    },
    /** wird erst durch das Zusammenführen für alle Objekte wählbar */
    wirdAllgemein: weg.fuerAlleObjekte && !bleibt.fuerAlleObjekte,
    /** Stammdaten des bleibenden, die Mieter danach sehen */
    fuerMieterSichtbar: weg.objekte.some((o) => o.fuerMieter && !schonDa.has(o.wohnobjektId)),
  };
}
export type KontaktZusammenfuehrung = Awaited<ReturnType<typeof holeKontaktZusammenfuehrung>>;

/** Führt `andereId` in `id` zusammen und löscht ihn; alles oder nichts. */
export async function fuehreKontakteZusammen(akteur: Akteur, id: string, andereId: string, versionen: { bleibt: unknown; weg: unknown }): Promise<void> {
  verlangeUnterangabeLoeschen(akteur);
  const [vBleibt, vWeg] = [pruefeVersion(versionen.bleibt), pruefeVersion(versionen.weg)];
  await db.$transaction(async (tx) => {
    // Sperren immer nach Id, damit zwei gegenläufige Aufrufe sich nicht blockieren
    for (const x of [...new Set([id, andereId])].sort()) await sperreKontakt(tx, x);
    const { bleibt, weg } = await ladeBeide(tx, akteur, id, andereId);
    if (bleibt.version !== vBleibt || weg.version !== vWeg) throw new KonfliktFehler();
    const { daten } = planeZusammenfuehrung(bleibt, weg);

    const auf = { where: { kontaktId: andereId }, data: { kontaktId: id, version: { increment: 1 } } };
    const aufgaben = await tx.aufgabe.updateMany(auf);
    const schaeden = await tx.schaden.updateMany(auf);
    const emails = await tx.email.updateMany(auf);
    const schonDa = new Set(bleibt.objekte.map((o) => o.wohnobjektId));
    const neu = weg.objekte.filter((o) => !schonDa.has(o.wohnobjektId));
    await tx.kontakt.delete({ where: { id: andereId } }); // seine Zuordnungen gehen mit (CASCADE)
    if (neu.length > 0) await tx.kontaktObjekt.createMany({ data: neu.map(({ wohnobjektId, fuerMieter, erstelltAm }) => ({ kontaktId: id, wohnobjektId, fuerMieter, erstelltAm })) });
    await tx.kontakt.update({
      where: { id },
      data: { ...daten, ...(daten.email ? markiereEmailHerkunft(akteur, bleibt.email, daten.email) : {}), ...(weg.fuerAlleObjekte ? { fuerAlleObjekte: true } : {}), ...(bleibt.mietverhaeltnisId ? { version: { increment: 1 } } : {}) },
    });
    if (!bleibt.mietverhaeltnisId) await fuehreZuordnungNach(tx, id);

    const name = (k: typeof bleibt) => k.name || k.firma;
    await auditEintrag(tx, akteur, "zusammenfuehren", "Kontakt", id, {
      name: name(bleibt),
      aufgegangen: andereId,
      aufgegangenName: name(weg),
      felder: Object.keys(daten),
      aufgaben: aufgaben.count,
      schaeden: schaeden.count,
      emails: emails.count,
      wohnobjektIds: neu.map((o) => o.wohnobjektId),
      ...(weg.fuerAlleObjekte && !bleibt.fuerAlleObjekte ? { jetztAllgemein: true } : {}),
    });
    await auditEintrag(tx, akteur, "loeschen", "Kontakt", andereId, { rolle: weg.rolle, name: name(weg), zusammengefuehrtMit: id });
  });
}
