import { describe, expect, it } from "vitest";
import { auswerterText, bestimmeWirksamenEndpunkt, pruefeBasisUrl, ursprung, zustandsSatz, type KiEndpunktZeile } from "./endpunkt";

const ollama: KiEndpunktZeile = {
  id: "e1",
  name: "Ollama",
  art: "OPENAI_KOMPATIBEL",
  basisUrl: "http://localhost:11434/v1",
  modell: "llama3.2",
  apiKeyVerschluesselt: null,
  kannDateien: false,
};

describe("wirksamer KI-Endpunkt", () => {
  it("aktiver Endpunkt aus der Datenbank geht vor, auch wenn die Umgebung einen Key hat", () => {
    const w = bestimmeWirksamenEndpunkt(2, ollama, { ANTHROPIC_API_KEY: "sk-ant-x" });
    expect(w).toEqual({ quelle: "datenbank", endpunkt: ollama });
    expect(zustandsSatz(w)).toBe("Aktiv: Ollama (OpenAI-kompatibel, Modell llama3.2)");
    expect(auswerterText(w)).toBe("Ollama (llama3.2)");
  });

  it("Endpunkte eingerichtet, aber keiner aktiv → keine KI (kein stiller Rückfall auf die Umgebung)", () => {
    const w = bestimmeWirksamenEndpunkt(1, null, { ANTHROPIC_API_KEY: "sk-ant-x" });
    expect(w).toEqual({ quelle: "keine", endpunkteEingerichtet: true });
    expect(zustandsSatz(w)).toMatch(/^Keine KI aktiv/);
    expect(auswerterText(w)).toBeNull();
  });

  it("kein Endpunkt eingerichtet → Rückfall auf ANTHROPIC_API_KEY mit ANTHROPIC_MODEL bzw. Standardmodell", () => {
    expect(bestimmeWirksamenEndpunkt(0, null, { ANTHROPIC_API_KEY: " sk-ant-x ", ANTHROPIC_MODEL: "claude-haiku-4-5" })).toEqual({
      quelle: "umgebung",
      modell: "claude-haiku-4-5",
      apiKey: "sk-ant-x",
    });
    const w = bestimmeWirksamenEndpunkt(0, null, { ANTHROPIC_API_KEY: "sk-ant-x", ANTHROPIC_MODEL: "  " });
    expect(w).toMatchObject({ quelle: "umgebung", modell: "claude-opus-5-5" });
    expect(zustandsSatz(w)).toBe("Aus der Umgebung: Anthropic (Claude API), Modell claude-opus-5-5");
  });

  it("nichts eingerichtet → keine KI; leerer Key zählt nicht", () => {
    expect(bestimmeWirksamenEndpunkt(0, null, {})).toEqual({ quelle: "keine", endpunkteEingerichtet: false });
    expect(bestimmeWirksamenEndpunkt(0, null, { ANTHROPIC_API_KEY: "   " })).toEqual({ quelle: "keine", endpunkteEingerichtet: false });
    expect(zustandsSatz({ quelle: "keine", endpunkteEingerichtet: false })).toBe("Keine KI eingerichtet");
  });
});

describe("Prüfung der Basisadresse", () => {
  const ok = (s: string) => pruefeBasisUrl(s);

  it("http/https, auch localhost und eigenes Netz; abschließende / entfernt", () => {
    expect(ok("http://localhost:11434/v1/")).toEqual({ ok: true, url: "http://localhost:11434/v1" });
    expect(ok(" https://api.openai.com/v1 ")).toEqual({ ok: true, url: "https://api.openai.com/v1" });
    expect(ok("http://192.168.1.20:1234/v1")).toEqual({ ok: true, url: "http://192.168.1.20:1234/v1" });
    expect(ok("http://[::1]:11434")).toEqual({ ok: true, url: "http://[::1]:11434" });
    expect(ok("HTTP://Ollama.lan:11434/V1")).toEqual({ ok: true, url: "http://ollama.lan:11434/V1" });
  });

  it("lehnt andere Schemata, Zugangsdaten, Abfrage- und Fragmentteil ab", () => {
    for (const s of [
      "file:///etc/passwd",
      "ftp://host/v1",
      "javascript:alert(1)",
      "gopher://host",
      "http://user:pass@localhost/v1",
      "http://user@localhost/v1",
      "http://:geheim@localhost/v1",
      "http://localhost/v1?key=abc",
      "http://localhost/v1?",
      "http://localhost/v1#x",
      "localhost:11434",
      "",
      "http://local host/v1",
      `http://h/${"a".repeat(600)}`,
    ]) {
      expect(ok(s).ok, s).toBe(false);
    }
    expect(ok("http://user:pass@localhost/v1")).toMatchObject({ meldung: expect.stringMatching(/Zugangsdaten/) });
    expect(ok("file:///etc/passwd")).toMatchObject({ meldung: expect.stringMatching(/http/) });
  });

  it("Ursprung für den Vergleich alter und neuer Adressen", () => {
    expect(ursprung("http://localhost:11434/v1")).toBe("http://localhost:11434");
    expect(ursprung("http://localhost:11434/anders")).toBe("http://localhost:11434");
    expect(ursprung(null)).toBeNull();
  });
});
