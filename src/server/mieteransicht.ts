// „Mieterbereich ansehen“ (Paket „mieteradresse“): die Verwaltung sieht den Bereich eines Mieters so, wie er ihn sieht – im Eingang der Mieter,
// ohne ein Konto dort. Hier Token, Einlösen und die Ansicht selbst; der Link entsteht in dienste/mieteransicht.ts.
//
// - Der Link gilt 15 Minuten und einmal, die Ansicht danach noch einmal 15 Minuten, ohne Verlängerung. Gespeichert sind nur SHA-256-Werte.
// - Eigenes Cookie, kein Eintrag in `Session` und kein Nutzer: Der Akteur trägt Rolle MIETER, eine Nutzer-Id, die es nicht gibt, und
//   `nurAnsicht` mit genau dem Mietverhältnis dieses Mieters. Andere Zugänge desselben Menschen sind nicht dabei.
// - Nur lesen: Jeder Schreibweg des Mieterbereichs ruft `verlangeEigeneAnmeldung` auf, dazu lehnt `fuehreAus` jede Server Action ab.
// - Es gibt die Ansicht nur im Eingang der Mieter; die Verwaltung wertet das Cookie nie aus.

import { createHash, randomBytes } from "node:crypto";
import { istEingangFuerMieter } from "@/lib/mieter-eingang";
import { ANSICHT_MINUTEN } from "@/lib/mieteransicht";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";

export const ANSICHT_MS = ANSICHT_MINUTEN * 60_000;
const MUSTER = /^[A-Za-z0-9_-]{43}$/;

const hash = (zweck: "link" | "sitzung", token: string) => createHash("sha256").update(`mieteransicht-${zweck}:${token}`, "utf8").digest("hex");
const neuesToken = () => randomBytes(32).toString("base64url");

export function erzeugeAnsichtToken(): { token: string; hash: string } {
  const token = neuesToken();
  return { token, hash: hash("link", token) };
}

export const ansichtPfad = (token: string): string => `/ansicht/${token}`;

/** Für die Seite des Links: gilt er jetzt? Löst nichts ein. */
export async function ansichtLinkGilt(token: string, jetzt: Date = new Date()): Promise<boolean> {
  if (!istEingangFuerMieter() || !MUSTER.test(token)) return false;
  return (await db.mieterAnsicht.count({ where: { tokenHash: hash("link", token), eingeloestAm: null, laeuftAbAm: { gt: jetzt } } })) === 1;
}

/** Löst den Link ein; null bei jedem ungültigen, abgelaufenen oder schon benutzten Link. */
export async function loeseAnsichtEin(token: string, jetzt: Date = new Date()): Promise<{ sitzung: string; bis: Date; mietverhaeltnisId: string } | null> {
  if (!istEingangFuerMieter() || !MUSTER.test(token)) return null;
  const sitzung = neuesToken();
  const bis = new Date(jetzt.getTime() + ANSICHT_MS);
  return db.$transaction(async (tx) => {
    const { count } = await tx.mieterAnsicht.updateMany({
      where: { tokenHash: hash("link", token), eingeloestAm: null, laeuftAbAm: { gt: jetzt } },
      data: { eingeloestAm: jetzt, sitzungHash: hash("sitzung", sitzung), sitzungBis: bis },
    });
    if (count !== 1) return null;
    const a = await tx.mieterAnsicht.findUniqueOrThrow({ where: { tokenHash: hash("link", token) }, select: { id: true, mieterId: true, erstelltVonId: true, mieter: { select: { mietverhaeltnisId: true } } } });
    const { mietverhaeltnisId } = a.mieter;
    await tx.auditLog.create({
      data: { nutzerId: a.erstelltVonId, kanal: "WEB", aktion: "ansicht-einloesen", objektArt: "Mieter", objektId: a.mieterId, details: { ansichtId: a.id, mietverhaeltnisId } },
      select: { id: true },
    });
    return { sitzung, bis, mietverhaeltnisId };
  });
}

/** Der Akteur einer laufenden Ansicht zum Cookie-Wert; null, wenn sie abgelaufen oder beendet ist. */
export async function ansichtAkteur(sitzung: string | null, jetzt: Date = new Date()): Promise<Akteur | null> {
  if (!istEingangFuerMieter() || !sitzung || !MUSTER.test(sitzung)) return null;
  const a = await db.mieterAnsicht.findUnique({
    where: { sitzungHash: hash("sitzung", sitzung) },
    select: { id: true, sitzungBis: true, mieter: { select: { name: true, mietverhaeltnisId: true } } },
  });
  if (!a?.sitzungBis || a.sitzungBis.getTime() <= jetzt.getTime()) return null;
  return {
    art: "sitzung",
    nutzer: { id: `ansicht-${a.id}`, email: "", name: a.mieter.name, rolle: "MIETER", eingeschraenkt: false },
    nurAnsicht: { mietverhaeltnisId: a.mieter.mietverhaeltnisId, bis: a.sitzungBis },
  };
}

export async function beendeAnsicht(sitzung: string | null, jetzt: Date = new Date()): Promise<void> {
  if (!istEingangFuerMieter() || !sitzung || !MUSTER.test(sitzung)) return;
  await db.mieterAnsicht.updateMany({ where: { sitzungHash: hash("sitzung", sitzung), sitzungBis: { gt: jetzt } }, data: { sitzungBis: jetzt } });
}
