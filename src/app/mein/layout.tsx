import type { Metadata } from "next";
import { abmelden } from "@/app/(auth)/abmelden";
import { AnsichtHinweis } from "@/components/mieter/ansicht-hinweis";
import { MieterRahmen } from "@/components/mieter/mieter-rahmen";
import { mieterFuerSeite } from "@/server/access/akteur";

export const metadata: Metadata = { title: { default: "Mein Mietverhältnis", template: "%s · Mein Mietverhältnis" } };

/** Mieter-Bereich: nur Rolle MIETER; alle anderen werden nach / umgeleitet. */
export default async function MeinLayout({ children }: LayoutProps<"/mein">) {
  const akteur = await mieterFuerSeite();
  return (
    <>
      {akteur.nurAnsicht && <AnsichtHinweis bis={akteur.nurAnsicht.bis} />}
      <MieterRahmen name={akteur.nutzer.name ?? akteur.nutzer.email} abmelden={abmelden}>
        {children}
      </MieterRahmen>
    </>
  );
}
