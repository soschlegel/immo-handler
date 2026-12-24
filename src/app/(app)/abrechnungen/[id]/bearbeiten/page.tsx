import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AbrechnungFormular } from "@/components/abrechnungen/abrechnung-formular";
import { abrechnungFelder, abrechnungTitel, abrechnungWerte, co2Vorlagen, co2Werte, mvText, postenWerte } from "@/components/abrechnungen/felder";
import { vorauszahlungenVorschlag } from "@/lib/abrechnung";
import { istFesteAbrechnung } from "@/lib/abrechnung-sperre";
import { einheitAbschnittHref } from "@/lib/einheit-reiter";
import { ruecksprung } from "@/lib/formular/adresse";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { abrechnungsAuswahl, holeAbrechnung } from "@/server/dienste/abrechnungen";
import { aendereAbrechnungAktion } from "../../aktionen";

export const metadata: Metadata = { title: "Abrechnung bearbeiten" };

export default async function AbrechnungBearbeitenSeite({ params, searchParams }: PageProps<"/abrechnungen/[id]/bearbeiten">) {
  const { id } = await params;
  const { von } = await searchParams;
  const akteur = await akteurFuerSeite();
  const a = await oder404(holeAbrechnung(akteur, id));
  if (!(await rechteAmOrt(akteur, { abrechnungId: a.id })).schreiben) notFound();
  // Paket „sperre2“: versendet bzw. erledigt = fest; Grund und Weg nennt der gesperrte Knopf an der Abrechnung.
  if (istFesteAbrechnung(a)) redirect(`/abrechnungen/${a.id}`);
  const auswahl = await abrechnungsAuswahl(akteur, a.wohnung.id);
  const hausgeld = auswahl.hausgeld.filter((h) => h.id !== a.id);
  const vorauszahlungen = a.mietverhaeltnis ? vorauszahlungenVorschlag(a.mietverhaeltnis, { von: a.zeitraumVon, bis: a.zeitraumBis }) : null;
  return (
    <AbrechnungFormular
      titel="Abrechnung bearbeiten"
      pfad={[
        { text: "Abrechnungen", href: "/abrechnungen" },
        { text: `${a.wohnung.wohnobjekt.name} · ${a.wohnung.bezeichnung}`, href: einheitAbschnittHref(a.wohnung.id, "abrechnungen") },
        { text: abrechnungTitel(a), href: `/abrechnungen/${a.id}` },
      ]}
      zurueck={ruecksprung(von, `/abrechnungen/${a.id}`)}
      aktion={aendereAbrechnungAktion}
      felder={abrechnungFelder({
        mietverhaeltnisse: auswahl.mvs.map((m) => ({ wert: m.id, text: mvText(m) })),
        hausgeld: hausgeld.map((h) => ({ wert: h.id, text: `Hausgeld ${h.jahr}` })),
        mitRuecklage: a.art === "HAUSGELD",
      })}
      werte={abrechnungWerte(a, vorauszahlungen)}
      versteckt={{ id: a.id, baseVersion: String(a.version) }}
      posten={postenWerte(a.posten)}
      co2={co2Werte(a)}
      co2Vorlagen={co2Vorlagen(hausgeld)}
    />
  );
}
