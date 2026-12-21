// Export der Jahresmappe (Pakete „belege“, „sichten“): ?format=zip|pdf&jahr=…&sicht=…&wohnobjekt=…|wohnung=…&steuer=…&art=…
// Nur mit Web-Sitzung ab VIEWER (401 ohne, 403 für Mieter und Key-Akteure); Grenzen → 413 mit Meldung. Der Dienst
// schreibt den Abruf ins AuditLog. Antwort immer als Download, nie im Cache.

import { leseMappenWahl } from "@/lib/belege/wahl";
import { dateiRichtlinie } from "@/lib/kopfzeilen";
import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { EingabeFehler } from "@/server/access/fehler";
import { belegSammelPdf } from "@/server/belege/sammel-pdf";
import { belegZip } from "@/server/belege/zip";
import { bereiteBelegExportVor } from "@/server/dienste/belege";
import { disposition } from "@/server/dokument-antwort";

const KOPF = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "private, no-store",
  "Content-Security-Policy": dateiRichtlinie("application/octet-stream"),
};

export const GET = mitFehlerbehandlung(async (request: Request) => {
  const akteur = await verlangeAkteur();
  const p = new URL(request.url).searchParams;
  const format = p.get("format");
  const { wahl, fehler } = leseMappenWahl(Object.fromEntries(p));
  if (format !== "zip" && format !== "pdf") throw new EingabeFehler({ format: "zip oder pdf" }, "Bitte format=zip oder format=pdf angeben.");
  if (wahl.jahr === null) fehler.jahr ??= "Bitte ein Jahr wie 2025 angeben.";
  const meldungen = Object.values(fehler).filter((m): m is string => Boolean(m));
  if (meldungen.length > 0) throw new EingabeFehler(fehler as Record<string, string>, meldungen.join(" "));

  const exp = await bereiteBelegExportVor(akteur, { ...wahl, jahr: wahl.jahr! }, format);
  if (format === "zip") {
    return new Response(await belegZip(exp), {
      headers: { ...KOPF, "Content-Type": "application/zip", "Content-Disposition": disposition("attachment", exp.dateiname) },
    });
  }
  const { pdf } = await belegSammelPdf(exp);
  return new Response(new Uint8Array(pdf), {
    headers: {
      ...KOPF,
      "Content-Type": "application/pdf",
      "Content-Length": String(pdf.length),
      "Content-Disposition": disposition("attachment", exp.dateiname),
    },
  });
});
