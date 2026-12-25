// Datenbank-Tests: persönliche Einstellungen der Oberfläche (Paket „ansicht“).

import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { EingabeFehler, VerbotenFehler } from "@/server/access/fehler";
import { sitzungsStandFuerToken } from "@/server/anmeldung/sitzungs-stand";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { speicherePersoenliches } from "./persoenlich";
import { hatTestDatenbank } from "./test-hilfe";
import { ladeKennzahlen } from "./uebersicht";
import { legeWohnobjektAn, listeWohnobjekte } from "./wohnobjekte";

describe.skipIf(!hatTestDatenbank)("Persönliche Einstellungen (Datenbank)", () => {
  const n = mitNutzern();
  const stand = (id: string) => db.user.findUniqueOrThrow({ where: { id }, select: { ansicht: true, zuschnittVorschlagen: true } });

  it("Vorgabe „Beides“ und Zuschneiden an; jede Rolle ändert nur die eigenen, Fehlendes bleibt", async () => {
    const [a, b] = [n.admin.sitzung, n.viewer.sitzung];
    expect(await stand(a.nutzer.id)).toEqual({ ansicht: "BEIDES", zuschnittVorschlagen: true });
    await speicherePersoenliches(b, { ansicht: "EIGENHEIM" });
    await speicherePersoenliches(b, { zuschnittVorschlagen: "nein" });
    expect(await stand(b.nutzer.id)).toEqual({ ansicht: "EIGENHEIM", zuschnittVorschlagen: false });
    expect(await stand(a.nutzer.id)).toEqual({ ansicht: "BEIDES", zuschnittVorschlagen: true });
    expect(await db.auditLog.count()).toBe(0);
  });

  it("lehnt Unbekanntes und Keys ab", async () => {
    const a = n.editor.sitzung;
    await expect(speicherePersoenliches(a, { ansicht: "ALLES" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(speicherePersoenliches(a, { ansicht: "BEIDES", rolle: "ADMIN" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(speicherePersoenliches({ art: "key", nutzer: a.nutzer, scope: "WRITE", keyPraefix: "x" }, { ansicht: "EIGENHEIM" })).rejects.toBeInstanceOf(VerbotenFehler);
    expect(await stand(a.nutzer.id)).toEqual({ ansicht: "BEIDES", zuschnittVorschlagen: true });
  });

  it("kommt mit der Sitzung an und ändert weder Rolle noch Daten der Dienste", async () => {
    const a = n.admin.sitzung;
    await legeWohnobjektAn(a, { name: "Haus Birke", strasse: "Birkenweg 1", plz: "12345", ort: "Berlin" });
    const vorher = [await ladeKennzahlen(a), await listeWohnobjekte(a)];
    await speicherePersoenliches(a, { ansicht: "EIGENHEIM" });
    await db.user.update({ where: { id: a.nutzer.id }, data: { rolle: "ADMIN" } });
    await db.einladung.upsert({ where: { email: a.nutzer.email }, update: { rolle: "ADMIN" }, create: { email: a.nutzer.email, rolle: "ADMIN" } });
    const sessionToken = randomUUID();
    await db.session.create({ data: { sessionToken, userId: a.nutzer.id, expires: new Date(Date.now() + 3_600_000) } });
    const s = await sitzungsStandFuerToken(sessionToken);
    if (s.stand !== "ok") throw new Error(s.stand);
    expect(s.akteur.nutzer).toMatchObject({ rolle: "ADMIN", ansicht: "EIGENHEIM", zuschnittVorschlagen: true });
    expect([await ladeKennzahlen(s.akteur), await listeWohnobjekte(s.akteur)]).toEqual(vorher);
  });
});
