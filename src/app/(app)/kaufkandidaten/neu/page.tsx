import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FormularSeite } from "@/components/formular/formular-seite";
import { KANDIDAT_FELDER } from "@/components/kaufrechner/kandidat-felder";
import { ruecksprung } from "@/lib/formular/adresse";
import { akteurFuerSeite } from "@/server/access/akteur";
import { objektAnlegen } from "@/server/access/objekt-anlegen";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { legeKandidatAnAktion } from "../aktionen";

export const metadata: Metadata = { title: "Kaufkandidat anlegen" };

export default async function KandidatNeuSeite({ searchParams }: PageProps<"/kaufkandidaten/neu">) {
  const { von } = await searchParams;
  const akteur = await akteurFuerSeite();
  const anlegen = objektAnlegen(akteur, await listeEigentuemer(akteur));
  if (!anlegen.darf) notFound();
  return (
    <FormularSeite
      titel="Kaufkandidat anlegen"
      beschreibung="Objekt, erste Einheit und Angebotsdaten in einem Schritt; daraus entsteht das Szenario „Angebot“ im Kaufrechner."
      pfad={[{ text: "Kaufkandidaten", href: "/kaufkandidaten" }]}
      zurueck={ruecksprung(von, "/kaufkandidaten")}
      aktion={legeKandidatAnAktion}
      felder={[...KANDIDAT_FELDER, ...anlegen.felder]}
      werte={{ art: "WOHNUNG", status: "ZU_PRUEFEN", nutzung: "VERMIETUNG" }}
      absenden="Anlegen"
    />
  );
}
