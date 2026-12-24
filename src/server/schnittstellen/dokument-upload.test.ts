import { describe, expect, it } from "vitest";
import { AnfrageZuGrossFehler, EingabeFehler } from "@/server/access/fehler";
import { formularZuDokumentEingabe, leseUploadFormular } from "./dokument-upload";

function formular(felder: [string, string | Blob, string?][]) {
  const f = new FormData();
  for (const [k, v, name] of felder) {
    if (typeof v === "string") f.append(k, v);
    else f.append(k, v, name);
  }
  return f;
}

function fehlerAus(f: () => unknown): EingabeFehler {
  try {
    f();
  } catch (e) {
    return e as EingabeFehler;
  }
  throw new Error("kein Fehler");
}

const pdf = new Blob([new TextEncoder().encode("%PDF-1.4 x")]);

describe("multipart → Eingabe von legeDokumentAn", () => {
  it("Datei und bekannte Felder", async () => {
    const r = formularZuDokumentEingabe(
      formular([
        ["datei", pdf, "rechnung.pdf"],
        ["kategorie", "RECHNUNG"],
        ["titel", "Rechnung"],
        ["wohnungId", "w1"],
      ]),
    );
    expect(r.eingabe).toEqual({ kategorie: "RECHNUNG", titel: "Rechnung", wohnungId: "w1" });
    expect(r.dateien.map((d) => [d.name, d.groesse])).toEqual([["rechnung.pdf", 10]]);
    expect(new TextDecoder().decode(await r.dateien[0].lese())).toBe("%PDF-1.4 x");
  });

  it("Fehler je Feld: ohne Datei, unbekannte und doppelte Felder, Datei im Textfeld", async () => {
    const fehler = async (f: FormData) => fehlerAus(() => formularZuDokumentEingabe(f));
    expect((await fehler(formular([["kategorie", "SONSTIGES"]]))).feldFehler).toHaveProperty("datei");
    expect((await fehler(formular([["datei", "text statt datei"]]))).feldFehler.datei).toMatch(/keinen Text/);
    const e = await fehler(formular([["datei", pdf, "a.pdf"], ["sha256", "x"], ["titel", "a"], ["titel", "b"], ["notiz", pdf, "n.pdf"]]));
    expect(e).toBeInstanceOf(EingabeFehler);
    expect(e.feldFehler).toEqual({ sha256: "Unbekanntes Feld.", titel: "Feld mehrfach angegeben.", notiz: "Bitte einen Text senden, keine Datei." });
  });

  it("mehrere Dateien bleiben in der Reihenfolge des Formulars; zusammen höchstens 25 MB (Paket „fotos“)", () => {
    const r = formularZuDokumentEingabe(formular([["datei", pdf, "b.jpg"], ["datei", pdf, "a.jpg"], ["kategorie", "SONSTIGES"]]));
    expect(r.dateien.map((d) => d.name)).toEqual(["b.jpg", "a.jpg"]);
    const halb = new Blob([new Uint8Array(13 * 1024 * 1024)]);
    expect(fehlerAus(() => formularZuDokumentEingabe(formular([["datei", halb, "a.jpg"], ["datei", halb, "b.jpg"]])))).toBeInstanceOf(AnfrageZuGrossFehler);
  });

  it("Freigabe für Mieter ist kein Feld des Uploads (setzt nur ein Mensch in der Web-Oberfläche)", async () => {
    for (const wert of ["true", "false"]) {
      const e = fehlerAus(() => formularZuDokumentEingabe(formular([["datei", pdf, "a.pdf"], ["kategorie", "SONSTIGES"], ["fuerMieter", wert]])));
      expect(e).toBeInstanceOf(EingabeFehler);
      expect(e.feldFehler).toEqual({ fuerMieter: "Unbekanntes Feld." });
    }
  });

  it("liest nur multipart; Größe vorab (Content-Length) und beim Lesen begrenzt", async () => {
    const f = formular([["datei", pdf, "a.pdf"], ["kategorie", "SONSTIGES"]]);
    const ok = await leseUploadFormular(new Request("http://x/", { method: "POST", body: f }), 10_000);
    expect(ok.get("kategorie")).toBe("SONSTIGES");

    const json = new Request("http://x/", { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
    await expect(leseUploadFormular(json)).rejects.toBeInstanceOf(EingabeFehler);

    const gross = new Request("http://x/", {
      method: "POST",
      body: "x",
      headers: { "content-type": "multipart/form-data; boundary=abc", "content-length": "999999999" },
    });
    const e1 = await leseUploadFormular(gross, 1000).catch((x) => x);
    expect(e1).toBeInstanceOf(AnfrageZuGrossFehler);
    expect(e1.status).toBe(413);

    // Ohne (bzw. mit falscher) Längenangabe: beim Lesen abgebrochen.
    const strom = new ReadableStream<Uint8Array>({
      pull(c) {
        c.enqueue(new Uint8Array(4096));
      },
    });
    const ohneLaenge = new Request("http://x/", {
      method: "POST",
      body: strom,
      headers: { "content-type": "multipart/form-data; boundary=abc" },
      duplex: "half",
    } as RequestInit);
    await expect(leseUploadFormular(ohneLaenge, 10_000)).rejects.toBeInstanceOf(AnfrageZuGrossFehler);
  });
});
