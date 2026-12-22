// Installierbare App: Manifest (Pflichtfelder, Teilen-Ziel) und Regeln des Service Workers (reine Funktionen).

import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { cacheName, mitteilungsZiel, serviceWorkerQuelltext, swEntscheidung, VORAB_DATEIEN, type SwAnfrage } from "./service-worker";

const get = (pfad: string, mehr: Partial<SwAnfrage> = {}): SwAnfrage => ({
  method: "GET",
  pfad,
  gleicherUrsprung: true,
  navigation: false,
  range: false,
  ...mehr,
});

describe("Manifest", () => {
  const m = manifest();

  it("hat die Pflichtfelder einer installierbaren App", () => {
    expect(m).toMatchObject({ name: "Immobilienverwaltung", short_name: expect.any(String), start_url: "/", scope: "/", display: "standalone" });
    expect(m.short_name!.length).toBeLessThanOrEqual(12);
    const icons = m.icons ?? [];
    for (const [groesse, zweck] of [
      ["192x192", "any"],
      ["512x512", "any"],
      ["192x192", "maskable"],
      ["512x512", "maskable"],
    ]) {
      expect(icons.some((i) => i.sizes === groesse && i.purpose === zweck && i.type === "image/png")).toBe(true);
    }
    expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/);
    expect(m.background_color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("Teilen-Ziel: POST multipart an /api/teilen, nur Dateien der erlaubten Typen plus Titel und Text", () => {
    const ziel = m.share_target!;
    expect(ziel).toMatchObject({ action: "/api/teilen", method: "POST", enctype: "multipart/form-data" });
    expect(ziel.params).toMatchObject({ title: "title", text: "text" });
    const dateien = [ziel.params.files].flat();
    expect(dateien).toHaveLength(1);
    expect(dateien[0]!.name).toBe("dateien");
    const accept = [dateien[0]!.accept].flat();
    for (const typ of ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/tiff", "text/plain"]) expect(accept).toContain(typ);
    expect(accept.some((a) => a.includes("*"))).toBe(false);
  });

  it("die Icons liegen dort, wo das Manifest sie erwartet, und der Worker lädt sie vorab", async () => {
    const { existsSync } = await import("node:fs");
    for (const i of manifest().icons ?? []) {
      expect(existsSync(`public${i.src}`)).toBe(true);
      expect(VORAB_DATEIEN).toContain(i.src);
    }
    expect(existsSync("public/offline.html")).toBe(true);
    expect(existsSync("src/app/apple-icon.png")).toBe(true);
  });
});

describe("Service Worker: was zwischengespeichert wird", () => {
  it("statische Build-Dateien, Schrift, Icons und die Offline-Seite: aus dem Cache", () => {
    for (const p of ["/_next/static/chunks/app.js", "/_next/static/media/inter.woff2", "/_next/static/css/a.css", "/icons/icon-192.png", "/offline.html"]) {
      expect(swEntscheidung(get(p))).toBe("statisch");
    }
  });

  it("Seiten nie aus dem Cache: Navigation geht ans Netz (Offline-Seite nur ohne Netz)", () => {
    for (const p of ["/", "/eingang", "/wohnungen/abc", "/mein", "/anmelden"]) expect(swEntscheidung(get(p, { navigation: true }))).toBe("seite");
  });

  it("nie: API (Dokument-Dateien, Teilen, Anmeldung), Server Actions, RSC-Daten, Range, fremde Ursprünge, Worker selbst", () => {
    const nie: SwAnfrage[] = [
      get("/api/dokumente/abc/datei"),
      get("/api/dokumente/abc/datei", { navigation: true }),
      get("/api/eingang/abc/datei"),
      get("/api/mein/dokumente/abc/datei"),
      get("/api/auth/session"),
      get("/api/teilen", { method: "POST", navigation: true }),
      get("/eingang", { method: "POST" }), // Server Action
      get("/wohnungen/abc"), // RSC-Daten der clientseitigen Navigation
      get("/_next/static/chunks/app.js", { range: true }),
      get("/_next/static/chunks/app.js", { gleicherUrsprung: false }),
      get("/sw.js"),
      get("/manifest.webmanifest"),
      get("/_next/image"),
    ];
    for (const a of nie) expect(swEntscheidung(a), JSON.stringify(a)).toBe("netz");
  });

  it("der ausgelieferte Quelltext ist gültiges JavaScript mit derselben Regel und einem Cache je Version", () => {
    const quelltext = serviceWorkerQuelltext("0.2.11", "abc123");
    expect(() => new Function(quelltext)).not.toThrow();
    expect(quelltext).toContain(JSON.stringify(cacheName("0.2.11", "abc123")));
    expect(quelltext).toContain("caches.delete");
    // Regel im Worker auswerten (ohne self, nur die Funktion).
    const regel = new Function(`return (${swEntscheidung.toString()})`)() as typeof swEntscheidung;
    expect(regel(get("/api/x"))).toBe("netz");
    expect(regel(get("/_next/static/x.js"))).toBe("statisch");
    expect(cacheName("0.2.11", "abc123")).toBe("immo-statisch-0.2.11-abc123");
    expect(cacheName("0.2.11", undefined)).toBe("immo-statisch-0.2.11-lokal");
    expect(cacheName('1"; alert(1); "', "x</script>")).toBe("immo-statisch-1alert1-xscript");
  });
});

describe("Service Worker: Mitteilungen (Paket „erinnerungen“)", () => {
  it("Ziel nur als Pfad der eigenen App, sonst „Was steht an“", () => {
    expect(mitteilungsZiel("/mietverhaeltnisse/abc")).toBe("/mietverhaeltnisse/abc");
    expect(mitteilungsZiel("/vertraege?handeln=ja")).toBe("/vertraege?handeln=ja");
    for (const boese of ["https://evil.example/x", "//evil.example/x", "/\\evil.example", "javascript:alert(1)", "", "x", "/a\nb", null, 5, "/" + "a".repeat(400)]) {
      expect(mitteilungsZiel(boese), String(boese)).toBe("/was-steht-an");
    }
    const imWorker = new Function(`return (${mitteilungsZiel.toString()})`)() as typeof mitteilungsZiel;
    expect(imWorker("//evil.example")).toBe("/was-steht-an");
    expect(imWorker("/aufgaben")).toBe("/aufgaben");
  });

  it("der Worker zeigt Mitteilungen und öffnet beim Klick das Ziel; nichts davon kommt in den Cache", () => {
    const q = serviceWorkerQuelltext("0.2.51", "b");
    expect(q).toContain('addEventListener("push"');
    expect(q).toContain('addEventListener("notificationclick"');
    expect(q).toContain("const mitteilungsZiel = ");
    const pushTeil = q.slice(q.indexOf('addEventListener("push"'));
    expect(pushTeil).not.toMatch(/cache\.put|caches\.open/);
  });
});
