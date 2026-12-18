import { Building2, Inbox, Receipt, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { akteurFuerSeite } from "@/server/access/akteur";

export const metadata: Metadata = { title: "Übersicht" };

function begruessung(stunde: number): string {
  if (stunde < 11) return "Guten Morgen";
  if (stunde < 18) return "Guten Tag";
  return "Guten Abend";
}

const KENNZAHLEN = [
  { titel: "Wohnobjekte", icon: Building2 },
  { titel: "Wohnungen", icon: Building2 },
  { titel: "Vermietet / leer", icon: Wallet },
  { titel: "Monatsmiete", icon: Wallet },
];

export default async function UebersichtSeite() {
  const akteur = await akteurFuerSeite();
  const stunde = Number(
    new Intl.DateTimeFormat("de-DE", { hour: "numeric", hour12: false, timeZone: "Europe/Berlin" }).format(
      new Date(),
    ),
  );
  const vorname = akteur.nutzer.name?.split(" ")[0];

  return (
    <>
      <Seitenkopf
        titel={`${begruessung(stunde)}${vorname ? `, ${vorname}` : ""}`}
        beschreibung="Hier erscheinen bald Kennzahlen, offene Abrechnungen, neue E-Mails und auslaufende Mietverhältnisse."
      />

      <section aria-label="Kennzahlen" className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {KENNZAHLEN.map(({ titel, icon: Icon }) => (
          <Karte key={titel} className="p-5">
            <div className="flex items-center justify-between text-gedaempft">
              <span className="text-sm font-medium">{titel}</span>
              <Icon className="size-4" aria-hidden />
            </div>
            <p className="mt-3 text-2xl font-semibold tracking-tight text-gedaempft/60">–</p>
          </Karte>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Karte>
          <KarteKopf
            titel="Offene Abrechnungen"
            aktionen={<Abzeichen>Paket 2</Abzeichen>}
          />
          <KarteInhalt className="flex items-center gap-3 text-sm text-gedaempft">
            <Receipt className="size-4 shrink-0" aria-hidden />
            Noch keine Abrechnungen erfasst.
          </KarteInhalt>
        </Karte>
        <Karte>
          <KarteKopf titel="Neueste E-Mails" aktionen={<Abzeichen>Paket 4</Abzeichen>} />
          <KarteInhalt className="flex items-center gap-3 text-sm text-gedaempft">
            <Inbox className="size-4 shrink-0" aria-hidden />
            Gmail ist noch nicht verbunden.
          </KarteInhalt>
        </Karte>
      </div>

      <p className="mt-8 text-sm text-gedaempft">
        Fragen zur Bedienung und das Änderungsprotokoll stehen unter{" "}
        <Link href="/hilfe" className="font-medium text-akzent underline-offset-4 hover:underline">
          Hilfe
        </Link>
        .
      </p>
    </>
  );
}
