// Job „kontoabgleich-neu“ (Paket „abgleich“): offene Umsätze einer Person neu bewerten, nachdem jemand anderes eine
// Darlehensnummer oder eine gemerkte Zuordnung geändert hat. Bucht und verknüpft nichts. Objekt = Id der Person; ihr Akteur
// entsteht frisch wie bei den Erinnerungen (gesperrte Personen fallen heraus).

import { hatMindestens } from "@/server/access/regeln";
import { personenFuerLauf } from "@/server/erinnerungen/personen";
import { bewerteOffeneNeu } from "@/server/kontoabgleich/neu-bewerten";
import type { JobArt } from "../registry";

export const kontoabgleichNeu: JobArt = {
  async ausfuehren(job) {
    const [person] = await personenFuerLauf((job.nutzlast as { objekt: string }).objekt);
    if (!person || !hatMindestens(person.akteur.nutzer.rolle, "EDITOR")) return;
    await bewerteOffeneNeu(person.akteur);
  },
};
