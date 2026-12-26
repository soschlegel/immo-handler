"use server";

// Ausgehende E-Mails (Paket „mailversand“). Rechte und Regeln prüfen die Dienste; gesendet wird nur über `sendeMailAktion` aus der Vorschau
// und die Testnachricht der Administratoren.

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { setzeMailEinstellung } from "@/server/dienste/mail-einstellung";
import { aendereMailEntwurf, entferneMailAnhang, entwirfAntwortMail, entwirfAuftragMail, entwirfSchreibenMail, haengeMailDokumentAn, kopiereMailAlsEntwurf, loescheMail } from "@/server/dienste/mail-entwuerfe";
import { klaereMail, sendeMail, sendeTestnachricht } from "@/server/dienste/mail-versand";

const seite = (id: string, vorschau = false) => `/postfach/gesendet/${id}${vorschau ? "?schritt=vorschau" : ""}`;

type Entwurf = Awaited<ReturnType<typeof fuehreAus<{ id: string }>>>;
function zumEntwurf(a: Entwurf): AktionsErgebnis {
  if (!a.ok) return a.ergebnis;
  redirect(seite(a.wert.id));
}

export async function entwirfSchreibenMailAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return zumEntwurf(await fuehreAus((akteur) => entwirfSchreibenMail(akteur, text(daten, "dokumentId"))));
}

export async function entwirfAuftragMailAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const eingabe = { ...formularDaten(daten), angebot: daten.getAll("angebot").includes("ja"), mieterNennen: daten.getAll("mieterNennen").includes("ja"), fotoIds: daten.getAll("fotoIds") };
  return zumEntwurf(await fuehreAus((akteur) => entwirfAuftragMail(akteur, text(daten, "id"), eingabe)));
}

export async function entwirfAntwortMailAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return zumEntwurf(await fuehreAus((akteur) => entwirfAntwortMail(akteur, text(daten, "emailId"))));
}

export async function kopiereMailAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return zumEntwurf(await fuehreAus((akteur) => kopiereMailAlsEntwurf(akteur, text(daten, "id"))));
}

/** Speichert den Entwurf; mit `weiter=ja` geht es zur Vorschau. */
export async function speichereMailEntwurfAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const id = text(daten, "id");
  const a = await fuehreAus((akteur) => aendereMailEntwurf(akteur, id, text(daten, "baseVersion"), formularDaten(daten)));
  if (a.ok && text(daten, "weiter") === "ja") redirect(seite(id, true));
  return ergebnis(a);
}

export async function haengeMailDokumentAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => haengeMailDokumentAn(akteur, text(daten, "id"), text(daten, "baseVersion"), text(daten, "dokumentId"))));
}

export async function entferneMailAnhangAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entferneMailAnhang(akteur, text(daten, "id"), text(daten, "baseVersion"), text(daten, "anhangId"))));
}

export async function loescheMailAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheMail(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect("/postfach/gesendet");
}

/** „Jetzt senden“ in der Vorschau. Der Ausgang (gesendet, nicht gesendet, unklar) steht danach an der E-Mail. */
export async function sendeMailAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => sendeMail(akteur, text(daten, "id"), text(daten, "baseVersion"), text(daten, "absender")));
  if (!a.ok) return a.ergebnis;
  redirect(seite(a.wert.id));
}

export async function klaereMailAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => klaereMail(akteur, text(daten, "id"), text(daten, "baseVersion"), text(daten, "gesendet") === "ja")));
}

export async function setzeMailEinstellungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const eingabe = { ...formularDaten(daten), ...(daten.has("smtpPasswortEntfernen") ? { smtpPasswortEntfernen: daten.getAll("smtpPasswortEntfernen").includes("ja") } : {}) };
  return ergebnis(await fuehreAus((akteur) => setzeMailEinstellung(akteur, text(daten, "baseVersion"), eingabe)));
}

export async function sendeTestnachrichtAktion(): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => sendeTestnachricht(akteur));
  if (!a.ok) return a.ergebnis;
  return a.wert.ausgang === "gesendet" ? { status: "ok", zeitpunkt: Date.now() } : { status: "fehler", meldung: a.wert.fehler ?? "Die Testnachricht wurde nicht gesendet." };
}
