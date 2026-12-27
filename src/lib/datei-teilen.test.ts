import { describe, expect, it, vi } from "vitest";
import { kannTeilen, ladeZumTeilen, teile, TEILEN_MAX_BYTES, TEILEN_NICHT_GELADEN, TEILEN_ZU_GROSS } from "./datei-teilen";

const DATEI = { dateiname: "vertrag.pdf", mimeTyp: "application/pdf" };
const ADRESSE = "/api/interessenten/i1/schreiben/s1";
const share = async () => {};

describe("Knopf „Teilen“", () => {
  it("nur, wenn der Browser Dateien dieses Typs teilt", () => {
    expect(kannTeilen({}, DATEI)).toBe(false);
    expect(kannTeilen({ share }, DATEI)).toBe(false);
    expect(kannTeilen({ canShare: () => true }, DATEI)).toBe(false);
    expect(kannTeilen({ share, canShare: () => false }, DATEI)).toBe(false);
    expect(kannTeilen({ share, canShare: () => { throw new TypeError("nein"); } }, DATEI)).toBe(false);
    const canShare = vi.fn((d: { files: File[] }) => d.files[0].type === "application/pdf" && d.files[0].name === "vertrag.pdf");
    expect(kannTeilen({ share, canShare }, DATEI)).toBe(true);
    expect(canShare).toHaveBeenCalledTimes(1);
  });
});

describe("Laden zum Teilen", () => {
  const lade = (antwort: () => Response, adresse = ADRESSE) => {
    const abruf = vi.fn(async () => antwort());
    return { abruf, ergebnis: ladeZumTeilen(abruf as unknown as typeof fetch, { adresse, ...DATEI }) };
  };

  it("ein Abruf, Name und Typ der Datei", async () => {
    const { abruf, ergebnis } = lade(() => new Response("%PDF"));
    const r = await ergebnis;
    expect(r.ok && [r.datei.name, r.datei.type, r.datei.size]).toEqual(["vertrag.pdf", "application/pdf", 4]);
    expect(abruf.mock.calls).toEqual([[ADRESSE, { redirect: "error" }]]);
  });

  it("nur Dateien der App: fremde und andere Adressen werden nie abgerufen", async () => {
    for (const adresse of ["https://boese.example/x.pdf", "//boese.example/api/dokumente/d1/datei", "/api/v1/dokumente", "/dokumente/d1"]) {
      const { abruf, ergebnis } = lade(() => new Response("x"), adresse);
      expect(await ergebnis, adresse).toEqual({ ok: false, meldung: TEILEN_NICHT_GELADEN });
      expect(abruf).not.toHaveBeenCalled();
    }
  });

  it("zu groß, abgelehnt, ohne Verbindung: Meldung", async () => {
    expect(await lade(() => new Response("x", { headers: { "Content-Length": String(TEILEN_MAX_BYTES + 1) } })).ergebnis).toEqual({ ok: false, meldung: TEILEN_ZU_GROSS });
    expect(await lade(() => new Response("{}", { status: 401 })).ergebnis).toEqual({ ok: false, meldung: TEILEN_NICHT_GELADEN });
    expect(await lade(() => { throw new TypeError("offline"); }).ergebnis).toEqual({ ok: false, meldung: TEILEN_NICHT_GELADEN });
  });
});

describe("Teilen", () => {
  const datei = new File(["x"], "vertrag.pdf", { type: "application/pdf" });
  const mit = (name: string) => teile({ share: async () => { throw new DOMException("", name); } }, datei);

  it("Abbruch ist kein Fehler; ein abgelaufener Klick wird wiederholt; anderes scheitert", async () => {
    expect(await teile({ share }, datei)).toBe("erledigt");
    expect(await mit("AbortError")).toBe("erledigt");
    expect(await mit("NotAllowedError")).toBe("nochmal");
    expect(await mit("DataError")).toBe("gescheitert");
    expect(await teile({}, datei)).toBe("gescheitert");
  });
});
