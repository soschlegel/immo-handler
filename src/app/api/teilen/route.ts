// Teilen-Ziel der installierten App (Web Share Target, src/app/manifest.ts) und Ziel des Knopfs „Dateien in den
// Eingang legen“ auf /eingang: nimmt Dateien als multipart/form-data an und legt sie im Eingang des angemeldeten
// Nutzers ab. Antwort ist immer eine Weiterleitung (303) auf eine Seite – der Aufruf ist eine Navigation.
//
// - Nur mit vollständiger Web-Sitzung (inkl. zweitem Faktor) ab Rolle EDITOR. Ohne Sitzung wird der Rumpf nicht
//   gelesen; die Anmeldeseite sagt, dass das Geteilte verloren ist. Mieter und Betrachter: Hinweisseite (403).
// - Schutz gegen fremde Seiten: siehe src/server/teilen/schutz.ts (SameSite=Lax plus Fetch-Metadaten/Origin).
//   Der Handler legt ausschließlich Einträge im Eingang des angemeldeten Nutzers ab.
// - Grenzen: 60 MB je Formular (beim Lesen erzwungen), 10 Dateien, 25 MB und erlaubte Typen je Datei,
//   50 offene Einträge (Dienst `eingang`).

import { MAX_TEILEN_BYTES, type TeilenStatus } from "@/lib/eingang";
import { istHttps, sicherheitsKopfzeilen } from "@/lib/kopfzeilen";
import { ladeSitzungsStand } from "@/server/access/akteur";
import { EingabeFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { istMieter, type Akteur } from "@/server/access/regeln";
import type { HochgeladeneDatei } from "@/server/dienste/dokumente";
import { AblageFehler, darfEingang, legeInEingangAb } from "@/server/dienste/eingang";
import { alsEineDatei } from "@/server/dienste/fotos-dokument";
import { appBasis } from "@/server/gmail/basis";
import { FormularFehler, leseTeilenFormular, ZuGrossFehler } from "@/server/teilen/formular";
import { pruefeTeilenHerkunft } from "@/server/teilen/schutz";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function weiter(ziel: string, schliessen = false): Response {
  const headers: Record<string, string> = { Location: ziel, "Cache-Control": "no-store" };
  // Ungelesenen Rest nicht mehr annehmen: Verbindung nach der Antwort schließen.
  if (schliessen) headers.Connection = "close";
  return new Response(null, { status: 303, headers });
}

function status(s: TeilenStatus, zusatz: Record<string, number | string> = {}, schliessen = false): Response {
  const q = new URLSearchParams({ status: s });
  for (const [k, v] of Object.entries(zusatz)) q.set(k, String(v));
  return weiter(`/eingang?${q}`, schliessen);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Schlichte Hinweisseite (die Anfrage ist eine Navigation, kein fetch). */
function hinweis(code: number, titel: string, text: string, link: { href: string; text: string }): Response {
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(titel)}</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.25rem;color:#1d2330;background:#fafbfc}@media(prefers-color-scheme:dark){body{color:#e6e8ec;background:#16181d}}a{color:#0f8a8f}</style></head><body><h1 style="font-size:1.25rem">${escapeHtml(titel)}</h1><p>${escapeHtml(text)}</p><p><a href="${link.href}">${escapeHtml(link.text)}</a></p></body></html>`;
  return new Response(html, {
    status: code,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", Connection: "close" },
  });
}

/** Mehrere Fotos als eine Datei; ohne Datei bleibt die Liste leer (der Eingang meldet „keine Datei“). */
async function alsEinPdf(akteur: Akteur, dateien: HochgeladeneDatei[], titel: string | null): Promise<HochgeladeneDatei[]> {
  const eine = await alsEineDatei(akteur, dateien.map((d) => ({ name: d.name, groesse: d.inhalt.length, lese: async () => d.inhalt })), { titel, fuerEingang: true });
  return eine ? [eine] : [];
}

/** Die Anfrage geht nicht durch src/proxy.ts (dessen Größengrenze), also hier dieselben Sicherheits-Kopfzeilen. */
export async function POST(request: Request): Promise<Response> {
  const antwort = await nimmAn(request);
  for (const [name, wert] of Object.entries(sicherheitsKopfzeilen({ https: istHttps(process.env.AUTH_URL) }))) antwort.headers.set(name, wert);
  return antwort;
}

async function nimmAn(request: Request): Promise<Response> {
  const herkunft = pruefeTeilenHerkunft({
    secFetchSite: request.headers.get("sec-fetch-site"),
    origin: request.headers.get("origin"),
    eigenerUrsprung: appBasis(request),
  });
  if (!herkunft.ok) {
    return hinweis(403, "Nicht angenommen", "Dateien lassen sich nur aus der App selbst oder über das Teilen-Menü des Geräts in den Eingang legen.", {
      href: "/",
      text: "Zur Immobilienverwaltung",
    });
  }

  const stand = await ladeSitzungsStand();
  if (stand.stand === "keine") return weiter("/anmelden?fehler=teilen-abgemeldet", true);
  if (stand.stand === "zweiter-faktor") return weiter("/anmelden/zweiter-faktor", true);
  const akteur = stand.akteur;
  if (!darfEingang(akteur)) {
    const mieter = istMieter(akteur);
    return hinweis(
      403,
      "Teilen nicht möglich",
      mieter
        ? "Mit einem Mieter-Zugang lassen sich keine Dateien an die Immobilienverwaltung teilen. Bitte schicken Sie Unterlagen Ihrer Vermieterin oder Ihrem Vermieter wie gewohnt."
        : "Dateien in den Eingang legen ist erst ab der Rolle Bearbeiter möglich. Bitte eine Administratorin oder einen Administrator fragen.",
      mieter ? { href: "/mein", text: "Zum Mieter-Bereich" } : { href: "/", text: "Zur Übersicht" },
    );
  }

  let formular;
  try {
    formular = await leseTeilenFormular(request, MAX_TEILEN_BYTES);
  } catch (fehler) {
    if (fehler instanceof ZuGrossFehler) return status("zu-gross", {}, true);
    if (fehler instanceof FormularFehler) return status("ungueltig", {}, true);
    console.error("[teilen]", fehler);
    return status("fehler", {}, true);
  }

  try {
    // Paket „fotos“: „Als ein Dokument (PDF) ablegen“ im Dialog des Eingangs
    const dateien = formular.zusammen ? await alsEinPdf(akteur, formular.dateien, formular.titel) : formular.dateien;
    const e = await legeInEingangAb(akteur, dateien, { titel: formular.titel, text: formular.text });
    if (e.angelegt.length === 0) return status("abgelehnt", { abgelehnt: e.abgelehnt.length });
    if (e.abgelehnt.length > 0) return status("teilweise", { angenommen: e.angelegt.length, abgelehnt: e.abgelehnt.length });
    // Kamen mehrere Fotos zusammen an, bietet der Eingang an, sie zu einem PDF zusammenzufügen (Reihenfolge wie geteilt).
    return status("ok", { angenommen: e.angelegt.length, ...(e.angelegt.length > 1 ? { zusammen: e.angelegt.join(",") } : {}) });
  } catch (fehler) {
    if (fehler instanceof AblageFehler) return status(fehler.grund);
    if (fehler instanceof ZuVieleAnfragenFehler) return status("besetzt");
    if (fehler instanceof EingabeFehler) return status("zusammen");
    console.error("[teilen]", fehler);
    return status("fehler");
  }
}
