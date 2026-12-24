import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EinladenFormular } from "@/components/einstellungen/einladen-formular";
import { EINLADEN_FELDER } from "@/components/einstellungen/personen";
import { ruecksprung } from "@/lib/formular/adresse";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { listeWohnobjekte } from "@/server/dienste/wohnobjekte";

export const metadata: Metadata = { title: "Person einladen · Einstellungen" };

/** Formularseite „Person einladen“ (nur ADMIN); Paket „einstieg2“: Eigentümer und Wohnobjekte gleich beim Einladen. */
export default async function EinladenSeite({ searchParams }: PageProps<"/einstellungen/zugang/einladen">) {
  const { von } = await searchParams;
  const akteur = await akteurFuerSeite();
  if (!darfVerwalten(akteur)) notFound();
  const [eigentuemer, objekte] = await Promise.all([listeEigentuemer(akteur), listeWohnobjekte(akteur, "alle")]);
  return (
    <EinladenFormular
      titel="Person einladen"
      beschreibung="Schaltet eine E-Mail-Adresse frei. Die Person meldet sich danach selbst mit GitHub oder Google an; es wird keine E-Mail verschickt."
      pfad={[{ text: "Zugang", href: "/einstellungen/zugang" }]}
      zurueck={ruecksprung(von, "/einstellungen/zugang")}
      felder={EINLADEN_FELDER}
      eigentuemer={eigentuemer.map((e) => ({ id: e.id, name: e.name }))}
      objekte={objekte.map((o) => ({ id: o.id, name: o.name }))}
    />
  );
}
