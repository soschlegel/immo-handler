// Anlass „mieter-eingang-voll“ (Paket „luecken3“), Schalter „Speicher für Dateien von Mietern“: Das Mieter-Image hat Uploads abgelehnt, weil der
// Eingang voll ist. Nur für Administratoren: Zu tun ist etwas auf dem Server. Eine Kette für alle Ablehnungen, also ein Hinweis, nicht je Versuch
// einer; wann er endet, sagt `eingangVollSeit`.

import { heute } from "@/lib/datum";
import { darfVerwalten } from "@/server/access/regeln";
import { eingangVollSeit } from "@/server/erinnerungen/mieter-eingang-stand";
import type { AnlassDefinition } from "../typen";

const KETTE = "mieter-eingang-voll";

export const mieterEingangAnlass: AnlassDefinition = {
  anlaesse: ["mieter-eingang-voll"],
  async finde(k) {
    const am = darfVerwalten(k.akteur) ? await eingangVollSeit(k.jetzt) : null;
    if (!am) return { funde: [] };
    const datum = heute(am);
    return { funde: [{ anlass: "mieter-eingang-voll", schluessel: `${KETTE}:${datum.toISOString().slice(0, 10)}`, kette: KETTE, datum, wiederbeleben: true }] };
  },
};
