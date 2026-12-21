import type { Metadata } from "next";
import { ZweiterFaktorKarte } from "@/components/konto/konto-karten";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { akteurFuerSeite } from "@/server/access/akteur";
import { MeinZugangKarte } from "@/components/konto/mein-zugang";
import { ladeKontoStand } from "@/server/dienste/konto";

export const metadata: Metadata = { title: "Konto" };

export default async function KontoSeite() {
  const akteur = await akteurFuerSeite();
  const stand = await ladeKontoStand(akteur);
  return (
    <>
      <Seitenkopf titel="Konto" beschreibung={`${akteur.nutzer.name ?? akteur.nutzer.email} · ${akteur.nutzer.email}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <ZweiterFaktorKarte stand={stand} />
        <MeinZugangKarte akteur={akteur} />
      </div>
    </>
  );
}
