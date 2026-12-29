import { FormularLink } from "@/components/formular/formular-link";
import { formularSeite } from "@/lib/formular/adresse";
import type { EigeneSeite } from "@/lib/reiter";

/** „Bearbeiten“ im Seitenkopf der Reiter mit eigener Seite (Zustand, Kaufrechner …), wie auf den übrigen Reitern des Wohnobjekts. */
export function ObjektBearbeiten({ wohnobjektId, seite }: { wohnobjektId: string; seite: EigeneSeite }) {
  const objekt = `/wohnobjekte/${wohnobjektId}`;
  return (
    <FormularLink href={formularSeite(`${objekt}/bearbeiten`, {}, `${objekt}/${seite}`)} icon="stift">
      Bearbeiten
    </FormularLink>
  );
}
