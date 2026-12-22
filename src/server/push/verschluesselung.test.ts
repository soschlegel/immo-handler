// Web Push: Verschlüsselung gegen RFC 8291 Anhang A, Entschlüsselung wie ein Browser (unabhängig über ECDH des
// Empfängers), VAPID-Signatur mit dem öffentlichen Schlüssel geprüft.

import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { erzeugeVapidSchluessel, pushAnfrage, vapidKopf, verschluessle } from "./verschluesselung";

const b = (s: string) => Buffer.from(s, "base64url");

// RFC 8291, Anhang A
const RFC = {
  klartext: "V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24",
  asPrivat: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  uaPrivat: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
  salz: "DGv6ra1nlYgDCS1FRnbzlw",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  rumpf:
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

/** Entschlüsseln wie der Browser (RFC 8291 aus Sicht des Empfängers). */
function entschluessle(rumpf: Buffer, uaPrivat: Buffer, auth: Buffer): Buffer {
  const salz = rumpf.subarray(0, 16);
  const idlen = rumpf[20];
  const asPublic = rumpf.subarray(21, 21 + idlen);
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(uaPrivat);
  const uaPublic = ecdh.getPublicKey();
  const secret = ecdh.computeSecret(asPublic);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync("sha256", secret, auth, info, 32));
  const cek = Buffer.from(hkdfSync("sha256", ikm, salz, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salz, Buffer.from("Content-Encoding: nonce\0"), 12));
  const daten = rumpf.subarray(21 + idlen);
  const d = createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(daten.subarray(daten.length - 16));
  const klar = Buffer.concat([d.update(daten.subarray(0, daten.length - 16)), d.final()]);
  expect(klar[klar.length - 1]).toBe(0x02);
  return klar.subarray(0, klar.length - 1);
}

describe("Web Push: Verschlüsselung (aes128gcm)", () => {
  it("liefert genau den Rumpf aus RFC 8291 Anhang A", () => {
    const rumpf = verschluessle(b(RFC.klartext), { p256dh: RFC.uaPublic, auth: RFC.auth }, { salz: b(RFC.salz), absenderPrivat: b(RFC.asPrivat) });
    expect(rumpf.toString("base64url")).toBe(RFC.rumpf);
    expect(rumpf.readUInt32BE(16)).toBe(4096);
  });

  it("ein Empfänger entschlüsselt eine zufällig verschlüsselte Nachricht", () => {
    const empfaenger = createECDH("prime256v1");
    empfaenger.generateKeys();
    const auth = Buffer.alloc(16, 7);
    const abo = { p256dh: empfaenger.getPublicKey().toString("base64url"), auth: auth.toString("base64url") };
    const text = Buffer.from(JSON.stringify({ titel: "Hinweis", text: "Ein Mietverhältnis ist im Rückstand" }));
    const r1 = verschluessle(text, abo);
    const r2 = verschluessle(text, abo);
    expect(r1.equals(r2)).toBe(false); // neues Salz und neuer Absenderschlüssel je Nachricht
    expect(entschluessle(r1, empfaenger.getPrivateKey(), auth).equals(text)).toBe(true);
  });

  it("lehnt kaputte Schlüssel und zu lange Nachrichten ab", () => {
    expect(() => verschluessle(Buffer.from("x"), { p256dh: "AAAA", auth: RFC.auth })).toThrow(/ungültig/);
    expect(() => verschluessle(Buffer.from("x"), { p256dh: RFC.uaPublic, auth: "AAAA" })).toThrow(/ungültig/);
    const kein = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString("base64url"); // kein Punkt der Kurve
    expect(() => verschluessle(Buffer.from("x"), { p256dh: kein, auth: RFC.auth })).toThrow(/ungültig/);
    expect(() => verschluessle(Buffer.alloc(5000), { p256dh: RFC.uaPublic, auth: RFC.auth })).toThrow(/zu lang/);
  });
});

describe("Web Push: VAPID (RFC 8292)", () => {
  it("JWT mit ES256, aud = Ursprung des Endpunkts, k = öffentlicher Schlüssel; Signatur prüfbar", () => {
    const v = erzeugeVapidSchluessel();
    expect(b(v.oeffentlich)).toHaveLength(65);
    const jetzt = new Date("2026-12-22T10:00:00Z");
    const kopf = vapidKopf("https://fcm.googleapis.com/fcm/send/abc", v, "https://immo.example.org", jetzt);
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(kopf)!;
    expect(m).not.toBeNull();
    expect(JSON.parse(b(m[1]).toString())).toEqual({ typ: "JWT", alg: "ES256" });
    expect(JSON.parse(b(m[2]).toString())).toEqual({ aud: "https://fcm.googleapis.com", exp: jetzt.getTime() / 1000 + 12 * 3600, sub: "https://immo.example.org" });
    expect(m[4]).toBe(v.oeffentlich);
    const pub = createPublicKey({ key: { kty: "EC", crv: "P-256", x: v.privatJwk.x, y: v.privatJwk.y }, format: "jwk" });
    expect(verify("sha256", Buffer.from(`${m[1]}.${m[2]}`), { key: pub, dsaEncoding: "ieee-p1363" }, b(m[3]))).toBe(true);
  });

  it("Anfrage: Kopfzeilen nach RFC 8030/8188, Rumpf entschlüsselbar", () => {
    const v = erzeugeVapidSchluessel();
    const empfaenger = createECDH("prime256v1");
    empfaenger.generateKeys();
    const auth = Buffer.alloc(16, 3);
    const { kopf, rumpf } = pushAnfrage(
      "https://updates.push.services.mozilla.com/wpush/v2/x",
      { p256dh: empfaenger.getPublicKey().toString("base64url"), auth: auth.toString("base64url") },
      { titel: "T", text: "X", ziel: "/was-steht-an" },
      v,
      "https://immo.example.org",
    );
    expect(kopf).toMatchObject({ "content-encoding": "aes128gcm", ttl: "86400", "content-length": String(rumpf.length) });
    expect(JSON.parse(entschluessle(rumpf, empfaenger.getPrivateKey(), auth).toString())).toEqual({ titel: "T", text: "X", ziel: "/was-steht-an" });
  });
});
