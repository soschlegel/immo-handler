import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AbrechnungFormular } from "@/components/abrechnungen/abrechnung-formular";
import { abrechnungFelder, abrechnungTitel, co2Vorlagen, mvText } from "@/components/abrechnungen/felder";
import { auchKandidaten } from "@/components/ui/kandidaten-umschalter";
import { heute } from "@/lib/datum";
import { einheitAbschnittHref } from "@/lib/einheit-reiter";
import { ruecksprung } from "@/lib/formular/adresse";
import { ortsOptionen } from "@/lib/orts-optionen";
import { parameter, type Suchparameter } from "@/lib/listen";
import { einheitText } from "@/lib/nutzung";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { abrechnungsAuswahl } from "@/server/dienste/abrechnungen";
import { listeOrte } from "@/server/dienste/dokumente";
import { holeWohnung } from "@/server/dienste/wohnungen";
import { legeAbrechnungAnAktion } from "../aktionen";

export const metadata: Metadata = { title: "Abrechnung anlegen" };

/** Formularseite „Abrechnung anlegen“: an einer Einheit (`?wohnung=`) oder mit Auswahl der Einheit. */
export default async function AbrechnungNeuSeite({ searchParams }: PageProps<"/abrechnungen/neu">) {
  const s = (await searchParams) as Suchparameter;
  const akteur = await akteurFuerSeite();
  const jahr = String(heute().getUTCFullYear() - 1);
  const wohnungId = parameter(s, "wohnung");
  if (wohnungId) {
    const w = await oder404(holeWohnung(akteur, wohnungId));
    if (!(await rechteAmOrt(akteur, { wohnungId: w.id })).schreiben) notFound();
    const auswahl = await abrechnungsAuswahl(akteur, w.id);
    const abschnitt = einheitAbschnittHref(w.id, "abrechnungen");
    return (
      <AbrechnungFormular
        titel="Abrechnung anlegen"
        beschreibung={`für ${einheitText(w.art)} ${w.bezeichnung}`}
        pfad={[
          { text: w.wohnobjekt.name, href: `/wohnobjekte/${w.wohnobjekt.id}` },
          { text: w.bezeichnung, href: abschnitt },
        ]}
        zurueck={ruecksprung(s.von, abschnitt)}
        aktion={legeAbrechnungAnAktion}
        felder={abrechnungFelder({
          mietverhaeltnisse: auswahl.mvs.map((m) => ({ wert: m.id, text: mvText(m) })),
          hausgeld: auswahl.hausgeld.map((h) => ({ wert: h.id, text: `Hausgeld ${h.jahr}` })),
          ohneHausgeld: !w.wohnobjekt.weg,
        })}
        werte={{ jahr, ...(w.wohnobjekt.weg ? {} : { art: "NEBENKOSTEN" }) }}
        versteckt={{ wohnungId: w.id }}
        posten={[]}
        co2Vorlagen={co2Vorlagen(auswahl.hausgeld)}
        absenden="Anlegen"
      />
    );
  }
  if (!darfSchreiben(akteur)) notFound();
  const o = await listeOrte(akteur, { auchKandidaten: auchKandidaten(s) });
  if (o.wohnungen.length === 0) notFound();
  return (
    <AbrechnungFormular
      titel="Abrechnung anlegen"
      pfad={[{ text: "Abrechnungen", href: "/abrechnungen" }]}
      zurueck={ruecksprung(s.von, "/abrechnungen")}
      aktion={legeAbrechnungAnAktion}
      felder={abrechnungFelder({
        wohnungen: ortsOptionen({ objekte: [], wohnungen: o.wohnungen }, { einheitWert: (id) => id }),
        mietverhaeltnisse: o.mvs.map((m) => ({ wert: m.id, text: `${m.wohnung.bezeichnung} – ${mvText(m)}` })),
        hausgeld: o.abrechnungen.filter((a) => a.art === "HAUSGELD").map((a) => ({ wert: a.id, text: `${abrechnungTitel(a)} – ${a.wohnung.bezeichnung}` })),
      })}
      werte={{ jahr }}
      posten={[]}
      absenden="Anlegen"
    />
  );
}
