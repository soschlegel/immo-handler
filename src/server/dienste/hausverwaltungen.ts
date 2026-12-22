import { NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { hausverwaltungBedingung, ladeSicht, undBereich, wohnobjektBedingung } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { markiereEmailHerkunft } from "@/server/gmail/adress-herkunft";
import { pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import { hausverwaltungSchema } from "./schemata";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";

const UNBEKANNT = "Diese Hausverwaltung gibt es nicht.";

// Eingeschränkte Sicht (Paket „zugang“): sichtbar, wenn mit einem sichtbaren Wohnobjekt verknüpft (oder selbst
// angelegt und noch ohne Objekt); ändern nur, wenn alle ihre Wohnobjekte im Bereich mit Änderungsrecht liegen;
// fremde Objekte werden weder genannt noch gezählt.

export async function listeHausverwaltungen(akteur: Akteur, blatt?: Blatt) {
  verlangeLesen(akteur);
  const sicht = await ladeSicht(akteur);
  const objekte = wohnobjektBedingung(sicht);
  const where = hausverwaltungBedingung(sicht);
  await zaehleFuerBlatt(blatt, () => db.hausverwaltung.count({ where }));
  return db.hausverwaltung.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    ...blattAbfrage(blatt),
    include: { _count: { select: { wohnobjekte: objekte ? { where: objekte } : true } } },
  });
}

/** Wirft 404 außerhalb des Bereichs, 403, wenn nur lesbar. Uneingeschränkt: keine Abfrage. */
async function verlangeHausverwaltung(akteur: Akteur, id: string, recht: "lesen" | "aendern") {
  const sicht = await ladeSicht(akteur);
  if (!sicht.bereich) return;
  const treffer = (r: "lesen" | "aendern") =>
    db.hausverwaltung.count({ where: undBereich({ id }, hausverwaltungBedingung(sicht, r)) }).then((n) => n > 0);
  if (await treffer(recht)) return;
  if (recht === "lesen" || !(await treffer("lesen"))) throw new NichtGefundenFehler(UNBEKANNT);
  throw new VerbotenFehler("Diese Hausverwaltung betreut auch Objekte außerhalb Ihres Bereichs und ist für Sie nur lesbar.");
}

export async function holeHausverwaltung(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  await verlangeHausverwaltung(akteur, id, "lesen");
  const sicht = await ladeSicht(akteur);
  const einheiten = sicht.bereich ? { where: { id: { in: [...sicht.bereich.wohnungen.lesen] } } } : true;
  const hv = await db.hausverwaltung.findUnique({
    where: { id },
    include: {
      wohnobjekte: {
        where: wohnobjektBedingung(sicht),
        orderBy: { name: "asc" },
        include: { _count: { select: { wohnungen: einheiten } } },
      },
    },
  });
  if (!hv) throw new NichtGefundenFehler(UNBEKANNT);
  return hv;
}

/** Darf der Akteur diese Hausverwaltung ändern? Für den Knopf „Bearbeiten“ (der Dienst prüft beim Ändern selbst). */
export async function darfHausverwaltungAendern(akteur: Akteur, id: string): Promise<boolean> {
  verlangeLesen(akteur);
  await verlangeHausverwaltung(akteur, id, "lesen");
  if (!darfSchreiben(akteur)) return false;
  return verlangeHausverwaltung(akteur, id, "aendern").then(
    () => true,
    () => false,
  );
}

export async function legeHausverwaltungAn(akteur: Akteur, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefe(hausverwaltungSchema, eingabe);
  return db.$transaction(async (tx) => {
    const hv = await tx.hausverwaltung.create({ data: { ...daten, ...markiereEmailHerkunft(akteur, undefined, daten.email) } });
    await auditEintrag(tx, akteur, "anlegen", "Hausverwaltung", hv.id, { name: hv.name });
    return hv;
  });
}

export async function aendereHausverwaltung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(hausverwaltungSchema, eingabe);
  await verlangeHausverwaltung(akteur, id, "aendern");
  return db.$transaction(async (tx) => {
    const alt = await tx.hausverwaltung.findUnique({ where: { id }, select: { email: true } });
    const { count } = await tx.hausverwaltung.updateMany({
      where: { id, version },
      data: { ...daten, ...markiereEmailHerkunft(akteur, alt?.email ?? null, daten.email), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.hausverwaltung.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "aendern", "Hausverwaltung", id, { felder: Object.keys(daten) });
    return tx.hausverwaltung.findUniqueOrThrow({ where: { id } });
  });
}

export async function loescheHausverwaltung(akteur: Akteur, id: string) {
  verlangeVerwalten(akteur);
  await db.$transaction(async (tx) => {
    const hv = await tx.hausverwaltung.findUnique({
      where: { id },
      include: { _count: { select: { wohnobjekte: true, emails: true, emailRegeln: true } } },
    });
    if (!hv) throw new NichtGefundenFehler(UNBEKANNT);
    pruefeLoeschbar("Die Hausverwaltung", [
      [hv._count.wohnobjekte, "Wohnobjekt", "Wohnobjekte"],
      [hv._count.emails, "E-Mail", "E-Mails"],
      [hv._count.emailRegeln, "E-Mail-Regel", "E-Mail-Regeln"],
    ]);
    await tx.hausverwaltung.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Hausverwaltung", id, { name: hv.name });
  });
}
