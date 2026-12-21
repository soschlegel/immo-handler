// API-Keys (Entwurf Abschnitt 9). Verwalten nur über die Web-Sitzung: jeder seine eigenen Keys,
// ADMIN sieht und widerruft alle. Gespeichert werden nur Hash und Präfix; der Key selbst geht
// genau einmal an die anlegende Person zurück und erscheint weder im AuditLog noch in Logs.

import { z } from "zod";
import { heute, leseDatum } from "@/lib/datum";
import { NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { minimaleRolle, type Akteur } from "@/server/access/regeln";
import { freischaltungFuer } from "@/server/anmeldung/abgleich";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import {
  endeDesTagesBerlin,
  erzeugeKey,
  hashKey,
  keyIstGueltig,
  nutzungFaellig,
  NUTZUNG_INTERVALL_MS,
  siehtAusWieKey,
} from "@/server/schnittstellen/key-format";
import { istDoppelt, pruefe } from "./gemeinsam";
import { pflichtText } from "./schemata";

/** Höchstzahl aktiver (nicht widerrufener, nicht abgelaufener) Keys je Nutzer. */
export const MAX_AKTIVE_KEYS = 20;
const UNBEKANNT = "Diesen API-Key gibt es nicht.";

/** Felder, die nach außen gehen – nie `hash`. */
const AUSWAHL = {
  id: true,
  name: true,
  praefix: true,
  scope: true,
  laeuftAbAm: true,
  zuletztGenutztAm: true,
  widerrufenAm: true,
  erstelltAm: true,
  nutzerId: true,
  nutzer: { select: { email: true, name: true } },
} as const;

const anlegenSchema = z.object({
  name: pflichtText("Bitte einen Namen angeben, z. B. „Claude Desktop“.", 100),
  scope: z.enum(["READ", "WRITE"], { error: "Bitte Lesen oder Lesen und Schreiben wählen." }),
  laeuftAb: z
    .string()
    .trim()
    .nullish()
    .transform((s, ctx) => {
      if (!s) return null;
      const d = leseDatum(s);
      if (!d) {
        ctx.addIssue({ code: "custom", message: "Bitte ein gültiges Datum angeben." });
        return z.NEVER;
      }
      if (d.getTime() < heute().getTime()) {
        ctx.addIssue({ code: "custom", message: "Das Ablaufdatum darf nicht in der Vergangenheit liegen." });
        return z.NEVER;
      }
      return endeDesTagesBerlin(d);
    }),
});

/** Keys verwalten geht nur in der Web-Sitzung, nie mit einem Key. Mieter haben keine API-Keys. */
function verlangeSitzung(akteur: Akteur) {
  if (akteur.art !== "sitzung") {
    throw new VerbotenFehler("API-Keys lassen sich nur in der Web-Oberfläche verwalten.");
  }
  if (akteur.nutzer.rolle === "MIETER") throw new VerbotenFehler("Mieter-Konten haben keine API-Keys.");
  return akteur;
}

function aktivBedingung(jetzt: Date) {
  return { widerrufenAm: null, OR: [{ laeuftAbAm: null }, { laeuftAbAm: { gt: jetzt } }] };
}

/** Eigene Keys; ADMIN sieht alle (mit Nutzer). Neueste zuerst, ohne Hash. */
export async function listeApiKeys(akteur: Akteur) {
  const a = verlangeSitzung(akteur);
  return db.apiKey.findMany({
    where: a.nutzer.rolle === "ADMIN" ? {} : { nutzerId: a.nutzer.id },
    orderBy: [{ widerrufenAm: { sort: "desc", nulls: "first" } }, { erstelltAm: "desc" }],
    select: AUSWAHL,
  });
}

/** Legt einen Key für die angemeldete Person an. Rückgabe enthält den Key genau dieses eine Mal. */
export async function legeApiKeyAn(akteur: Akteur, eingabe: unknown) {
  const a = verlangeSitzung(akteur);
  const daten = pruefe(anlegenSchema, eingabe);
  for (let versuch = 0; ; versuch++) {
    const neu = erzeugeKey();
    try {
      const eintrag = await db.$transaction(async (tx) => {
        // Nutzer sperren, damit gleichzeitige Anlagen die Grenze nicht überholen.
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${a.nutzer.id} FOR UPDATE`;
        const aktiv = await tx.apiKey.count({ where: { nutzerId: a.nutzer.id, ...aktivBedingung(new Date()) } });
        if (aktiv >= MAX_AKTIVE_KEYS) {
          throw new RegelFehler(`Höchstens ${MAX_AKTIVE_KEYS} aktive API-Keys je Person. Bitte zuerst einen widerrufen.`);
        }
        const k = await tx.apiKey.create({
          data: {
            nutzerId: a.nutzer.id,
            name: daten.name,
            scope: daten.scope,
            laeuftAbAm: daten.laeuftAb,
            praefix: neu.praefix,
            hash: neu.hash,
          },
          select: AUSWAHL,
        });
        await auditEintrag(tx, akteur, "anlegen", "ApiKey", k.id, {
          name: k.name,
          praefix: k.praefix,
          scope: k.scope,
          laeuftAbAm: k.laeuftAbAm?.toISOString() ?? null,
        });
        return k;
      });
      return { key: neu.key, eintrag };
    } catch (fehler) {
      // Präfix-Kollision (äußerst selten): mit neuem Zufall wiederholen.
      if (istDoppelt(fehler) && versuch < 3) continue;
      throw fehler;
    }
  }
}

/** Widerruft einen Key. Fremde Keys nur als ADMIN; sonst 404 (nicht offenlegen). Wiederholung ist harmlos. */
export async function widerrufeApiKey(akteur: Akteur, id: string) {
  const a = verlangeSitzung(akteur);
  return db.$transaction(async (tx) => {
    const k = await tx.apiKey.findUnique({ where: { id }, select: AUSWAHL });
    if (!k || (k.nutzerId !== a.nutzer.id && a.nutzer.rolle !== "ADMIN")) throw new NichtGefundenFehler(UNBEKANNT);
    if (k.widerrufenAm) return k;
    const neu = await tx.apiKey.update({
      where: { id },
      data: { widerrufenAm: new Date(), version: { increment: 1 } },
      select: AUSWAHL,
    });
    await auditEintrag(tx, akteur, "widerrufen", "ApiKey", id, {
      name: k.name,
      praefix: k.praefix,
      ...(k.nutzerId !== a.nutzer.id ? { nutzerId: k.nutzerId } : {}),
    });
    return neu;
  });
}

/**
 * Prüft einen Key aus einer Anfrage. Liefert den Akteur oder null (unbekannt, widerrufen, abgelaufen,
 * Person nicht mehr freigeschaltet). Die Rolle wird bei jeder Anfrage frisch bestimmt: das Minimum aus
 * gespeicherter Rolle und aktueller Freischaltung (ADMIN_EMAILS, Einladung), so wirkt eine Herabstufung
 * sofort und nicht erst bei der nächsten Anmeldung.
 */
export async function pruefeApiKey(key: string, jetzt: Date = new Date()): Promise<Akteur | null> {
  if (!siehtAusWieKey(key)) return null;
  return akteurAusEintrag(await db.apiKey.findUnique({ where: { hash: hashKey(key) }, select: KEY_PRUEFEN }), jetzt);
}

/**
 * Akteur zu einem gespeicherten Key (per Id), mit denselben Prüfungen wie `pruefeApiKey` (widerrufen, abgelaufen,
 * Mieter, Freischaltung, Rolle frisch bestimmt). Für die Upload-Adressen: Beim Einlösen wird der Akteur aus dem Key
 * der Anforderung neu aufgebaut. Null, wenn der Key nicht mehr gilt.
 */
export async function akteurAusApiKeyId(id: string, jetzt: Date = new Date()): Promise<Akteur | null> {
  return akteurAusEintrag(await db.apiKey.findUnique({ where: { id }, select: KEY_PRUEFEN }), jetzt);
}

const KEY_PRUEFEN = {
  id: true,
  praefix: true,
  scope: true,
  laeuftAbAm: true,
  widerrufenAm: true,
  zuletztGenutztAm: true,
  nutzer: { select: { id: true, email: true, name: true, rolle: true } },
} as const;

type KeyEintrag = {
  id: string;
  praefix: string;
  scope: "READ" | "WRITE";
  laeuftAbAm: Date | null;
  widerrufenAm: Date | null;
  zuletztGenutztAm: Date | null;
  nutzer: { id: string; email: string; name: string | null; rolle: Akteur["nutzer"]["rolle"] };
};

async function akteurAusEintrag(k: KeyEintrag | null, jetzt: Date): Promise<Akteur | null> {
  if (!k || !keyIstGueltig(k, jetzt)) return null;
  // Mieter-Konten haben nie Zugang über REST oder MCP, auch nicht mit einem alten Key.
  if (k.nutzer.rolle === "MIETER") return null;
  const freischaltung = await freischaltungFuer(k.nutzer.email, true);
  if (!freischaltung.erlaubt) return null;
  const rolle = minimaleRolle(k.nutzer.rolle, freischaltung.rolle);

  if (nutzungFaellig(k.zuletztGenutztAm, jetzt)) {
    const grenze = new Date(jetzt.getTime() - NUTZUNG_INTERVALL_MS);
    await db.apiKey.updateMany({
      where: { id: k.id, OR: [{ zuletztGenutztAm: null }, { zuletztGenutztAm: { lte: grenze } }] },
      data: { zuletztGenutztAm: jetzt },
    });
  }

  return {
    art: "key",
    nutzer: {
      id: k.nutzer.id,
      email: k.nutzer.email,
      name: k.nutzer.name,
      rolle,
      // Keys erben die Einschränkung ihres Nutzers (zusätzlich zum Scope), je Anfrage frisch.
      eingeschraenkt: freischaltung.eingeschraenkt && rolle !== "ADMIN",
    },
    scope: k.scope,
    keyPraefix: k.praefix,
  };
}
