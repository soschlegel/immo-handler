// Einstellungen › Mieter-Adresse (Paket „mieteradresse“, nur ADMIN über die Web-Sitzung): eingestellte Adresse, noch gültige Einladungslinks für
// Mieter, zweite Faktoren aus der Zeit vor der Umstellung und der Stand des Eingangs. Die gültigen Links für Interessenten liefert `listeEinladungslinks`.
//
// Ein Link lässt sich nie wieder anzeigen (gespeichert ist nur der Hash). Seine Gültigkeit hängt nicht an der Adresse: Er gilt auch unter der
// Mieter-Adresse. Die Liste dient dem Neuverschicken.

import { mieterAdresse } from "@/lib/mieter-image";
import { verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { faktorLesbar } from "@/server/anmeldung/zweiter-faktor";
import { db } from "@/server/db";
import { eingangStand } from "@/server/erinnerungen/mieter-eingang-stand";

const MIETER = { id: true, name: true, email: true, mietverhaeltnisId: true, mietverhaeltnis: { select: { wohnung: { select: { bezeichnung: true, wohnobjekt: { select: { name: true } } } } } } } as const;

export async function holeMieterAdresse(akteur: Akteur) {
  verlangeVerwalten(akteur);
  const adresse = mieterAdresse();
  const einladungen = await db.mieterEinladung.findMany({
    where: { eingeloestAm: null, laeuftAbAm: { gt: new Date() } },
    select: { id: true, erstelltAm: true, laeuftAbAm: true, mieter: { select: { ...MIETER, zugang: { select: { user: { select: { totpAktivSeit: true } } } } } } },
    orderBy: [{ laeuftAbAm: "asc" }, { id: "asc" }],
  });
  const konten = adresse
    ? await db.user.findMany({
        where: { rolle: "MIETER", totpAktivSeit: { not: null }, mieterZugaenge: { some: { gesperrtAm: null } } },
        select: { totpGeheimnisVerschluesselt: true, mieterZugaenge: { where: { gesperrtAm: null }, select: { mieter: { select: MIETER } }, orderBy: { erstelltAm: "asc" }, take: 1 } },
        orderBy: { email: "asc" },
      })
    : [];
  return {
    adresse,
    eingang: await eingangStand(),
    einladungen: einladungen.map(({ mieter: { zugang, ...mieter }, ...e }) => ({ ...e, mieter, zuruecksetzen: zugang !== null, zweiterFaktor: Boolean(zugang?.user.totpAktivSeit) })),
    /** Mit dem Schlüssel der Verwaltung lesbar heißt: dort eingerichtet, unter der Mieter-Adresse also unbrauchbar. */
    alteFaktoren: konten.filter((k) => faktorLesbar(k.totpGeheimnisVerschluesselt)).map((k) => k.mieterZugaenge[0].mieter),
  };
}
export type MieterAdresseStand = Awaited<ReturnType<typeof holeMieterAdresse>>;
