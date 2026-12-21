// Hilfen für Datenbank-Tests der Schnittstellen. Nur in *.test.ts verwenden.

import { beforeAll, beforeEach } from "vitest";
import type { Akteur, Rolle } from "@/server/access/regeln";
import { db } from "@/server/db";
import { legeApiKeyAn } from "@/server/dienste/api-keys";
import { mitLeererDatenbank } from "@/server/dienste/test-hilfe";

export const ADMIN_EMAIL = "admin@schnittstellen.test";

export interface TestNutzer {
  id: string;
  email: string;
  sitzung: Akteur;
}

/** Leert Fachtabellen, Keys, Einladungen und Nutzer; legt Admin, Bearbeiter und Betrachter neu an. */
export function mitNutzern(): { admin: TestNutzer; editor: TestNutzer; viewer: TestNutzer } {
  const nutzer = {} as { admin: TestNutzer; editor: TestNutzer; viewer: TestNutzer };
  beforeAll(() => {
    process.env.ADMIN_EMAILS = ADMIN_EMAIL;
  });
  mitLeererDatenbank();
  beforeEach(async () => {
    await db.$executeRawUnsafe(`TRUNCATE "ApiKey", "Einladung", "Session", "Account", "User" CASCADE`);
    const anlegen = async (rolle: Rolle, email: string): Promise<TestNutzer> => {
      if (email !== ADMIN_EMAIL) await db.einladung.create({ data: { email, rolle } });
      const u = await db.user.create({ data: { email, name: rolle, rolle } });
      return { id: u.id, email, sitzung: { art: "sitzung", nutzer: { id: u.id, email, name: rolle, rolle, eingeschraenkt: false } } };
    };
    nutzer.admin = await anlegen("ADMIN", ADMIN_EMAIL);
    nutzer.editor = await anlegen("EDITOR", "editor@schnittstellen.test");
    nutzer.viewer = await anlegen("VIEWER", "viewer@schnittstellen.test");
  });
  return nutzer;
}

export async function neuerKey(n: TestNutzer, scope: "READ" | "WRITE", name = `Key ${scope}`) {
  const { key, eintrag } = await legeApiKeyAn(n.sitzung, { name, scope });
  return { key, id: eintrag.id, praefix: eintrag.praefix };
}
