import type { Metadata } from "next";
import { AnsichtKarte } from "@/components/konto/ansicht-karte";
import { ZweiterFaktorKarte } from "@/components/konto/konto-karten";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { akteurFuerSeite } from "@/server/access/akteur";
import { EigenesGmailKarte, MeinZugangKarte } from "@/components/konto/mein-zugang";
import { ladeKontoStand } from "@/server/dienste/konto";

export const metadata: Metadata = { title: "Konto" };

export default async function KontoSeite({ searchParams }: PageProps<"/konto">) {
  const akteur = await akteurFuerSeite();
  const stand = await ladeKontoStand(akteur);
  const { gmail: gmailMeldung } = await searchParams;
  return (
    <>
      <Seitenkopf titel="Konto" beschreibung={`${akteur.nutzer.name ?? akteur.nutzer.email} · ${akteur.nutzer.email}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <AnsichtKarte />
        <ZweiterFaktorKarte stand={stand} />
        <MeinZugangKarte akteur={akteur} />
        <EigenesGmailKarte akteur={akteur} meldung={typeof gmailMeldung === "string" ? gmailMeldung : null} />
      </div>
    </>
  );
}
