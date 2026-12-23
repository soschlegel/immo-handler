// Personen freischalten (Entwurf Abschnitt 4): Einladungen anlegen, Rollen ändern, aussperren.
// Alles nur für ADMIN über die Web-Sitzung (`verlangeVerwalten`), nie über API-Keys.

import { z } from "zod";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeVerwalten } from "@/server/access/pruefen";
import { VERWALTER_ROLLEN, type Akteur, type Rolle } from "@/server/access/regeln";
import { istMieterKonto } from "@/server/anmeldung/abgleich";
import { normalisiereEmail } from "@/server/anmeldung/freischaltung";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { merkeHinweiseVor } from "@/server/erinnerungen/vormerken";
import { adminEmails } from "@/server/umgebung";
import { istDoppelt, pruefe } from "./gemeinsam";
import { MELDUNG_ADMIN_EMAILS, pruefeAenderung, zaehleAdmins } from "./nutzer-regeln";
import { schreibeZugang, zugangSchema } from "./zugang";

const UNBEKANNT = "Für diese Adresse gibt es keine Einladung.";

const emailSchema = z
  .string({ error: "Bitte eine E-Mail-Adresse angeben." })
  .trim()
  .min(1, "Bitte eine E-Mail-Adresse angeben.")
  .max(254, "Die Adresse ist zu lang.")
  .pipe(z.email("Bitte eine gültige E-Mail-Adresse angeben."))
  .transform(normalisiereEmail);
const rolleSchema = z.enum(VERWALTER_ROLLEN, { error: "Bitte eine Rolle wählen." });

const einladenSchema = z.object({ email: emailSchema, rolle: rolleSchema });
const rolleAendernSchema = z.object({ email: emailSchema, rolle: rolleSchema });
const aussperrenSchema = z.object({ email: emailSchema });

/** Woher die Rolle kommt; „mieter“: Mieter-Konto (Zugang über ein Mietverhältnis, nie Verwalter). */
export type Quelle = "admin-emails" | "einladung" | "keine" | "mieter";

export interface Person {
  email: string;
  name: string | null;
  /** Wirksame Rolle laut Freischaltung; null, wenn ausgesperrt. */
  rolle: Rolle | null;
  quelle: Quelle;
  nutzerId: string | null;
  anbieter: string[];
  /** Letzte erfolgreiche Anmeldung (OAuth, Passwort, Test-Anmeldung); null, wenn seit 0.2.14 keine erfasst ist. */
  letzteAnmeldung: Date | null;
  aktiveKeys: number;
  istSelbst: boolean;
  /** eingeschränkte Sicht (Paket „zugang“); nie bei ADMIN */
  eingeschraenkt: boolean;
  /** Id der Einladung (Seite „Zugriff“ der Person); null ohne Einladung */
  einladungId: string | null;
  /** Paket „einstieg2“: eingeschränkt, aber weder Eigentümer noch Freigabe gewählt (sieht nichts) */
  ohneZuordnung: boolean;
}

/**
 * Alle Personen: Nutzer zusammengeführt mit Einladungen und ADMIN_EMAILS (auch solche, die sich noch nie
 * angemeldet haben, und ausgesperrte Nutzer ohne Einladung). Sortiert: Administratoren, dann nach Adresse.
 */
export async function listePersonen(akteur: Akteur): Promise<Person[]> {
  verlangeVerwalten(akteur);
  const jetzt = new Date();
  const [nutzer, einladungen] = await Promise.all([
    db.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        rolle: true,
        accounts: { select: { provider: true } },
        letzteAnmeldungAm: true,
        _count: {
          select: {
            apiKeys: { where: { widerrufenAm: null, OR: [{ laeuftAbAm: null }, { laeuftAbAm: { gt: jetzt } }] } },
          },
        },
      },
    }),
    db.einladung.findMany({ select: { id: true, email: true, rolle: true, eingeschraenkt: true, _count: { select: { eigentuemer: true, freigaben: true } } } }),
  ]);
  const admins = adminEmails();
  const einladungNach = new Map(einladungen.map((e) => [normalisiereEmail(e.email), e.rolle]));
  const einladungDaten = new Map(einladungen.map((e) => [normalisiereEmail(e.email), e]));
  const nutzerNach = new Map(nutzer.map((n) => [normalisiereEmail(n.email), n]));
  const alle = new Set([...admins, ...einladungNach.keys(), ...nutzerNach.keys()]);
  const selbst = normalisiereEmail(akteur.nutzer.email);

  const personen = [...alle].map((email): Person => {
    const n = nutzerNach.get(email);
    const quelle: Quelle =
      n?.rolle === "MIETER"
        ? "mieter"
        : admins.includes(email)
          ? "admin-emails"
          : einladungNach.has(email)
            ? "einladung"
            : "keine";
    return {
      email,
      name: n?.name ?? null,
      rolle: quelle === "mieter" ? "MIETER" : quelle === "admin-emails" ? "ADMIN" : (einladungNach.get(email) ?? null),
      quelle,
      nutzerId: n?.id ?? null,
      anbieter: [...new Set(n?.accounts.map((a) => a.provider) ?? [])].sort(),
      letzteAnmeldung: n?.letzteAnmeldungAm ?? null,
      aktiveKeys: n?._count.apiKeys ?? 0,
      istSelbst: email === selbst,
      eingeschraenkt: quelle === "einladung" && einladungDaten.get(email)?.rolle !== "ADMIN" && einladungDaten.get(email)?.eingeschraenkt === true,
      ohneZuordnung: (() => {
        const e = einladungDaten.get(email);
        return quelle === "einladung" && !!e && e.rolle !== "ADMIN" && e.eingeschraenkt && e._count.eigentuemer === 0 && e._count.freigaben === 0;
      })(),
      einladungId: quelle === "einladung" ? (einladungDaten.get(email)?.id ?? null) : null,
    };
  });
  const rang = (p: Person) => (p.rolle === "ADMIN" ? 0 : p.quelle === "mieter" ? 3 : p.rolle ? 1 : 2);
  return personen.sort((a, b) => rang(a) - rang(b) || a.email.localeCompare(b.email));
}

/** Sperrt die Einladungen gegen gleichzeitige Änderungen (Regel „mindestens ein Admin“). */
async function sperreEinladungen(tx: Tx) {
  await tx.$executeRawUnsafe(`LOCK TABLE "Einladung" IN SHARE ROW EXCLUSIVE MODE`);
}

async function anzahlAdmins(tx: Tx, admins: string[]) {
  const einladungen = await tx.einladung.findMany({ where: { rolle: "ADMIN" }, select: { email: true, rolle: true } });
  return zaehleAdmins(admins, einladungen.map((e) => ({ ...e, email: normalisiereEmail(e.email) })));
}

const nutzerMitEmail = (email: string) => ({ email: { equals: email, mode: "insensitive" as const } });

/**
 * Schaltet eine Adresse mit Rolle frei. Gibt es schon einen Nutzer dazu, bekommt er die Rolle sofort. Optional
 * (Paket „zugang“) gleich mit eingeschränkter Sicht, Eigentümern und Freigaben (`eingeschraenkt`, `eigentuemerIds`,
 * `freigaben`), damit sie schon bei der ersten Anmeldung gelten.
 */
export async function ladeEin(akteur: Akteur, eingabe: unknown) {
  verlangeVerwalten(akteur);
  const daten = pruefe(einladenSchema, eingabe);
  const zugang = pruefe(zugangSchema, eingabe);
  if (adminEmails().includes(daten.email)) {
    throw new EingabeFehler({ email: "Diese Adresse steht in ADMIN_EMAILS und ist schon als Administrator freigeschaltet." });
  }
  if (await istMieterKonto(daten.email)) {
    throw new EingabeFehler({
      email: "Zu dieser Adresse gibt es ein Mieter-Konto. Mieter-Konten lassen sich nicht zu Verwaltern machen.",
    });
  }
  try {
    return await db.$transaction(async (tx) => {
      await sperreEinladungen(tx);
      const einladung = await tx.einladung.create({ data: { email: daten.email, rolle: daten.rolle } });
      await tx.user.updateMany({ where: nutzerMitEmail(daten.email), data: { rolle: daten.rolle } });
      await merkeHinweiseVor(tx, daten.email);
      await auditEintrag(tx, akteur, "einladen", "Einladung", einladung.id, { email: daten.email, rolle: daten.rolle });
      if (zugang.eingeschraenkt || zugang.eigentuemerIds.length > 0 || zugang.freigaben.length > 0) {
        await schreibeZugang(tx, akteur, einladung, zugang);
        return tx.einladung.findUniqueOrThrow({ where: { id: einladung.id } });
      }
      return einladung;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ email: "Diese Adresse ist bereits freigeschaltet." });
    throw fehler;
  }
}

/** Ändert die Rolle einer freigeschalteten Person: Einladung und Nutzer in einer Transaktion, wirkt sofort. */
export async function aendereRolle(akteur: Akteur, eingabe: unknown) {
  verlangeVerwalten(akteur);
  const daten = pruefe(rolleAendernSchema, eingabe);
  const admins = adminEmails();
  if (admins.includes(daten.email)) throw new RegelFehler(MELDUNG_ADMIN_EMAILS);
  return db.$transaction(async (tx) => {
    await sperreEinladungen(tx);
    const einladung = await tx.einladung.findUnique({ where: { email: daten.email } });
    if (!einladung) throw new NichtGefundenFehler(UNBEKANNT);
    const meldung = pruefeAenderung({
      akteurEmail: normalisiereEmail(akteur.nutzer.email),
      zielEmail: daten.email,
      zielRolleVorher: einladung.rolle,
      neueRolle: daten.rolle,
      adminEmails: admins,
      anzahlAdmins: await anzahlAdmins(tx, admins),
    });
    if (meldung) throw new RegelFehler(meldung);
    if (einladung.rolle === daten.rolle) return einladung;
    // Administratoren sehen immer alles (Paket „zugang“): die Einschränkung entfällt mit der Rolle ADMIN.
    const neu = await tx.einladung.update({
      where: { id: einladung.id },
      data: { rolle: daten.rolle, ...(daten.rolle === "ADMIN" ? { eingeschraenkt: false } : {}), version: { increment: 1 } },
    });
    await tx.user.updateMany({ where: nutzerMitEmail(daten.email), data: { rolle: daten.rolle } });
    await merkeHinweiseVor(tx, daten.email);
    await auditEintrag(tx, akteur, "rolle-aendern", "Einladung", einladung.id, {
      email: daten.email,
      vorher: einladung.rolle,
      nachher: daten.rolle,
    });
    return neu;
  });
}

/**
 * Sperrt eine Person aus: entfernt die Einladung, beendet alle Sitzungen und widerruft alle aktiven API-Keys,
 * alles in einer Transaktion. Der Nutzer-Datensatz bleibt (Bezug im AuditLog), seine Rolle fällt auf VIEWER.
 */
export async function sperreAus(akteur: Akteur, eingabe: unknown) {
  verlangeVerwalten(akteur);
  const daten = pruefe(aussperrenSchema, eingabe);
  const admins = adminEmails();
  if (admins.includes(daten.email)) throw new RegelFehler(MELDUNG_ADMIN_EMAILS);
  return db.$transaction(async (tx) => {
    await sperreEinladungen(tx);
    const einladung = await tx.einladung.findUnique({ where: { email: daten.email } });
    if (!einladung) throw new NichtGefundenFehler(UNBEKANNT);
    const meldung = pruefeAenderung({
      akteurEmail: normalisiereEmail(akteur.nutzer.email),
      zielEmail: daten.email,
      zielRolleVorher: einladung.rolle,
      neueRolle: null,
      adminEmails: admins,
      anzahlAdmins: await anzahlAdmins(tx, admins),
    });
    if (meldung) throw new RegelFehler(meldung);

    await tx.einladung.delete({ where: { id: einladung.id } });
    const nutzer = await tx.user.findMany({ where: nutzerMitEmail(daten.email), select: { id: true } });
    const ids = nutzer.map((n) => n.id);
    const sitzungen = await tx.session.deleteMany({ where: { userId: { in: ids } } });
    const jetzt = new Date();
    const keys = await tx.apiKey.findMany({
      where: { nutzerId: { in: ids }, widerrufenAm: null },
      select: { id: true, name: true, praefix: true, nutzerId: true },
    });
    if (keys.length > 0) {
      await tx.apiKey.updateMany({
        where: { id: { in: keys.map((k) => k.id) } },
        data: { widerrufenAm: jetzt, version: { increment: 1 } },
      });
    }
    await tx.user.updateMany({ where: { id: { in: ids } }, data: { rolle: "VIEWER" } });

    for (const k of keys) {
      await auditEintrag(tx, akteur, "widerrufen", "ApiKey", k.id, {
        name: k.name,
        praefix: k.praefix,
        nutzerId: k.nutzerId,
        grund: "aussperren",
      });
    }
    await auditEintrag(tx, akteur, "aussperren", "Einladung", einladung.id, {
      email: daten.email,
      rolleVorher: einladung.rolle,
      beendeteSitzungen: sitzungen.count,
      widerrufeneKeys: keys.map((k) => k.praefix),
    });
    return { sitzungen: sitzungen.count, keys: keys.length };
  });
}
