import { Abzeichen } from "@/components/ui/abzeichen";
import { formatiereDatum } from "@/lib/datum";
import type { VertragsStand } from "@/lib/vertraege";

/** Abzeichen „Kündigung bis …“ bei Handlungsbedarf (90 Tage), „beendet“ oder der ruhige Vermerk zu einer Entscheidung dagegen. */
export function VertragsAbzeichen({ stand }: { stand: Omit<VertragsStand, "naechstesEnde"> }) {
  if (stand.handeln && stand.kuendigungBis) return <Abzeichen ton="warnung">Kündigung bis {formatiereDatum(stand.kuendigungBis)}</Abzeichen>;
  if (stand.beendet) return <Abzeichen>beendet</Abzeichen>;
  if (stand.entscheidung === "dauerhaft") return <Abzeichen>läuft weiter</Abzeichen>;
  if (stand.entscheidung === "termin") return <Abzeichen>zum {formatiereDatum(stand.kuendigungBis)} nicht kündigen</Abzeichen>;
  return null;
}
