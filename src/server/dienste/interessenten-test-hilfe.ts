// Hilfen für Datenbank-Tests der Interessenten (Paket „interessenten“). Nur in *.test.ts verwenden.

import type { InteressentPhase, InteressentStand } from "@/lib/interessenten/arten";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeInteressentAn, setzeInteressentStand } from "./interessenten";
import { erzeugeInteressentLink } from "./interessenten-links";
import { tokenAus } from "./mieter-test-hilfe";
import { legeVermieterangabenAn } from "./vermieterangaben";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

/** Betreiber als Vermieter, ein Objekt mit zwei freien Wohnungen. */
export async function interessentenBestand(admin: Akteur) {
  await legeVermieterangabenAn(admin, { name: "Vera Vermieter", anschrift: "Musterweg 1\n04109 Leipzig", email: "vera@example.com" });
  const objekt = await legeWohnobjektAn(admin, { name: "Haus am See", strasse: "Seeweg 1", plz: "12345", ort: "Berlin", notiz: "OBJEKT-GEHEIM" });
  const w1 = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 1", zimmer: "3", wohnflaecheQm: "72,5", notiz: "EINHEIT-GEHEIM" });
  const w2 = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 2" });
  return { objekt, w1, w2 };
}

export const version = async (id: string) => String((await db.interessent.findUniqueOrThrow({ where: { id } })).version);

export async function neuerInteressent(akteur: Akteur, wohnungId: string, stand: InteressentStand = "ANFRAGE", person = { vorname: "Mara", name: "Muster" }): Promise<string> {
  const { id } = await legeInteressentAn(akteur, wohnungId, { personen: [{ ...person, telefon: "0341 111" }], notiz: "INTERNE-NOTIZ" });
  if (stand !== "ANFRAGE") await setzeInteressentStand(akteur, id, await version(id), { stand, besichtigungAm: "2099-01-10" });
  return id;
}

export const LINK_EINGABE = { schwelle: "2490", einkommenArt: "SCHWELLE", anschrift: "ja", zimmer: "ja", kaltmiete: "650" };

export async function linkFuer(akteur: Akteur, id: string, phase: InteressentPhase, eingabe: Record<string, unknown> = {}): Promise<string> {
  return tokenAus((await erzeugeInteressentLink(akteur, id, phase, { ...LINK_EINGABE, ...eingabe })).pfad);
}
