import { describe, expect, it, vi } from "vitest";
import { GitHubAbrufFehler, gitHubProfil, holeGitHubJson, primaereVerifizierteAdresse, verifizierteAdresse } from "./anbieter-profil";

describe("verifizierteAdresse (Google und GitHub)", () => {
  it("nimmt nur email_verified === true", () => {
    expect(verifizierteAdresse({ email: "a@example.org", email_verified: true })).toBe("a@example.org");
    expect(verifizierteAdresse({ email: "a@example.org", email_verified: false })).toBeNull();
    expect(verifizierteAdresse({ email: "a@example.org" })).toBeNull();
    // Kein loses Gleich: Zeichenkette oder 1 gelten nicht als verifiziert.
    expect(verifizierteAdresse({ email: "a@example.org", email_verified: "true" })).toBeNull();
    expect(verifizierteAdresse({ email: "a@example.org", email_verified: 1 })).toBeNull();
  });

  it("verlangt eine Adresse", () => {
    expect(verifizierteAdresse({ email: null, email_verified: true })).toBeNull();
    expect(verifizierteAdresse({ email: "  ", email_verified: true })).toBeNull();
    expect(verifizierteAdresse(undefined)).toBeNull();
    expect(verifizierteAdresse(null)).toBeNull();
  });

  it("verlangt, dass die verifizierte Adresse die des Nutzers ist (Groß/Klein egal)", () => {
    const profil = { email: "Anna@Example.org", email_verified: true };
    expect(verifizierteAdresse(profil, "anna@example.org")).toBe("Anna@Example.org");
    expect(verifizierteAdresse(profil, "andere@example.org")).toBeNull();
    expect(verifizierteAdresse(profil, null)).toBe("Anna@Example.org");
  });
});

describe("primaereVerifizierteAdresse (GitHub /user/emails)", () => {
  it("nimmt nur die primäre und verifizierte Adresse", () => {
    expect(
      primaereVerifizierteAdresse([
        { email: "neben@example.org", primary: false, verified: true },
        { email: "haupt@example.org", primary: true, verified: true },
      ]),
    ).toBe("haupt@example.org");
    expect(primaereVerifizierteAdresse([{ email: "haupt@example.org", primary: true, verified: false }])).toBeNull();
    expect(primaereVerifizierteAdresse([{ email: "neben@example.org", primary: false, verified: true }])).toBeNull();
    expect(primaereVerifizierteAdresse({ message: "Bad credentials" })).toBeNull();
    expect(primaereVerifizierteAdresse(null)).toBeNull();
  });
});

function antwort(status: number, inhalt: unknown): Response {
  return new Response(JSON.stringify(inhalt), { status, headers: { "Content-Type": "application/json" } });
}

describe("gitHubProfil (Abrufe mit Zeitlimit)", () => {
  it("setzt email nur auf die primäre, verifizierte Adresse und nie die Profil-Adresse", async () => {
    const abruf = vi.fn(async (url: string | URL | Request) =>
      String(url).endsWith("/user/emails")
        ? antwort(200, [{ email: "haupt@example.org", primary: true, verified: true }])
        : antwort(200, { id: 1, login: "anna", email: "unbestaetigt@example.org" }),
    );
    const profil = await gitHubProfil("token", abruf as typeof fetch);
    expect(profil).toMatchObject({ id: 1, login: "anna", email: "haupt@example.org", email_verified: true });
    expect(verifizierteAdresse(profil)).toBe("haupt@example.org");
    const optionen = (abruf.mock.calls[0] as unknown[])[1] as RequestInit;
    expect(optionen.signal).toBeInstanceOf(AbortSignal);
    expect((optionen.headers as Record<string, string>).Authorization).toBe("Bearer token");
  });

  it("ohne verifizierte Adresse: email null, Anmeldung wird abgelehnt", async () => {
    const abruf = vi.fn(async (url: string | URL | Request) =>
      String(url).endsWith("/user/emails")
        ? antwort(200, [{ email: "x@example.org", primary: true, verified: false }])
        : antwort(200, { id: 1, email: "x@example.org" }),
    );
    const profil = await gitHubProfil("token", abruf as typeof fetch);
    expect(profil.email).toBeNull();
    expect(profil.email_verified).toBe(false);
    expect(verifizierteAdresse(profil)).toBeNull();
  });

  it("bricht bei HTTP-Fehler mit klarer Meldung ab (statt still ohne Adresse weiterzumachen)", async () => {
    const abruf = vi.fn(async (url: string | URL | Request) =>
      String(url).endsWith("/user/emails") ? antwort(403, { message: "nope" }) : antwort(200, { id: 1 }),
    );
    await expect(gitHubProfil("token", abruf as typeof fetch)).rejects.toThrow(/HTTP 403/);
    await expect(gitHubProfil("token", abruf as typeof fetch)).rejects.toBeInstanceOf(GitHubAbrufFehler);
  });

  it("bricht nach dem Zeitlimit ab", async () => {
    // Antwortet nie, reagiert nur auf das Abbruchsignal.
    const abruf = vi.fn(
      (_url: string | URL | Request, optionen?: RequestInit) =>
        new Promise<Response>((_, ablehnen) => {
          optionen?.signal?.addEventListener("abort", () => ablehnen(optionen.signal?.reason));
        }),
    );
    const start = Date.now();
    await expect(holeGitHubJson("https://api.github.com/user", "token", abruf as typeof fetch, 50)).rejects.toThrow(
      /nicht innerhalb von 0.05 s geantwortet/,
    );
    expect(Date.now() - start).toBeLessThan(2000);
  });

  it("meldet Netzfehler, unlesbare Antworten und fehlendes Token", async () => {
    const netz = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(holeGitHubJson("https://api.github.com/user", "t", netz as typeof fetch)).rejects.toThrow(/nicht erreichbar/);
    const kaputt = vi.fn(async () => new Response("<html>", { status: 200 }));
    await expect(holeGitHubJson("https://api.github.com/user", "t", kaputt as typeof fetch)).rejects.toThrow(/keine lesbare Antwort/);
    await expect(holeGitHubJson("https://api.github.com/user", undefined)).rejects.toThrow(/kein Zugriffstoken/);
  });
});
