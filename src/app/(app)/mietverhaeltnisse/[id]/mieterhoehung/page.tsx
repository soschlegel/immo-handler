import type { Metadata } from "next";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { notFound, redirect } from "next/navigation";
import { IndexFormular } from "@/components/mieterhoehung/index-formular";
import { StaffelFormular } from "@/components/mieterhoehung/staffel-formular";
import { VerlangenFormular } from "@/components/mieterhoehung/verlangen-formular";
import { alsWerte } from "@/components/mieterhoehung/werte";
import { datumZuEingabe, heute as heuteBerechnen } from "@/lib/datum";
import { formularName, ruecksprung } from "@/lib/formular/adresse";
import { offen } from "@/lib/mieterhoehung/arten";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeMietanpassung } from "@/server/dienste/mietanpassung";
import { listeMieterhoehungen } from "@/server/dienste/mieterhoehungen";
import { holeMietverhaeltnis } from "@/server/dienste/mietverhaeltnisse";
import { holeUnterschriftWahl } from "@/server/dienste/unterschrift-einsetzen";

export const metadata: Metadata = { title: "Mieterhöhung" };

/** Formularseite je nach Art der Mietanpassung: Verlangen (§ 558), Indexerklärung (§ 557b) oder Staffeln (§ 557a BGB). */
export default async function MieterhoehungSeite({ params, searchParams }: PageProps<"/mietverhaeltnisse/[id]/mieterhoehung">) {
  const { id } = await params;
  const { von } = await searchParams;
  const akteur = await akteurFuerSeite();
  const mv = await oder404(holeMietverhaeltnis(akteur, id));
  if (akteur.art !== "sitzung" || !(await rechteAmOrt(akteur, { mietverhaeltnisId: mv.id })).schreiben) notFound();
  const zurueck = ruecksprung(von, mvAbschnittHref(mv.id, "mietanpassung"));
  const stand = await holeMietanpassung(akteur, mv.id);
  // Kein Weg: Stellplatz, Mietverhältnis ohne Stufe oder Indexmiete ohne Indexstand – der Bereich dort nennt den Grund.
  if (stand.stufen.length === 0 || (stand.art === "VERGLEICHSMIETE" && stand.ausschluss558) || (stand.art === "INDEXMIETE" && !stand.index)) redirect(zurueck);

  const o = mv.wohnung.wohnobjekt;
  const kopf = (titel: string) => ({
    titel,
    pfad: [
      { text: o.name, href: `/wohnobjekte/${o.id}` },
      { text: mv.wohnung.bezeichnung, href: `/wohnungen/${mv.wohnung.id}?reiter=mietverhaeltnisse` },
      { text: mv.mieter.map((m) => m.name).join(", ") || "Mietverhältnis", href: `/mietverhaeltnisse/${mv.id}` },
    ],
    zurueck,
  });
  const werte = alsWerte(stand);
  const heute = datumZuEingabe(heuteBerechnen());
  if (stand.art === "STAFFELMIETE") return <StaffelFormular kopf={kopf("Staffeln erfassen")} werte={werte} />;

  const hinweise = (await listeMieterhoehungen(akteur, mv.id)).some(offen)
    ? ["Zu diesem Mietverhältnis gibt es schon ein Schreiben ohne Ergebnis. Bitte prüfen, ob es erledigt oder zurückgezogen ist."]
    : [];
  const unterschrift = await holeUnterschriftWahl(akteur, { wohnungId: mv.wohnung.id });
  if (stand.art === "INDEXMIETE" && werte.index) return <IndexFormular kopf={kopf("Indexanpassung prüfen")} werte={{ ...werte, index: werte.index }} heute={heute} hinweise={hinweise} unterschrift={unterschrift} />;
  const vergleichHref =
    stand.spanneHerkunft === "einheit" ? `/wohnungen/${mv.wohnung.id}?formular=${formularName("vergleichsmiete", mv.wohnung.id)}` : `/wohnobjekte/${o.id}?formular=vergleichsmiete`;
  return <VerlangenFormular kopf={kopf("Mieterhöhung prüfen")} werte={werte} heute={heute} vergleichHref={vergleichHref} einheitHref={`/wohnungen/${mv.wohnung.id}/bearbeiten`} hinweise={hinweise} unterschrift={unterschrift} />;
}
