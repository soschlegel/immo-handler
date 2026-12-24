// PDF „Für den Steuerberater“ (Paket „steuer2“): ?jahr=2025&format=pdf|zip, optional &wohnobjekt=… und &eigentuemer=….
// Nur mit Web-Sitzung ab VIEWER (401 ohne, 403 für Mieter); API-Keys gelten hier nicht. `zip` enthält zusätzlich die
// Belege der Jahresmappe (Grenzen → 413). Höchstens zwei Exporte gleichzeitig (429, lesbarer Text). Nie im Cache.

import { dateiRichtlinie } from "@/lib/kopfzeilen";
import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { EingabeFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { belegZip } from "@/server/belege/zip";
import { bereiteSteuerberaterZipVor, erzeugeSteuerberaterPdf } from "@/server/dienste/steuerberater";
import { disposition } from "@/server/dokument-antwort";
import { plaetze, strom } from "@/server/last/plaetze";

const KOPF = {
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "private, no-store",
  "Content-Security-Policy": dateiRichtlinie("application/octet-stream"),
};

export const GET = mitFehlerbehandlung(async (request: Request) => {
  const akteur = await verlangeAkteur();
  const p = new URL(request.url).searchParams;
  const jahrText = p.get("jahr") ?? "";
  const jahr = Number(jahrText);
  if (!/^\d{4}$/.test(jahrText) || jahr < 1900 || jahr > 2200) throw new EingabeFehler({ jahr: "Bitte ein Jahr wie 2025 angeben." }, "Bitte ein Jahr wie 2025 angeben.");
  const format = p.get("format") ?? "pdf";
  if (format !== "zip" && format !== "pdf") throw new EingabeFehler({ format: "zip oder pdf" }, "Bitte format=zip oder format=pdf angeben.");
  const id = (name: string) => (p.get(name) ?? "").slice(0, 100) || null;
  const wahl = { jahr, eigentuemerId: id("eigentuemer"), wohnobjektId: id("wohnobjekt") };

  let freigeben: () => void;
  try {
    freigeben = plaetze.export.belege();
  } catch (fehler) {
    if (!(fehler instanceof ZuVieleAnfragenFehler)) throw fehler;
    return new Response(fehler.message, { status: 429, headers: { ...KOPF, "Content-Type": "text/plain; charset=utf-8", "Retry-After": String(fehler.wartenSekunden) } });
  }
  try {
    if (format === "zip") {
      const { exp, pdf, dateiname } = await bereiteSteuerberaterZipVor(akteur, wahl);
      // Der Platz bleibt belegt, bis der Strom zu Ende gelesen oder abgebrochen ist.
      return new Response(strom(await belegZip(exp, undefined, [{ name: "Steuerberater.pdf", daten: pdf }]), freigeben), {
        headers: { ...KOPF, "Content-Type": "application/zip", "Content-Disposition": disposition("attachment", dateiname) },
      });
    }
    const { pdf, dateiname } = await erzeugeSteuerberaterPdf(akteur, wahl);
    freigeben();
    return new Response(new Uint8Array(pdf), {
      headers: { ...KOPF, "Content-Type": "application/pdf", "Content-Length": String(pdf.length), "Content-Disposition": disposition("attachment", dateiname) },
    });
  } catch (fehler) {
    freigeben();
    throw fehler;
  }
});
