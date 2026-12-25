// Hinweis auf doppelte Kontakte beim Anlegen (Paket „kontakte“, Regel in src/lib/kontakte/dubletten.ts). Verglichen wird nur mit
// Kontakten, die die Person sehen darf: Ein gleicher Kontakt außerhalb ihres Bereichs wird nicht verraten. Der Hinweis
// verhindert nichts; anlegen darf man trotzdem.

import { DUBLETTEN_GRUND_TEXT, findeDubletten } from "@/lib/kontakte/dubletten";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { darfVerwalten, type Akteur } from "@/server/access/regeln";
import { kontaktBedingung, kontaktObjektBedingung, ladeSicht, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { pruefe } from "./gemeinsam";
import { leseKontaktZiel } from "./kontakte";
import { kontaktSchema } from "./kontakt-schemata";

/** Höchstens so viele Vorschläge; die mit den meisten Übereinstimmungen. */
const MAX = 5;

export interface MoeglicheDublette {
  id: string;
  name: string;
  firma: string | null;
  /** z. B. „gleiche E-Mail-Adresse, gleicher Name“ */
  grund: string;
  /** steht schon am gewählten Objekt */
  schonHier: boolean;
  /** lässt sich dem gewählten Objekt stattdessen zuordnen */
  zuordenbar: boolean;
}

/** Vorhandene Kontakte, die zu den Angaben eines neuen passen. `eingabe` wie bei `legeKontaktAn`. */
export async function moeglicheDubletten(akteur: Akteur, eingabe: unknown): Promise<MoeglicheDublette[]> {
  verlangeSchreiben(akteur);
  const ziel = leseKontaktZiel(eingabe);
  const neu = pruefe(kontaktSchema, eingabe);
  const s = await ladeSicht(akteur);
  const vorhandene = await db.kontakt.findMany({
    where: kontaktBedingung(s),
    select: { id: true, name: true, firma: true, email: true, telefon: true, mobil: true, mietverhaeltnisId: true, altWohnobjektId: true, objekte: { where: kontaktObjektBedingung(s), select: { wohnobjektId: true } } },
    orderBy: [{ erstelltAm: "asc" }, { id: "asc" }],
  });
  const gefunden = findeDubletten(neu, vorhandene).slice(0, MAX);
  const ids = gefunden.map((g) => g.kontakt.id);
  const aenderbar = new Set(
    (await db.kontakt.findMany({ where: undBereich<Prisma.KontaktWhereInput>({ id: { in: ids } }, kontaktBedingung(s, "aendern")), select: { id: true } })).map((k) => k.id),
  );
  const objektIds = ziel.art === "objekte" ? ziel.ids : [];
  return gefunden.map(({ kontakt: k, gruende }) => {
    const schonHier = ziel.art === "mietverhaeltnis" ? k.mietverhaeltnisId === ziel.id : objektIds.some((o) => k.objekte.some((x) => x.wohnobjektId === o));
    const allgemein = !k.mietverhaeltnisId && !k.altWohnobjektId;
    return {
      id: k.id,
      name: k.name,
      firma: k.firma,
      grund: gruende.map((g) => DUBLETTEN_GRUND_TEXT[g]).join(", "),
      schonHier,
      zuordenbar: objektIds.length === 1 && !schonHier && !k.mietverhaeltnisId && aenderbar.has(k.id) && (!allgemein || darfVerwalten(akteur)),
    };
  });
}
