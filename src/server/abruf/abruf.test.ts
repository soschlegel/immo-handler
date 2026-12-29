// Abruf einer Anzeige (Paket „kauf2“): Adressregeln, robots.txt, HTML → Text und der ganze Ablauf gegen eine
// nachgestellte Gegenstelle (eingespeister Transport und Auflöser). Der echte Transport läuft gegen einen lokalen
// HTTP-Server (`transport.test.ts`).

import { describe, expect, it } from "vitest";
import { ipErlaubt, pruefeAdresse } from "@/server/netz/adressen";
import { AbrufFehler, AGENT_TOKEN, holeAnzeige, USER_AGENT, type Aufloeser } from "./abrufer";
import { htmlZuText, wirktGesperrt } from "./html-text";
import { robotsErlaubt } from "./robots";
import { TransportFehler, type Antwort, type Transport, type Ziel } from "./transport";

describe("Adressen", () => {
  it.each([
    "127.0.0.1", "10.1.2.3", "100.64.0.1", "100.127.255.255", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.168.1.1",
    "0.0.0.0", "192.0.0.8", "192.0.2.1", "198.18.0.1", "198.51.100.7", "203.0.113.9", "224.0.0.1", "239.1.1.1", "240.0.0.1", "255.255.255.255",
    "::", "::1", "fe80::1", "fe80::1%eth0", "fc00::1", "fd12:3456::1", "fec0::1", "ff02::1", "100::1",
    "::ffff:127.0.0.1", "::ffff:7f00:1", "0:0:0:0:0:ffff:7f00:0001", "::FFFF:192.168.0.1", "::127.0.0.1", "::a00:1",
    "64:ff9b::7f00:1", "64:ff9b::10.0.0.1", "2001:db8::1", "2001::1", "2001:0:4136:e378::1", "2002:7f00:1::1", "[::1]", "nicht-ip", "1.2.3",
  ])("gesperrt: %s", (ip) => expect(ipErlaubt(ip)).toBe(false));

  it.each(["93.184.216.34", "8.8.8.8", "100.128.0.1", "172.32.0.1", "2a00:1450:4001:82a::200e", "2606:4700::1111", "::ffff:93.184.216.34", "64:ff9b::808:808"])(
    "erlaubt: %s",
    (ip) => expect(ipErlaubt(ip)).toBe(true),
  );

  it.each([
    ["http://example.com/expose", "nicht-https"],
    ["https://nutzer:geheim@example.com/", "zugangsdaten"],
    ["https://example.com:8443/", "port"],
    ["https://localhost/", "host"],
    ["https://anzeige.localhost/", "host"],
    ["https://nas.local/", "host"],
    ["https://dienst.internal/", "host"],
    ["https://router.home.arpa/", "host"],
    ["https://intranet/", "host"],
    ["https://127.0.0.1/", "host"],
    ["https://2130706433/", "host"],
    ["https://0x7f.1/", "host"],
    ["https://017700000001/", "host"],
    ["https://[::1]/", "host"],
    ["https://[::ffff:7f00:1]/", "host"],
    ["https://[::ffff:10.0.0.1]/", "host"],
    ["https://169.254.169.254/latest/meta-data", "host"],
    ["kein link", "ungueltig"],
  ])("abgelehnt: %s (%s)", (adresse, grund) => expect(pruefeAdresse(adresse)).toEqual({ ok: false, grund }));

  it("erlaubt https auf 443 und öffentliche IP-Adressen", () => {
    expect(pruefeAdresse("https://www.example.com:443/expose/1?x=2")).toMatchObject({ ok: true, host: "www.example.com" });
    expect(pruefeAdresse("https://93.184.216.34/")).toMatchObject({ ok: true, host: "93.184.216.34" });
    expect(pruefeAdresse("https://WWW.Example.COM./a")).toMatchObject({ ok: true, host: "www.example.com" });
  });
});

describe("robots.txt", () => {
  const ROBOTS = `# Kommentar
User-agent: *
Disallow: /expose/
Allow: /expose/frei
Disallow: /*.pdf$

User-agent: Immobilienverwaltung
Disallow: /privat
`;
  it("eigene Gruppe vor *, längste Regel gewinnt, * und $", () => {
    expect(robotsErlaubt(ROBOTS, AGENT_TOKEN, "/expose/1")).toBe(true); // eigene Gruppe verbietet nur /privat
    expect(robotsErlaubt(ROBOTS, AGENT_TOKEN, "/privat/x")).toBe(false);
    expect(robotsErlaubt(ROBOTS, "AndererBot", "/expose/1")).toBe(false);
    expect(robotsErlaubt(ROBOTS, "AndererBot", "/expose/frei/2")).toBe(true);
    expect(robotsErlaubt(ROBOTS, "AndererBot", "/a/b.pdf")).toBe(false);
    expect(robotsErlaubt(ROBOTS, "AndererBot", "/a/b.pdf?x")).toBe(true);
  });
  it("alles verboten, leeres Disallow, keine passende Gruppe", () => {
    expect(robotsErlaubt("User-agent: *\nDisallow: /", AGENT_TOKEN, "/x")).toBe(false);
    expect(robotsErlaubt("User-agent: *\nDisallow:", AGENT_TOKEN, "/x")).toBe(true);
    expect(robotsErlaubt("User-agent: Googlebot\nDisallow: /", AGENT_TOKEN, "/x")).toBe(true);
    expect(robotsErlaubt("", AGENT_TOKEN, "/x")).toBe(true);
  });
});

const LANG = "Schöne 3-Zimmer-Wohnung mit Balkon in ruhiger Lage. ".repeat(12);

describe("HTML → Text", () => {
  it("entfernt Skripte, Styles, Kommentare und Tags, löst Entitäten auf", () => {
    const html = `<html><head><title>Wohnung &amp; Balkon</title><style>p{}</style><script>alert(1)</script></head>
<body><!-- x --><h1>Kaufpreis</h1><p>249.000&nbsp;&euro; &#8211; 72&sup2;</p><script type="x">böse()</script><img src="https://tracker.example/x.gif"><svg><text>svg</text></svg></body></html>`;
    const text = htmlZuText(html);
    expect(text).toBe("Wohnung & Balkon\n\nKaufpreis\n\n249.000 € – 72²");
    expect(text).not.toMatch(/alert|böse|svg|tracker/);
  });
  it("erkennt Sperrseiten und Seiten ohne verwertbaren Text", () => {
    expect(wirktGesperrt("<div>Bitte bestätigen: Ich bin kein Roboter</div>", "Bitte bestätigen: Ich bin kein Roboter")).toBe(true);
    expect(wirktGesperrt(`<p>${LANG}</p><div class="g-recaptcha"></div>`, LANG)).toBe(true);
    expect(wirktGesperrt(`<p>${LANG}</p>`, LANG)).toBe(false);
  });
});

/** Nachgestellte Gegenstelle: Antworten je „host pfad“, protokolliert jede Anfrage. */
function gegenstelle(antworten: Record<string, Antwort | (() => Antwort) | TransportFehler>) {
  const anfragen: { ziel: Ziel; kopf: Record<string, string> }[] = [];
  const transport: Transport = async (ziel, o) => {
    anfragen.push({ ziel, kopf: o.kopf });
    const a = antworten[`${ziel.host} ${ziel.pfad}`];
    if (a instanceof TransportFehler) throw a;
    if (!a) return { status: 404, kopf: {}, inhalt: Buffer.alloc(0) };
    return typeof a === "function" ? a() : a;
  };
  return { transport, anfragen };
}

const html = (body: string, status = 200): Antwort => ({ status, kopf: { "content-type": "text/html; charset=utf-8" }, inhalt: Buffer.from(`<html><body>${body}</body></html>`) });
const weiter = (location: string): Antwort => ({ status: 302, kopf: { location }, inhalt: Buffer.alloc(0) });
const OEFFENTLICH: Aufloeser = async () => [{ address: "93.184.216.34", family: 4 }];

async function grund(p: Promise<unknown>) {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(AbrufFehler);
  return (e as AbrufFehler).grund;
}

describe("Abruf (nachgestellte Gegenstelle)", () => {
  it("holt die Seite: robots.txt zuerst, fester User-Agent, Verbindung an die geprüfte Adresse auf Port 443", async () => {
    const g = gegenstelle({ "makler.example /expose/1?id=2": html(`<p>${LANG}</p>`) });
    const e = await holeAnzeige("https://makler.example/expose/1?id=2", { transport: g.transport, aufloeser: OEFFENTLICH });
    expect(e).toMatchObject({ art: "html", host: "makler.example" });
    expect(e.art === "html" && e.text).toContain("Balkon");
    expect(g.anfragen.map((a) => a.ziel.pfad)).toEqual(["/robots.txt", "/expose/1?id=2"]);
    expect(g.anfragen.every((a) => a.ziel.ip === "93.184.216.34" && a.ziel.port === 443 && a.kopf["user-agent"] === USER_AGENT)).toBe(true);
    expect(USER_AGENT).not.toMatch(/@|https?:/); // keine Betreiberdaten
  });

  it("PDF wird als Datei geliefert; falsche Typen und falsche PDF-Signatur abgelehnt", async () => {
    const pdf = Buffer.from("%PDF-1.7\n...");
    const g = gegenstelle({
      "a.example /e.pdf": { status: 200, kopf: { "content-type": "application/pdf" }, inhalt: pdf },
      "a.example /bild": { status: 200, kopf: { "content-type": "image/png" }, inhalt: Buffer.from("x") },
      "a.example /falsch": { status: 200, kopf: { "content-type": "application/pdf" }, inhalt: Buffer.from("<html>") },
    });
    const deps = { transport: g.transport, aufloeser: OEFFENTLICH };
    expect(await holeAnzeige("https://a.example/e.pdf", deps)).toMatchObject({ art: "pdf", inhalt: pdf });
    expect(await grund(holeAnzeige("https://a.example/bild", deps))).toBe("typ");
    expect(await grund(holeAnzeige("https://a.example/falsch", deps))).toBe("typ");
  });

  it("robots.txt: Verbot für alle bzw. für den Pfad, 401/403 → kein Abruf der Seite", async () => {
    for (const robots of [html("", 200), { status: 403, kopf: {}, inhalt: Buffer.alloc(0) }]) {
      const verbot: Antwort = robots.status === 200 ? { status: 200, kopf: { "content-type": "text/plain" }, inhalt: Buffer.from("User-agent: *\nDisallow: /expose") } : robots;
      const g = gegenstelle({ "b.example /robots.txt": verbot, "b.example /expose/1": html(`<p>${LANG}</p>`) });
      expect(await grund(holeAnzeige("https://b.example/expose/1", { transport: g.transport, aufloeser: OEFFENTLICH }))).toBe("robots");
      expect(g.anfragen.map((a) => a.ziel.pfad)).toEqual(["/robots.txt"]);
    }
  });

  it("403, 429 und 503 → gesperrt, ohne Wiederholung; Bot-Schutz-Seite → kein Text", async () => {
    for (const status of [401, 403, 429, 503]) {
      const g = gegenstelle({ "c.example /x": html("nein", status) });
      expect(await grund(holeAnzeige("https://c.example/x", { transport: g.transport, aufloeser: OEFFENTLICH }))).toBe("gesperrt");
      expect(g.anfragen.filter((a) => a.ziel.pfad === "/x")).toHaveLength(1);
    }
    const g = gegenstelle({ "c.example /x": html(`<div id="px-captcha">Bitte bestätigen Sie, dass Sie kein Roboter sind</div>`) });
    expect(await grund(holeAnzeige("https://c.example/x", { transport: g.transport, aufloeser: OEFFENTLICH }))).toBe("kein-text");
  });

  it("private Ziele: Adresse, Auflösung (auch nur eine von mehreren Adressen), Weiterleitung", async () => {
    const g = gegenstelle({ "d.example /x": weiter("https://intern.example/geheim"), "d.example /y": weiter("https://127.0.0.1/") });
    const aufloeser: Aufloeser = async (h) =>
      h === "intern.example" ? [{ address: "10.0.0.5", family: 4 }] : h === "zwei.example" ? [{ address: "93.184.216.34", family: 4 }, { address: "::1", family: 6 }] : [{ address: "93.184.216.34", family: 4 }];
    const deps = { transport: g.transport, aufloeser };
    expect(await grund(holeAnzeige("https://192.168.0.10/", deps))).toBe("privat");
    expect(await grund(holeAnzeige("https://zwei.example/", deps))).toBe("privat");
    expect(await grund(holeAnzeige("https://d.example/x", deps))).toBe("privat");
    expect(await grund(holeAnzeige("https://d.example/y", deps))).toBe("weiterleitung");
    expect(g.anfragen.some((a) => a.ziel.ip !== "93.184.216.34")).toBe(false);
  });

  it("Weiterleitungen: höchstens 3, nur https, jede Station mit robots.txt ihres Hosts", async () => {
    const g = gegenstelle({
      "e.example /1": weiter("/2"),
      "e.example /2": weiter("https://f.example/3"),
      "f.example /3": weiter("/4"),
      "f.example /4": html(`<p>${LANG}</p>`),
      "e.example /http": weiter("http://e.example/klar"),
      "e.example /a": weiter("/b"),
      "e.example /b": weiter("/c"),
      "e.example /c": weiter("/d"),
      "e.example /d": weiter("/e"),
    });
    const deps = { transport: g.transport, aufloeser: OEFFENTLICH };
    expect(await holeAnzeige("https://e.example/1", deps)).toMatchObject({ host: "f.example", url: "https://f.example/4" });
    expect(g.anfragen.filter((a) => a.ziel.pfad === "/robots.txt").map((a) => a.ziel.host)).toEqual(["e.example", "f.example"]);
    expect(await grund(holeAnzeige("https://e.example/http", deps))).toBe("weiterleitung");
    expect(await grund(holeAnzeige("https://e.example/a", deps))).toBe("weiterleitung");
  });

  it("zu groß, Zeitlimit (Transport und Gesamtfrist), Netzfehler", async () => {
    const g = gegenstelle({
      "g.example /gross": new TransportFehler("gross"),
      "g.example /zeit": new TransportFehler("zeit"),
      "g.example /netz": new TransportFehler("netz"),
      "g.example /langsam": weiter("/z"),
    });
    const deps = { transport: g.transport, aufloeser: OEFFENTLICH };
    expect(await grund(holeAnzeige("https://g.example/gross", deps))).toBe("gross");
    expect(await grund(holeAnzeige("https://g.example/zeit", deps))).toBe("zeit");
    expect(await grund(holeAnzeige("https://g.example/netz", deps))).toBe("netz");
    // Jede Anfrage dauert 6 s: robots.txt (Rest 10 s), Seite (Rest 4 s, Weiterleitung), Ziel: Frist vorbei.
    let uhr = 0;
    const restzeiten: number[] = [];
    const langsam: Transport = async (ziel, o) => {
      restzeiten.push(o.zeitlimitMs);
      uhr += 6_000;
      return g.transport(ziel, o);
    };
    expect(await grund(holeAnzeige("https://g.example/langsam", { transport: langsam, aufloeser: OEFFENTLICH, jetzt: () => uhr }))).toBe("zeit");
    expect(restzeiten).toEqual([10_000, 4_000]);
  });

  it("DNS-Rebinding: je Host genau eine Auflösung, alle Verbindungen an die geprüfte Adresse", async () => {
    let aufrufe = 0;
    const wechselnd: Aufloeser = async () => (aufrufe++ === 0 ? [{ address: "93.184.216.34", family: 4 }] : [{ address: "127.0.0.1", family: 4 }]);
    const g = gegenstelle({ "h.example /x": weiter("/y"), "h.example /y": html(`<p>${LANG}</p>`) });
    expect(await holeAnzeige("https://h.example/x", { transport: g.transport, aufloeser: wechselnd })).toMatchObject({ art: "html" });
    expect(aufrufe).toBe(1);
    expect(g.anfragen).toHaveLength(3);
    expect(g.anfragen.every((a) => a.ziel.ip === "93.184.216.34")).toBe(true);
  });

  it("Meldungen nennen den Rat, die Seite als PDF zu speichern", async () => {
    const e = await holeAnzeige("http://x.example/", { transport: gegenstelle({}).transport, aufloeser: OEFFENTLICH }).catch((x: Error) => x);
    expect((e as Error).message).toMatch(/als PDF speichern und hochladen oder vom Handy teilen/);
  });
});
