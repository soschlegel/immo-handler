import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { abrechnungTitel } from "@/components/abrechnungen/felder";
import { KiUebernehmenFormular } from "@/components/abrechnungen/ki-uebernehmen-formular";
import { UebernahmeVorschau } from "@/components/abrechnungen/uebernahme-vorschau";
import { istFesteAbrechnung } from "@/lib/abrechnung-sperre";
import { ROLLE_BEZEICHNUNG } from "@/lib/abrechnungs-rolle";
import { einheitAbschnittHref } from "@/lib/einheit-reiter";
import { ruecksprung } from "@/lib/formular/adresse";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { kiVorschlaegeFuerAbrechnung } from "@/server/dienste/abrechnung-ki";
import { holeAbrechnung } from "@/server/dienste/abrechnungen";
import { uebernimmKiVorschlagAktion } from "../../../aktionen";

export const metadata: Metadata = { title: "KI-Vorschlag übernehmen" };

/** Prüfseite „Vorschlag übernehmen“: Vorschau der Änderungen, Übernahme erst nach Bestätigung. */
export default async function KiVorschlagSeite({ params, searchParams }: PageProps<"/abrechnungen/[id]/vorschlag/[dokumentId]">) {
  const { id, dokumentId } = await params;
  const { von } = await searchParams;
  const akteur = await akteurFuerSeite();
  const a = await oder404(holeAbrechnung(akteur, id));
  if (!(await rechteAmOrt(akteur, { abrechnungId: a.id })).schreiben) notFound();
  const zurueck = ruecksprung(von, `/abrechnungen/${a.id}`);
  const e = (await kiVorschlaegeFuerAbrechnung(akteur, a.id)).find((x) => x.dokumentId === dokumentId);
  if (!e) notFound();
  // Schon übernommen (auch gleich nach dem Speichern), nichts zu ändern oder gesperrt: zurück zur Abrechnung, dort steht der Grund.
  const aenderbar = !e.plan.bereitsUebernommen && (e.plan.aenderungen.length > 0 || e.plan.neu.length > 0);
  if (!aenderbar || e.plan.co2Fehler || istFesteAbrechnung(a)) redirect(zurueck);
  return (
    <KiUebernehmenFormular
      titel={`Vorschlag aus „${e.titel}“ übernehmen?`}
      pfad={[
        { text: "Abrechnungen", href: "/abrechnungen" },
        { text: `${a.wohnung.wohnobjekt.name} · ${a.wohnung.bezeichnung}`, href: einheitAbschnittHref(a.wohnung.id, "abrechnungen") },
        { text: abrechnungTitel(a), href: `/abrechnungen/${a.id}` },
      ]}
      zurueck={zurueck}
      aktion={uebernimmKiVorschlagAktion}
      versteckt={{ id: a.id, baseVersion: String(a.version), dokumentId: e.dokumentId }}
      vorschau={<UebernahmeVorschau plan={e.plan} />}
      ersetztePosten={e.plan.entfernt.length}
      neuePosten={e.plan.neu.length}
      erkannteRolle={!e.rolle && e.erkannteRolle ? ROLLE_BEZEICHNUNG[e.erkannteRolle] : undefined}
    />
  );
}
