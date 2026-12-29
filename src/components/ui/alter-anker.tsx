"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useWaechter } from "@/components/formular/ungespeichert";
import { EINHEIT_SEITE } from "@/lib/einheit-reiter";
import { MV_SEITE } from "@/lib/mietverhaeltnis-reiter";
import { OBJEKT_SEITE } from "@/lib/objekt-reiter";

/** Einträge als Funktion, damit die Typen der Reiter je Seite nicht vermischt werden. */
const ZIEL = {
  wohnobjekt: (id: string, anker: string, offen: string) => OBJEKT_SEITE.ankerHref(id, anker, offen as Parameters<typeof OBJEKT_SEITE.ankerHref>[2]),
  wohnung: (id: string, anker: string, offen: string) => EINHEIT_SEITE.ankerHref(id, anker, offen as Parameters<typeof EINHEIT_SEITE.ankerHref>[2]),
  mietverhaeltnis: (id: string, anker: string, offen: string) => MV_SEITE.ankerHref(id, anker, offen as Parameters<typeof MV_SEITE.ankerHref>[2]),
};

/**
 * Alte Adressen mit Anker: Abschnitte, die früher in einem anderen Reiter oder alle auf einer Seite standen, z. B. `#mietkonto-titel` oder
 * `?reiter=dokumente#zaehler`. Den Anker kennt nur der Browser; steht der Abschnitt nicht im offenen Reiter, führt er deshalb hier weiter.
 */
export function AlterAnker({ seite, id, offen }: { seite: keyof typeof ZIEL; id: string; offen: string }) {
  const router = useRouter();
  const waechter = useWaechter();
  useEffect(() => {
    const ziel = ZIEL[seite](id, window.location.hash, offen);
    if (ziel) waechter.frage(() => router.replace(ziel));
    // Nur beim Öffnen der Seite bzw. eines Reiters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, offen]);
  return null;
}
