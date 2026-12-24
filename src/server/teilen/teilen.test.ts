// Teilen-Ziel: Schutzprüfung der Herkunft und Grenzen beim Lesen des Formulars (reine Funktionen).

import { describe, expect, it, vi } from "vitest";
import { ersatzName, istTeilenStatus, kuerze, MAX_TEILEN_BYTES } from "@/lib/eingang";
import { FormularFehler, istMultipart, leseBegrenzt, leseTeilenFormular, ZuGrossFehler } from "./formular";
import { pruefeTeilenHerkunft } from "./schutz";

const EIGEN = "https://immo.example";

// Die Sitzung (Auth.js) lädt sich außerhalb von Next.js nicht; die geprüfte Antwort kommt vor der Anmeldung.
vi.mock("@/server/access/akteur", () => ({ ladeSitzungsStand: async () => ({ stand: "keine" }) }));

describe("Teilen-Ziel ohne Proxy (dessen Grenze von 26 MB schnitte größere Formulare ab)", () => {
  it("der Proxy lässt genau /api/teilen aus; die Route setzt die Sicherheits-Kopfzeilen selbst", async () => {
    const { config } = await import("@/proxy");
    const muster = new RegExp(`^${config.matcher[0]}$`);
    expect(["/api/teilen", "/_next/static/x.js"].map((p) => muster.test(p))).toEqual([false, false]);
    expect(["/", "/eingang", "/api/teilen/x", "/api/teilenx", "/api/v1/dokumente"].map((p) => muster.test(p))).toEqual([true, true, true, true, true]);
    const { POST } = await import("@/app/api/teilen/route");
    const r = await POST(new Request(`${EIGEN}/api/teilen`, { method: "POST", headers: { "sec-fetch-site": "cross-site" } }));
    expect(r.status).toBe(403);
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});

describe("Schutz des Teilen-Handlers", () => {
  const p = (secFetchSite: string | null, origin: string | null) => pruefeTeilenHerkunft({ secFetchSite, origin, eigenerUrsprung: EIGEN });

  it("erlaubt: Teilen-Menü (none), eigene Seite (same-origin), Werkzeug ohne Metadaten und Origin", () => {
    expect(p("none", null)).toEqual({ ok: true });
    expect(p("none", "null")).toEqual({ ok: true });
    expect(p("same-origin", EIGEN)).toEqual({ ok: true });
    expect(p("Same-Origin", EIGEN)).toEqual({ ok: true });
    expect(p(null, null)).toEqual({ ok: true });
    expect(p(null, EIGEN)).toEqual({ ok: true });
    expect(p(null, `${EIGEN}/`)).toEqual({ ok: true });
  });

  it("lehnt fremde Seiten ab: cross-site, same-site, fremder oder leerer Origin ohne Metadaten", () => {
    expect(p("cross-site", "https://boese.example")).toEqual({ ok: false, grund: "fremde-seite" });
    expect(p("cross-site", EIGEN)).toEqual({ ok: false, grund: "fremde-seite" });
    expect(p("same-site", "https://sub.immo.example")).toEqual({ ok: false, grund: "fremde-seite" });
    expect(p("unsinn", null)).toEqual({ ok: false, grund: "fremde-seite" });
    expect(p(null, "https://boese.example")).toEqual({ ok: false, grund: "fremder-ursprung" });
    expect(p(null, "http://immo.example")).toEqual({ ok: false, grund: "fremder-ursprung" });
    expect(p(null, "null")).toEqual({ ok: false, grund: "fremder-ursprung" });
    expect(p(null, "kaputt")).toEqual({ ok: false, grund: "fremder-ursprung" });
  });
});

function strom(teile: number[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(c) {
      for (const n of teile) c.enqueue(new Uint8Array(n));
      c.close();
    },
  });
}

describe("Grenzen beim Lesen", () => {
  it("liest bis zur Grenze, darüber ZuGrossFehler (auch ohne Content-Length)", async () => {
    expect((await leseBegrenzt(strom([10, 20]), 30)).length).toBe(30);
    await expect(leseBegrenzt(strom([10, 20, 1]), 30)).rejects.toBeInstanceOf(ZuGrossFehler);
    expect((await leseBegrenzt(null, 10)).length).toBe(0);
  });

  it("nur multipart/form-data mit boundary", () => {
    expect(istMultipart("multipart/form-data; boundary=abc")).toBe(true);
    expect(istMultipart("Multipart/Form-Data;boundary=x")).toBe(true);
    expect(istMultipart("multipart/form-data")).toBe(false);
    expect(istMultipart("application/x-www-form-urlencoded")).toBe(false);
    expect(istMultipart(null)).toBe(false);
  });

  it("Formular: Dateien aus „dateien“, Titel und Text; leere Dateifelder fallen weg; zu groß wird abgelehnt", async () => {
    const f = new FormData();
    f.append("dateien", new File(["Hallo"], "a.txt"));
    f.append("dateien", new File([], ""));
    f.append("andere", new File(["x"], "b.txt"));
    f.set("title", "T");
    f.set("text", "X");
    const r = await leseTeilenFormular(new Request("http://x/api/teilen", { method: "POST", body: f }), MAX_TEILEN_BYTES);
    expect(r.dateien.map((d) => d.name)).toEqual(["a.txt"]);
    expect(r).toMatchObject({ titel: "T", text: "X", zusammen: false });
    f.set("zusammen", "ja");
    expect((await leseTeilenFormular(new Request("http://x/api/teilen", { method: "POST", body: f }), MAX_TEILEN_BYTES)).zusammen).toBe(true);

    const gross = new FormData();
    gross.append("dateien", new File([new Uint8Array(2048)], "g.pdf"));
    await expect(leseTeilenFormular(new Request("http://x/", { method: "POST", body: gross }), 1024)).rejects.toBeInstanceOf(ZuGrossFehler);
    await expect(
      leseTeilenFormular(new Request("http://x/", { method: "POST", body: "a=b", headers: { "content-type": "text/plain" } }), 1024),
    ).rejects.toBeInstanceOf(FormularFehler);
    await expect(
      leseTeilenFormular(
        new Request("http://x/", { method: "POST", body: "kaputt", headers: { "content-type": "multipart/form-data; boundary=zz" } }),
        1024,
      ),
    ).rejects.toBeInstanceOf(FormularFehler);
  });

  it("Hilfen: Ersatzname, Kürzen, Status", () => {
    expect(ersatzName("application/pdf", 0)).toBe("geteilt-1.pdf");
    expect(ersatzName(null, 2)).toBe("geteilt-3");
    expect(kuerze("  a\r\nb\u0000 ", 10)).toBe("a\nb");
    expect(kuerze("x".repeat(20), 5)).toBe("xxxxx");
    expect(kuerze("   ", 5)).toBeNull();
    expect(kuerze(42, 5)).toBeNull();
    expect(istTeilenStatus("voll")).toBe(true);
    expect(istTeilenStatus("toString")).toBe(false);
  });
});
