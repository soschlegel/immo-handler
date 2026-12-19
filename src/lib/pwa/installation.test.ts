// „Als App installieren“: Zustände je Browser und Sichtbarkeit des Hinweises (reine Funktionen).

import { describe, expect, it } from "vitest";
import { hinweisZeigen, INSTALL_TEXT, installZustand, istIos, type InstallUmgebung } from "./installation";

const CHROME_WIN =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPAD_ALS_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const FIREFOX_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0";
const FIREFOX_ANDROID = "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0";

const umgebung = (mehr: Partial<InstallUmgebung> = {}): InstallUmgebung => ({
  standalone: false,
  angebot: false,
  sicher: true,
  userAgent: CHROME_WIN,
  maxTouchPoints: 0,
  ...mehr,
});

describe("installZustand", () => {
  it("ist vor dem ersten Rendern im Browser unbekannt", () => {
    expect(installZustand(null)).toBe("unbekannt");
  });

  it("erkennt die installierte App vor allem anderen", () => {
    expect(installZustand(umgebung({ standalone: true, angebot: true }))).toBe("installiert");
    expect(installZustand(umgebung({ standalone: true, userAgent: IPHONE }))).toBe("installiert");
  });

  it("bietet den Knopf an, wenn der Browser ein Angebot gemacht hat", () => {
    expect(installZustand(umgebung({ angebot: true }))).toBe("angebot");
    expect(installZustand(umgebung({ angebot: true, userAgent: CHROME_ANDROID }))).toBe("angebot");
  });

  it("meldet fehlendes HTTPS, wenn kein Angebot da ist", () => {
    expect(installZustand(umgebung({ sicher: false }))).toBe("kein-https");
    expect(installZustand(umgebung({ sicher: false, userAgent: IPHONE }))).toBe("kein-https");
  });

  it("erkennt iPhone und iPad (auch iPadOS, das sich als Mac meldet)", () => {
    expect(installZustand(umgebung({ userAgent: IPHONE }))).toBe("ios");
    expect(installZustand(umgebung({ userAgent: IPAD_ALS_MAC, maxTouchPoints: 5 }))).toBe("ios");
    expect(istIos(IPAD_ALS_MAC, 0)).toBe(false);
  });

  it("unterscheidet Firefox am Computer von Firefox unter Android", () => {
    expect(installZustand(umgebung({ userAgent: FIREFOX_WIN }))).toBe("firefox");
    expect(installZustand(umgebung({ userAgent: FIREFOX_ANDROID }))).toBe("menue");
  });

  it("verweist sonst auf das Browser-Menü (Chromium ohne Angebot, Safari am Mac)", () => {
    expect(installZustand(umgebung())).toBe("menue");
    expect(installZustand(umgebung({ userAgent: CHROME_ANDROID }))).toBe("menue");
    expect(installZustand(umgebung({ userAgent: IPAD_ALS_MAC }))).toBe("menue");
  });
});

describe("hinweisZeigen", () => {
  it("zeigt den Hinweis nur bei Angebot und auf iOS, nie nach dem Wegklicken", () => {
    expect(hinweisZeigen("angebot", false)).toBe(true);
    expect(hinweisZeigen("ios", false)).toBe(true);
    expect(hinweisZeigen("angebot", true)).toBe(false);
    expect(hinweisZeigen("ios", true)).toBe(false);
    for (const z of ["unbekannt", "installiert", "kein-https", "firefox", "menue"] as const) {
      expect(hinweisZeigen(z, false)).toBe(false);
    }
  });
});

describe("INSTALL_TEXT", () => {
  it("hat zu jedem sichtbaren Zustand einen Text", () => {
    for (const text of Object.values(INSTALL_TEXT)) expect(text.length).toBeGreaterThan(20);
    expect(INSTALL_TEXT.installiert).toContain("Die App ist installiert");
    expect(INSTALL_TEXT.ios).toContain("Zum Home-Bildschirm");
  });
});
