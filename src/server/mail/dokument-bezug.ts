// Wozu gehört ein Dokument, das per E-Mail hinausgeht (Paket „pdfversand“)? Eine Stelle für Entwurf, Knöpfe und Vorschläge.

import type { Prisma } from "@/generated/prisma/client";
import type { MailBezug } from "./weg";

/** Ort eines Dokuments samt Mietverhältnis, auch über seine Abrechnung. */
export const DOKUMENT_ORT = {
  wohnobjektId: true,
  wohnungId: true,
  mietverhaeltnisId: true,
  mietverhaeltnis: { select: { wohnungId: true } },
  abrechnung: { select: { wohnungId: true, mietverhaeltnisId: true } },
} as const satisfies Prisma.DokumentSelect;
type Ort = Prisma.DokumentGetPayload<{ select: typeof DOKUMENT_ORT }>;

/** Einheit bzw. Wohnobjekt; null = noch nicht zugeordnet (Anhang einer E-Mail). Danach richten sich Rechte und Versandwege. */
export function bezugDesDokuments(d: Ort): Partial<MailBezug> | null {
  const wohnungId = d.wohnungId ?? d.mietverhaeltnis?.wohnungId ?? d.abrechnung?.wohnungId;
  return wohnungId ? { wohnungId } : d.wohnobjektId ? { wohnobjektId: d.wohnobjektId } : null;
}

export const mietverhaeltnisDesDokuments = (d: Ort): string | null => d.mietverhaeltnisId ?? d.abrechnung?.mietverhaeltnisId ?? null;
