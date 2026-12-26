import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AngabenFormular } from "@/components/expose/angaben-formular";
import { AngebotAnzeige } from "@/components/expose/angebot-anzeige";
import { EXPOSE_ANGEBOT_FELDER, EXPOSE_TEXT_FELDER, exposeWerte } from "@/components/expose/felder";
import { ruecksprung } from "@/lib/formular/adresse";
import { parameter, type Suchparameter } from "@/lib/listen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeExpose } from "@/server/dienste/expose";

export const metadata: Metadata = { title: "Exposé bearbeiten" };

/** Formularseite der Exposé-Angaben: „Beschreibung und Ausstattung“, mit `?teil=angebot` „Angebot und Kontakt“. */
export default async function ExposeBearbeitenSeite({ params, searchParams }: PageProps<"/wohnungen/[id]/expose">) {
  const { id } = await params;
  const s = (await searchParams) as Suchparameter;
  const akteur = await akteurFuerSeite();
  const x = await oder404(holeExpose(akteur, id));
  if (!(await rechteAmOrt(akteur, { wohnungId: id })).schreiben) notFound();
  const angebot = parameter(s, "teil") === "angebot";
  const objekt = x.wohnung.wohnobjekt;
  return (
    <AngabenFormular
      key={angebot ? "angebot" : "texte"}
      titel={angebot ? "Angebot und Kontakt" : "Beschreibung und Ausstattung"}
      pfad={[
        { text: objekt.name, href: `/wohnobjekte/${objekt.id}` },
        { text: x.wohnung.bezeichnung, href: `/wohnungen/${id}` },
        { text: "Exposé", href: `/wohnungen/${id}?reiter=expose` },
      ]}
      zurueck={ruecksprung(s.von, `/wohnungen/${id}?reiter=expose`)}
      wohnungId={id}
      version={x.angaben.version}
      felder={angebot ? EXPOSE_ANGEBOT_FELDER : EXPOSE_TEXT_FELDER}
      werte={exposeWerte(x.angaben)}
      vorspann={angebot ? <AngebotAnzeige angebot={x.angebot} wohnungId={id} /> : undefined}
      merkmale={angebot ? undefined : x.angaben.merkmale}
    />
  );
}
