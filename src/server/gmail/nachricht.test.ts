import { describe, expect, it } from "vitest";
import { htmlZuText } from "./html-text";
import { base64urlZuBuffer, dekodiereKopf, leseAdressliste, werteNachrichtAus, type GmailNachricht, type GmailTeil } from "./nachricht";

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const kopf = (name: string, value: string) => ({ name, value });

function nachricht(payload: GmailTeil, kopfzeilen: { name: string; value: string }[] = []): GmailNachricht {
  return {
    id: "m1",
    threadId: "t1",
    internalDate: String(Date.UTC(2026, 0, 2)),
    payload: {
      ...payload,
      headers: [
        kopf("From", '"Müller, Hans" <Hans.Mueller@Verwaltung.de>'),
        kopf("To", "Ich <ich@gmail.com>, b@x.de"),
        kopf("Cc", "c@y.de"),
        kopf("Subject", "Hausgeld 2025"),
        kopf("Date", "Fri, 2 Jan 2026 10:15:00 +0100"),
        kopf("Message-ID", "<abc@verwaltung.de>"),
        ...kopfzeilen,
        ...(payload.headers ?? []),
      ],
    },
  };
}

describe("werteNachrichtAus", () => {
  it("liest Kopfzeilen, Adressen und Datum", () => {
    const n = werteNachrichtAus(nachricht({ mimeType: "text/plain", body: { data: b64("Hallo") } }));
    expect(n.vonAdresse).toBe("hans.mueller@verwaltung.de");
    expect(n.von).toBe('"Müller, Hans" <Hans.Mueller@Verwaltung.de>');
    expect(n.an.map((a) => a.adresse)).toEqual(["ich@gmail.com", "b@x.de"]);
    expect(n.cc.map((a) => a.adresse)).toEqual(["c@y.de"]);
    expect(n.betreff).toBe("Hausgeld 2025");
    expect(n.datum.toISOString()).toBe("2026-01-02T09:15:00.000Z");
    expect(n.messageId).toBe("<abc@verwaltung.de>");
    expect(n.text).toBe("Hallo");
  });

  it("Mehrteiler: Klartext vor HTML, Anhänge mit Id, eingebettete Bilder übersprungen", () => {
    const n = werteNachrichtAus(
      nachricht({
        mimeType: "multipart/mixed",
        parts: [
          {
            mimeType: "multipart/related",
            parts: [
              {
                mimeType: "multipart/alternative",
                parts: [
                  { mimeType: "text/plain", headers: [kopf("Content-Type", "text/plain; charset=utf-8")], body: { data: b64("Text ä") } },
                  { mimeType: "text/html", body: { data: b64("<p>HTML</p>") } },
                ],
              },
              { mimeType: "image/png", filename: "logo.png", headers: [kopf("Content-ID", "<logo>")], body: { attachmentId: "x1", size: 100 } },
              { mimeType: "image/gif", filename: "", headers: [kopf("Content-ID", "<spacer>")], body: { data: b64("GIF89a"), size: 6 } },
            ],
          },
          {
            mimeType: "application/pdf",
            filename: "Abrechnung.pdf",
            headers: [kopf("Content-Disposition", 'attachment; filename="Abrechnung.pdf"')],
            body: { attachmentId: "a1", size: 1234 },
          },
          {
            mimeType: "image/jpeg",
            filename: "foto.jpg",
            headers: [kopf("Content-ID", "<foto>"), kopf("Content-Disposition", "attachment; filename=foto.jpg")],
            body: { attachmentId: "a2", size: 5 },
          },
        ],
      }),
    );
    expect(n.text).toBe("Text ä");
    // Bilder kommen mit Merkmal mit; ob sie abgelegt werden, entscheidet speichern.ts mit dem Inhalt (bilder.ts).
    expect(n.anhaenge.map((a) => [a.dateiname, a.attachmentId, a.groesse, a.einbettung])).toEqual([
      ["logo.png", "x1", 100, "content-id"],
      ["bild.gif", null, 6, "content-id"],
      ["Abrechnung.pdf", "a1", 1234, null],
      ["foto.jpg", "a2", 5, null],
    ]);
  });

  it("Outlook: Bild mit „attachment“, aber per cid: im HTML angezeigt, gilt als eingebettet", () => {
    const n = werteNachrichtAus(
      nachricht({
        mimeType: "multipart/related",
        parts: [
          { mimeType: "text/html", body: { data: b64('<p>Gruß</p><img src="cid:image001.png@01DB1234.5678">') } },
          {
            mimeType: "image/png",
            filename: "image001.png",
            headers: [kopf("Content-ID", "<image001.png@01DB1234.5678>"), kopf("Content-Disposition", 'attachment; filename="image001.png"')],
            body: { attachmentId: "b1", size: 9000 },
          },
          {
            mimeType: "image/jpeg",
            filename: "IMG_0001.JPG",
            headers: [kopf("Content-Disposition", 'attachment; filename="IMG_0001.JPG"')],
            body: { attachmentId: "b2", size: 2_000_000 },
          },
        ],
      }),
    );
    expect(n.text).toBe("Gruß");
    expect(n.anhaenge.map((a) => [a.dateiname, a.einbettung])).toEqual([
      ["image001.png", "cid-verweis"],
      ["IMG_0001.JPG", null],
    ]);
  });

  it("base64url mit - und _ wird richtig dekodiert", () => {
    const bytes = Buffer.from([0xfb, 0xff, 0xbf, 0x3e, 0x3f]);
    const kodiert = b64(bytes);
    expect(kodiert).toMatch(/[-_]/);
    expect(base64urlZuBuffer(kodiert)).toEqual(bytes);
    const n = werteNachrichtAus(nachricht({ mimeType: "application/pdf", filename: "x.pdf", body: { data: kodiert, size: 5 } }));
    expect(n.anhaenge[0].daten).toEqual(bytes);
  });

  it("Zeichensätze: ISO-8859-1 und Windows-1252 im Text", () => {
    const latin1 = Buffer.from([0x47, 0x72, 0xfc, 0xdf, 0x65, 0x20, 0x80]); // „Grüße €“ in windows-1252
    const n = werteNachrichtAus(
      nachricht({ mimeType: "text/plain", headers: [kopf("Content-Type", 'text/plain; charset="windows-1252"')], body: { data: b64(latin1) } }),
    );
    expect(n.text).toBe("Grüße €");
    const m = werteNachrichtAus(
      nachricht({ mimeType: "text/plain", headers: [kopf("Content-Type", "text/plain; charset=iso-8859-1")], body: { data: b64(Buffer.from([0xe4, 0xf6])) } }),
    );
    expect(m.text).toBe("äö");
  });

  it("unbekannter Zeichensatz fällt auf UTF-8 zurück", () => {
    const n = werteNachrichtAus(
      nachricht({ mimeType: "text/plain", headers: [kopf("Content-Type", "text/plain; charset=x-unbekannt")], body: { data: b64("Grüße") } }),
    );
    expect(n.text).toBe("Grüße");
  });

  it("kodierte Kopfzeilen (RFC 2047) in Betreff, Absender und Dateiname", () => {
    const n = werteNachrichtAus(
      nachricht(
        {
          mimeType: "multipart/mixed",
          parts: [
            { mimeType: "text/plain", body: { data: b64("x") } },
            { mimeType: "application/pdf", filename: "=?UTF-8?B?w5xiZXJzaWNodC5wZGY=?=", body: { attachmentId: "a", size: 1 } },
          ],
        },
        [],
      ),
    );
    expect(n.anhaenge[0].dateiname).toBe("Übersicht.pdf");
    expect(dekodiereKopf("=?ISO-8859-1?Q?Gr=FC=DFe_aus_K=F6ln?=")).toBe("Grüße aus Köln");
    expect(dekodiereKopf("=?UTF-8?B?SGF1c2dlbGQg?= =?UTF-8?B?MjAyNQ==?=")).toBe("Hausgeld 2025");
    expect(dekodiereKopf("Normaler Betreff")).toBe("Normaler Betreff");
  });

  it("ohne Klartext: HTML zu Text, Skripte, Stile und Bilder fallen weg", () => {
    const html =
      '<html><head><title>T</title><style>p{color:red}</style><script>alert("x")</script></head>' +
      '<body><p>Sehr geehrte&nbsp;Damen &amp; Herren,</p><img src="https://tracker.example/pixel.gif">' +
      '<div>Zeile 2<br>Zeile 3</div><a href="https://phish.example">hier klicken</a><script>document.cookie</script>' +
      "<p>&lt;script&gt; bleibt Text &#8364; &#x41;</p></body></html>";
    const n = werteNachrichtAus(nachricht({ mimeType: "text/html", body: { data: b64(html) } }));
    expect(n.text).toBe("Sehr geehrte Damen & Herren,\n\nZeile 2\nZeile 3\nhier klicken\n<script> bleibt Text € A");
    expect(n.text).not.toContain("alert");
    expect(n.text).not.toContain("tracker");
    expect(n.text).not.toContain("phish");
    expect(n.text).not.toContain("color");
  });

  it("leerer Klartext neben HTML: HTML wird genommen", () => {
    const n = werteNachrichtAus(
      nachricht({
        mimeType: "multipart/alternative",
        parts: [
          { mimeType: "text/plain", body: { data: b64("  ") } },
          { mimeType: "text/html", body: { data: b64("<b>Inhalt</b>") } },
        ],
      }),
    );
    expect(n.text).toBe("Inhalt");
  });

  it("fehlendes Datum: internalDate", () => {
    const n = werteNachrichtAus({ id: "x", internalDate: "1700000000000", payload: { mimeType: "text/plain", headers: [], body: {} } });
    expect(n.datum.getTime()).toBe(1700000000000);
    expect(n.threadId).toBe("x");
    expect(n.vonAdresse).toBe("");
  });
});

describe("leseAdressliste", () => {
  it("beachtet Anführungszeichen und Kommas im Namen", () => {
    expect(leseAdressliste('"Nach, Vor" <a@b.de>, c@d.de; Name <E@F.de>')).toEqual([
      { name: "Nach, Vor", adresse: "a@b.de" },
      { name: null, adresse: "c@d.de" },
      { name: "Name", adresse: "e@f.de" },
    ]);
  });
});

describe("htmlZuText", () => {
  it("entfernt nicht geschlossene Skripte bis zum Ende", () => {
    expect(htmlZuText("Hallo<script>böse")).toBe("Hallo");
  });

  it("entfernt Kommentare und iframes samt Inhalt", () => {
    expect(htmlZuText("a<!-- geheim -->b<iframe src=x>c</iframe>d")).toBe("abd");
  });
});
