// Dateiansicht der Mieter (Paket „dateiansicht“), Gegenstück zu /datei: eigene Routen, eigene Rechte, nur für die Rolle MIETER.
// Liegt neben dem Mieter-Rahmen, damit die Datei den Platz bekommt. Andere Rollen werden wie im ganzen Bereich nach / umgeleitet.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Abzeichen } from "@/components/ui/abzeichen";
import { DateiAnsicht } from "@/components/datei/datei-ansicht";
import { dateiAdressen } from "@/lib/datei-ansicht";
import { mieterFuerSeite } from "@/server/access/akteur";
import { ladeMeineDateiAngaben } from "@/server/datei-ansicht-mieter";

const lade = cache(async (art: string, pfad: string) => {
  const ids = pfad.split("/");
  const adressen = dateiAdressen("mieter", art, ids);
  const akteur = await mieterFuerSeite();
  if (!adressen) notFound();
  return { adressen, aktion: akteur.nurAnsicht && <Abzeichen ton="warnung">Ansicht der Verwaltung</Abzeichen>, ...(await ladeMeineDateiAngaben(akteur, art, ids)) };
});

export async function generateMetadata({ params }: PageProps<"/mein/datei/[art]/[...ids]">): Promise<Metadata> {
  const { art, ids } = await params;
  return { title: { absolute: `${(await lade(art, ids.join("/"))).dateiname} · Mein Mietverhältnis` } };
}

export default async function MeineDateiSeite({ params }: PageProps<"/mein/datei/[art]/[...ids]">) {
  const { art, ids } = await params;
  return <DateiAnsicht {...await lade(art, ids.join("/"))} />;
}
