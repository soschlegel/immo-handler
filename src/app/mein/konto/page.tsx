import type { Metadata } from "next";
import { PasswortKarte, ZweiterFaktorKarte } from "@/components/konto/konto-karten";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { mieterFuerSeite } from "@/server/access/akteur";
import { ladeKontoStand } from "@/server/dienste/konto";

export const metadata: Metadata = { title: "Konto" };

export default async function MeinKontoSeite() {
  const akteur = await mieterFuerSeite();
  const stand = await ladeKontoStand(akteur);
  return (
    <>
      <Seitenkopf titel="Konto" beschreibung={`Anmeldung mit ${akteur.nutzer.email}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <PasswortKarte />
        <ZweiterFaktorKarte stand={stand} />
      </div>
    </>
  );
}
