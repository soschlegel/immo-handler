// Export der Jahresmappe (Pakete „belege“, „sichten“): ?format=zip|pdf&jahr=…&sicht=…&wohnobjekt=…|wohnung=…&steuer=…&art=…
// Nur mit Web-Sitzung ab VIEWER (401 ohne, 403 für Mieter und Key-Akteure); Grenzen → 413 mit Meldung. Der Dienst
// schreibt den Abruf ins AuditLog. Antwort immer als Download, nie im Cache. Höchstens zwei Exporte gleichzeitig je
// Prozess (Paket „sicher“); sonst 429 mit Retry-After und einer lesbaren Meldung (der Link öffnet sie im Browser).

import { leseMappenWahl } from "@/lib/belege/wahl";
import { dateiRichtlinie } from "@/lib/kopfzeilen";
import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { EingabeFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { belegSammelPdf } from "@/server/belege/sammel-pdf";
import { belegZip } from "@/server/belege/zip";
import { bereiteBelegExportVor } from "@/server/dienste/belege";
import { disposition } from "@/server/dokument-antwort";
import { plaetze, strom } from "@/server/last/plaetze";

const KOPF = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "private, no-store",
  "Content-Security-Policy": dateiRichtlinie("application/octet-stream"),
};

/** Volle Plätze: lesbarer Text statt JSON, weil der Export als Link im Browser geöffnet wird. */
function besetzt(fehler: ZuVieleAnfragenFehler): Response {
  return new Response(fehler.message, {
    status: 429,
    headers: { ...KOPF, "Content-Type": "text/plain; charset=utf-8", "Retry-After": String(fehler.wartenSekunden) },
  });
}

export const GET = mitFehlerbehandlung(async (request: Request) => {
  const akteur = await verlangeAkteur();
  const p = new URL(request.url).searchParams;
  const format = p.get("format");
  const { wahl, fehler } = leseMappenWahl(Object.fromEntries(p));
  if (format !== "zip" && format !== "pdf") throw new EingabeFehler({ format: "zip oder pdf" }, "Bitte format=zip oder format=pdf angeben.");
  if (wahl.jahr === null) fehler.jahr ??= "Bitte ein Jahr wie 2025 angeben.";
  const meldungen = Object.values(fehler).filter((m): m is string => Boolean(m));
  if (meldungen.length > 0) throw new EingabeFehler(fehler as Record<string, string>, meldungen.join(" "));

  let freigeben: () => void;
  try {
    freigeben = plaetze.export.belege();
  } catch (fehler) {
    if (fehler instanceof ZuVieleAnfragenFehler) return besetzt(fehler);
    throw fehler;
  }
  try {
    const exp = await bereiteBelegExportVor(akteur, { ...wahl, jahr: wahl.jahr! }, format);
    if (format === "zip") {
      // Der Platz bleibt belegt, bis der Strom zu Ende gelesen oder abgebrochen ist.
      return new Response(strom(await belegZip(exp), freigeben), {
        headers: { ...KOPF, "Content-Type": "application/zip", "Content-Disposition": disposition("attachment", exp.dateiname) },
      });
    }
    const { pdf } = await belegSammelPdf(exp);
    freigeben();
    return antwortPdf(pdf, exp.dateiname);
  } catch (fehler) {
    freigeben();
    throw fehler;
  }
});

function antwortPdf(pdf: Uint8Array, dateiname: string): Response {
  return new Response(new Uint8Array(pdf), {
    headers: {
      ...KOPF,
      "Content-Type": "application/pdf",
      "Content-Length": String(pdf.length),
      "Content-Disposition": disposition("attachment", dateiname),
    },
  });
}
