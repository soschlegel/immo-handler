// CSV des Steuer-Reports eines Jahres (?jahr=2025). Nur mit Web-Sitzung ab VIEWER (401 ohne Sitzung, 403 für
// Mieter); API-Keys werden hier nicht angenommen – ein Bearer-Kopf ersetzt keine Sitzung.

import { steuerReportCsv, steuerReportDateiname } from "@/lib/steuer-report-csv";
import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { EingabeFehler } from "@/server/access/fehler";
import { ladeSteuerReport } from "@/server/dienste/steuer-report";

export const GET = mitFehlerbehandlung(async (request: Request) => {
  const akteur = await verlangeAkteur();
  const jahrText = new URL(request.url).searchParams.get("jahr") ?? "";
  const jahr = Number(jahrText);
  if (!/^\d{4}$/.test(jahrText) || jahr < 1900 || jahr > 2200) {
    throw new EingabeFehler({ jahr: "Bitte ein Jahr wie 2025 angeben." }, "Bitte ein Jahr wie 2025 angeben.");
  }
  const csv = steuerReportCsv(await ladeSteuerReport(akteur, jahr));
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${steuerReportDateiname(jahr)}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});
