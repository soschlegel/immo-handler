// Job „Datei aufräumen“ (Paket „mieteradresse“): Der Eingang der Mieter merkt eine Datei vor, die er abgelegt oder deren Eintrag er entfernt hat;
// gelöscht wird sie nur, wenn nirgends mehr ein Verweis steht (`raeumeDateiAuf`).

import { raeumeDateiAuf } from "@/server/dienste/dokument-ablage";
import { istSha256 } from "@/server/speicher";
import { EndgueltigerFehler, type JobArt } from "../registry";

export const dateiAufraeumen: JobArt = {
  async ausfuehren(job) {
    const hash = (job.nutzlast as { objekt?: unknown } | null)?.objekt;
    if (typeof hash !== "string" || !istSha256(hash)) throw new EndgueltigerFehler("Ungültiger Hash.");
    await raeumeDateiAuf(hash);
  },
};
