// Passwort-Anmeldung der Mieter. Nur Nutzer mit Rolle MIETER und aktivem Zugang. Immer dieselbe Meldung,
// immer ein Hash (auch bei unbekannter Adresse), Sperre je Konto nach 5 Fehlversuchen, Begrenzung je Adresse
// und je Absender im Speicher. AuditLog ohne Passwort. Mit gesetzter Mieter-Adresse lehnt die Verwaltung jede Anmeldung so ab.

import type { Prisma } from "@/generated/prisma/client";
import { mieterwegeHier } from "@/lib/mieter-eingang";
import { db } from "@/server/db";
import { anmeldeBegrenzung } from "./begrenzung";
import { normalisiereEmail } from "./freischaltung";
import { platzhalterHash, PASSWORT_MAX, pruefePasswort } from "./passwort";
import { erstelleSitzung } from "./sitzung";
import { MIETER_SITZUNG_MS } from "./sitzungs-stand";
import { istGesperrt, nachFehlversuch } from "./sperre";

export const MELDUNG_ANMELDUNG = "E-Mail-Adresse oder Passwort sind falsch, oder der Zugang ist gesperrt.";
export const MELDUNG_ZU_VIELE = "Zu viele Anmeldeversuche. Bitte in einigen Minuten erneut versuchen.";

export type AnmeldeErgebnis =
  | { ok: true; sessionToken: string; expires: Date; zweiterFaktor: boolean }
  | { ok: false; meldung: string };

async function protokolliere(userId: string, aktion: string, details?: Prisma.InputJsonValue) {
  await db.auditLog.create({ data: { nutzerId: userId, kanal: "WEB", aktion, objektArt: "User", objektId: userId, details }, select: { id: true } });
}

export async function meldeMieterAn(
  eingabe: { email: string; passwort: string },
  absender: string,
  jetzt: Date = new Date(),
): Promise<AnmeldeErgebnis> {
  const email = normalisiereEmail(String(eingabe.email ?? "")).slice(0, 254);
  const passwort = String(eingabe.passwort ?? "").slice(0, PASSWORT_MAX * 4);
  const proAdresse = anmeldeBegrenzung.anmeldungJeAdresse.pruefe(email, jetzt.getTime());
  const proAbsender = anmeldeBegrenzung.anmeldungJeAbsender.pruefe(absender, jetzt.getTime());
  if (!proAdresse.erlaubt || !proAbsender.erlaubt) return { ok: false, meldung: MELDUNG_ZU_VIELE };

  const nutzer = email
    ? await db.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: {
          id: true,
          rolle: true,
          passwortHash: true,
          gesperrtBis: true,
          totpAktivSeit: true,
          mieterZugaenge: { where: { gesperrtAm: null }, select: { id: true }, take: 1 },
        },
      })
    : null;
  // Immer einen Hash rechnen, damit die Antwortzeit nicht verrät, ob es das Konto gibt.
  const passt = await pruefePasswort(passwort, nutzer?.passwortHash ?? (await platzhalterHash()));
  if (!nutzer) return { ok: false, meldung: MELDUNG_ANMELDUNG };

  if (nutzer.rolle !== "MIETER" || !nutzer.passwortHash) {
    await protokolliere(nutzer.id, "anmelden-fehlgeschlagen", { grund: "kein-mieter-konto" });
    return { ok: false, meldung: MELDUNG_ANMELDUNG };
  }
  if (!mieterwegeHier()) {
    await protokolliere(nutzer.id, "anmelden-fehlgeschlagen", { grund: "nur-mieter-adresse" });
    return { ok: false, meldung: MELDUNG_ANMELDUNG };
  }
  if (istGesperrt(nutzer.gesperrtBis, jetzt)) {
    await protokolliere(nutzer.id, "anmelden-fehlgeschlagen", { grund: "konto-gesperrt" });
    return { ok: false, meldung: MELDUNG_ANMELDUNG };
  }
  if (!passt) {
    const gesperrt = await db.$transaction(async (tx) => {
      const [stand] = await tx.$queryRaw<{ fehlversuche: number }[]>`
        SELECT fehlversuche FROM "User" WHERE id = ${nutzer.id} FOR UPDATE`;
      const neu = nachFehlversuch(stand?.fehlversuche ?? 0, jetzt);
      await tx.user.update({ where: { id: nutzer.id }, data: { fehlversuche: neu.fehlversuche, gesperrtBis: neu.gesperrtBis } });
      return neu.neuGesperrt;
    });
    await protokolliere(nutzer.id, "anmelden-fehlgeschlagen", { grund: "passwort" });
    if (gesperrt) await protokolliere(nutzer.id, "konto-gesperrt", { minuten: 15 });
    return { ok: false, meldung: MELDUNG_ANMELDUNG };
  }
  if (nutzer.mieterZugaenge.length === 0) {
    await protokolliere(nutzer.id, "anmelden-fehlgeschlagen", { grund: "zugang-gesperrt" });
    return { ok: false, meldung: MELDUNG_ANMELDUNG };
  }

  const sitzung = await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: nutzer.id }, data: { fehlversuche: 0, gesperrtBis: null, letzteAnmeldungAm: jetzt } });
    const s = await erstelleSitzung(tx, nutzer.id, MIETER_SITZUNG_MS);
    await tx.auditLog.create({
      data: { nutzerId: nutzer.id, kanal: "WEB", aktion: "anmelden", objektArt: "User", objektId: nutzer.id, details: { art: "passwort" } },
      select: { id: true },
    });
    return s;
  });
  return { ok: true, ...sitzung, zweiterFaktor: Boolean(nutzer.totpAktivSeit) };
}
