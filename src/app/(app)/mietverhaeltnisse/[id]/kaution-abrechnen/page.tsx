import type { Metadata } from "next";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import { notFound, redirect } from "next/navigation";
import { KautionsabrechnungFormular } from "@/components/kaution/abrechnung-formular";
import { datumZuEingabe, formatiereDatum, heute as heuteBerechnen } from "@/lib/datum";
import { ruecksprung } from "@/lib/formular/adresse";
import { empfaengerAnschrift, mietsacheAnschrift } from "@/lib/schreiben/empfaenger";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeKaution } from "@/server/dienste/kaution";
import { vorschlaegeKautionsabrechnung } from "@/server/dienste/kaution-abrechnung";
import { holeMietverhaeltnis } from "@/server/dienste/mietverhaeltnisse";
import { holeUnterschriftWahl } from "@/server/dienste/unterschrift-einsetzen";

export const metadata: Metadata = { title: "Kaution abrechnen" };

/** Formularseite „Kaution abrechnen“: nur mit eingetragenem Ende, Schreibrecht und in der Web-Sitzung (wie der Knopf). */
export default async function KautionAbrechnenSeite({ params, searchParams }: PageProps<"/mietverhaeltnisse/[id]/kaution-abrechnen">) {
  const { id } = await params;
  const { von } = await searchParams;
  const akteur = await akteurFuerSeite();
  const mv = await oder404(holeMietverhaeltnis(akteur, id));
  if (akteur.art !== "sitzung" || !mv.ende || !(await rechteAmOrt(akteur, { mietverhaeltnisId: mv.id })).schreiben) notFound();
  const zurueck = ruecksprung(von, mvAbschnittHref(mv.id, "kaution"));
  const heute = heuteBerechnen();
  const k = await holeKaution(akteur, mv.id);
  // Schon zurückgezahlt (auch gleich nach dem Speichern): nichts mehr abzurechnen.
  if (k.kandidat || k.status === "zurueckgezahlt") redirect(zurueck);
  const v = await vorschlaegeKautionsabrechnung(akteur, mv.id);
  const unterschrift = await holeUnterschriftWahl(akteur, { wohnungId: mv.wohnung.id });
  const mieter = mv.mieter.map((m) => m.name).join(", ");
  const o = mv.wohnung.wohnobjekt;
  return (
    <KautionsabrechnungFormular
      kopf={{
        titel: "Kaution abrechnen",
        pfad: [
          { text: o.name, href: `/wohnobjekte/${o.id}` },
          { text: mv.wohnung.bezeichnung, href: `/wohnungen/${mv.wohnung.id}?reiter=mietverhaeltnisse` },
          { text: mieter || "Mietverhältnis", href: `/mietverhaeltnisse/${mv.id}` },
        ],
        zurueck,
      }}
      mietverhaeltnisId={mv.id}
      mieter={mieter}
      unterschrift={unterschrift}
      heute={datumZuEingabe(heute)}
      guthabenCent={k.stand.guthabenCent}
      abgerechnet={k.angaben?.abgerechnetAm ? formatiereDatum(k.angaben.abgerechnetAm) : null}
      vorschlaege={{
        mieteCent: v.mieteCent,
        mieteMonate: v.mieteMonate,
        nachzahlungen: v.nachzahlungen,
        maengel: v.maengel,
        auszugAbgeschlossen: v.auszugAbgeschlossen,
        ende: v.ende ? datumZuEingabe(v.ende) : null,
        rueckgabe: v.rueckgabe ? datumZuEingabe(v.rueckgabe) : null,
        zinsenFehlen: k.angaben?.anlage === "KAUTIONSKONTO" && !k.bewegungen.some((b) => b.art === "ZINSEN"),
        // Paket „schreiben“: Schreiben nach Mietende gehen an die Anschrift nach Auszug (Hinweis, wenn sie fehlt).
        anschriftHinweis: empfaengerAnschrift(
          {
            mietsache: mietsacheAnschrift(mv.wohnung, o),
            ende: mv.ende,
            neu: { strasse: mv.anschriftNachAuszugStrasse, plz: mv.anschriftNachAuszugPlz, ort: mv.anschriftNachAuszugOrt },
          },
          heute,
        ).hinweis,
      }}
    />
  );
}
