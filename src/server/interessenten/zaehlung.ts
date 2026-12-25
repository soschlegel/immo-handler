// Welche Links für die Begrenzung zusammen zählen (Paket „interessenten“): alle desselben Interessenten und Zeitpunkts bzw. alle offenen
// Links derselben Einheit, auch widerrufene und ersetzte. Eine Regel für die Grenze und ihre Anzeige.

import type { Prisma } from "@/generated/prisma/client";
import type { InteressentPhase } from "@/lib/interessenten/arten";

export function gezaehlteLinks(l: { interessentId: string | null; wohnungId: string; phase: InteressentPhase }): Prisma.InteressentLinkWhereInput {
  return l.interessentId ? { interessentId: l.interessentId, phase: l.phase } : { wohnungId: l.wohnungId, interessentId: null };
}
