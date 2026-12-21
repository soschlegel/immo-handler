// CSV des Steuer-Reports eines Jahres (?jahr=2025). Nur mit Web-Sitzung ab VIEWER (401 ohne Sitzung, 403 für
// Mieter); API-Keys werden hier nicht angenommen – ein Bearer-Kopf ersetzt keine Sitzung.

import { steuerReportCsv, steuerReportDateiname } from "@/lib/steuer-report-csv";
import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { EingabeFehler } from "@/server/access/fehler";
import { ladeSteuerReport } from "@/server/dienste/steuer-report";

export const GET = mitFehlerbehandlung(async (request: Request) => {
  const akteur = await verlangeAkteur();
  const suche = new URL(request.url).searchParams;
  const jahrText = suche.get("jahr") ?? "";
  const jahr = Number(jahrText);
  if (!/^\d{4}$/.test(jahrText) || jahr < 1900 || jahr > 2200) {
    throw new EingabeFehler({ jahr: "Bitte ein Jahr wie 2025 angeben." }, "Bitte ein Jahr wie 2025 angeben.");
  }
  // Paket „eigentuemer“: ?eigentuemer=<id> rechnet mit seinem Anteil (unbekannt → 404).
  const report = await ladeSteuerReport(akteur, jahr, (suche.get("eigentuemer") ?? "").slice(0, 100) || undefined);
  const csv = steuerReportCsv(report);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${steuerReportDateiname(jahr, report.eigentuemer?.name)}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});
