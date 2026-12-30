import { afterEach, describe, expect, it } from "vitest";
import { pruefeUmgebungBeimStart } from "./umgebung";

describe("Startprüfung der Umgebung: Länge von AUTH_SECRET (Paket „sicher“)", () => {
  const vorher = { ...process.env };
  const setze = (werte: Record<string, string | undefined>) => {
    for (const [k, v] of Object.entries(werte)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  afterEach(() => setze({ AUTH_SECRET: vorher.AUTH_SECRET, NODE_ENV: vorher.NODE_ENV, ADMIN_EMAILS: vorher.ADMIN_EMAILS, DATABASE_URL: vorher.DATABASE_URL }));

  it("production: zu kurzes AUTH_SECRET bricht mit verständlicher Meldung ab", () => {
    setze({ ADMIN_EMAILS: "a@example.com", DATABASE_URL: "postgresql://x/y", NODE_ENV: "production", AUTH_SECRET: "kurz" });
    expect(() => pruefeUmgebungBeimStart()).toThrow(/AUTH_SECRET ist zu kurz \(mindestens 32 Zeichen/);
    // Folgen eines neuen Werts wie in docs/betrieb/sicherung.md: Die Sitzungen stehen in der Datenbank, die Steuer-IDs sind verschlüsselt.
    expect(() => pruefeUmgebungBeimStart()).toThrow(/unlesbar.*Steuer-IDs.*Sitzungen bleiben bestehen/);
  });

  it("außerhalb von production nur eine Warnung; 32 Zeichen (Wert im CI-Workflow) genügen", () => {
    const warnungen: string[] = [];
    setze({ ADMIN_EMAILS: "a@example.com", DATABASE_URL: "postgresql://x/y", NODE_ENV: "test", AUTH_SECRET: "kurz" });
    expect(() => pruefeUmgebungBeimStart((t) => warnungen.push(t))).not.toThrow();
    expect(warnungen).toHaveLength(1);
    setze({ NODE_ENV: "production", AUTH_SECRET: "ci-nur-fuer-tests-kein-geheimnis" });
    expect(() => pruefeUmgebungBeimStart((t) => warnungen.push(t))).not.toThrow();
    expect(warnungen).toHaveLength(1);
  });
});
