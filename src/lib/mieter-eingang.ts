// Grenzen für den Eingang des Mieter-Images (Paket „luecken3“): Uploads von Mietern und Interessenten warten in DATA_ROOT/mieter/eingang, bis
// „mieter-dateien“ sie übernimmt – sonst Sekunden, bei einem stehenden Dienst beliebig lange. Reine Werte; geprüft wird in src/server/mieter-eingang.ts.
//
// Je Absender müssen die fünf Nachweise eines Links zu je 10 MB hineinpassen; daher die Vorgabe von 100 MB.

const MB = 1024 * 1024;

export interface EingangGrenzen {
  gesamtBytes: number;
  jeAbsenderBytes: number;
}

/** Ganze MB zwischen 1 und 1.000.000; Leeres und Unlesbares ergibt die Vorgabe, nie „ohne Grenze“. */
function megabyte(wert: string | undefined, vorgabe: number): number {
  const n = Math.floor(Number(wert?.trim() || Number.NaN));
  return (Number.isFinite(n) && n >= 1 ? Math.min(n, 1_000_000) : vorgabe) * MB;
}

export function eingangGrenzen(env: Record<string, string | undefined> = process.env): EingangGrenzen {
  return { gesamtBytes: megabyte(env.MIETER_EINGANG_MAX_MB, 1000), jeAbsenderBytes: megabyte(env.MIETER_EINGANG_MAX_MB_JE_ABSENDER, 100) };
}

/** Aktionen im AuditLog, an denen die Verwaltung abgelehnte Uploads erkennt. */
export const EINGANG_VOLL = "eingang-voll";
export const EINGANG_ABSENDER_VOLL = "eingang-absender-voll";
