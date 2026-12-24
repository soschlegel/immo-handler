import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FormularSeite } from "@/components/formular/formular-seite";
import { HAUS_FELDER, wohnobjektFelder } from "@/components/stammdaten/felder";
import { ruecksprung } from "@/lib/formular/adresse";
import { parameter, type Suchparameter } from "@/lib/listen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { objektAnlegen } from "@/server/access/objekt-anlegen";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { listeHausverwaltungen } from "@/server/dienste/hausverwaltungen";
import { legeHausAnAktion, legeWohnobjektAnAktion } from "../aktionen";

export const metadata: Metadata = { title: "Wohnobjekt anlegen" };

/** Formularseite „Wohnobjekt anlegen“; mit `?art=haus` „Selbstständiges Haus anlegen“ (Objekt und Einheit in einem Schritt). */
export default async function WohnobjektNeuSeite({ searchParams }: PageProps<"/wohnobjekte/neu">) {
  const s = (await searchParams) as Suchparameter;
  const akteur = await akteurFuerSeite();
  const anlegen = objektAnlegen(akteur, await listeEigentuemer(akteur));
  if (!anlegen.darf) notFound();
  const kopf = { pfad: [{ text: "Wohnobjekte", href: "/wohnobjekte" }], zurueck: ruecksprung(s.von, "/wohnobjekte") };
  if (parameter(s, "art") === "haus") {
    return (
      <FormularSeite
        key="haus"
        {...kopf}
        titel="Selbstständiges Haus anlegen"
        beschreibung="Ein Haus ohne Wohnungseigentümergemeinschaft in einem Schritt. Häuser in einer WEG legen Sie als Einheit der Art „Haus“ im Wohnobjekt an."
        aktion={legeHausAnAktion}
        felder={[...HAUS_FELDER, ...anlegen.felder]}
        absenden="Anlegen"
      />
    );
  }
  const hausverwaltungen = await listeHausverwaltungen(akteur);
  return (
    <FormularSeite
      key="wohnobjekt"
      {...kopf}
      titel="Wohnobjekt anlegen"
      aktion={legeWohnobjektAnAktion}
      felder={[...wohnobjektFelder(hausverwaltungen.map((h) => ({ wert: h.id, text: h.name }))), ...anlegen.felder]}
      absenden="Anlegen"
    />
  );
}
