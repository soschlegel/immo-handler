import { Building2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { HAUSVERWALTUNG_FELDER } from "@/components/stammdaten/felder";
import { hausverwaltungWerte } from "@/components/stammdaten/werte";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { Datenliste } from "@/components/ui/datenliste";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { oder404 } from "@/server/aktion";
import { darfHausverwaltungAendern, holeHausverwaltung } from "@/server/dienste/hausverwaltungen";
import { aendereHausverwaltungAktion, loescheHausverwaltungAktion } from "../aktionen";

export const metadata: Metadata = { title: "Hausverwaltung" };

export default async function HausverwaltungSeite({ params }: PageProps<"/hausverwaltungen/[id]">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const [hv, aenderbar] = await oder404(Promise.all([holeHausverwaltung(akteur, id), darfHausverwaltungAendern(akteur, id)]));

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Hausverwaltungen", href: "/hausverwaltungen" }, { text: hv.name }]} />}
        titel={hv.name}
        aktionen={
          <>
            {aenderbar && (
              <FormularDialog
                adresse={formularName("hausverwaltung", hv.id)}
                knopf="Bearbeiten"
                icon="stift"
                titel="Hausverwaltung bearbeiten"
                aktion={aendereHausverwaltungAktion}
                felder={HAUSVERWALTUNG_FELDER}
                werte={hausverwaltungWerte(hv)}
                versteckt={{ id: hv.id, baseVersion: String(hv.version) }}
              />
            )}
            {darfVerwalten(akteur) && <LoeschenDialog aktion={loescheHausverwaltungAktion} id={hv.id} was="Hausverwaltung" sperre />}
          </>
        }
      />
      <div className="detail">
        <Karte className="self-start">
          <KarteKopf titel="Stammdaten" />
          <KarteInhalt>
            <Datenliste
              eintraege={[
                { titel: "Ansprechpartner", wert: hv.ansprechpartner },
                { titel: "Telefon", wert: hv.telefon },
                {
                  titel: "E-Mail",
                  wert: hv.email && (
                    <a href={`mailto:${hv.email}`} className="text-akzent hover:underline underline-offset-4">
                      {hv.email}
                    </a>
                  ),
                  breit: true,
                },
                { titel: "Anschrift", wert: hv.anschrift, breit: true },
                { titel: "Notiz", wert: hv.notiz, aufklappbar: true },
              ]}
            />
          </KarteInhalt>
        </Karte>
        <Karte className="self-start">
          <KarteKopf titel="Wohnobjekte" beschreibung="Zuordnung auf der Seite des Wohnobjekts ändern." />
          {hv.wohnobjekte.length === 0 ? (
            <KarteInhalt>
              <LeererZustand icon={Building2} titel="Keine Wohnobjekte" className="py-8" />
            </KarteInhalt>
          ) : (
            <ul className="divide-y divide-rand">
              {hv.wohnobjekte.map((w) => (
                <li key={w.id}>
                  <Link
                    href={`/wohnobjekte/${w.id}`}
                    className="flex items-center justify-between gap-4 px-5 py-3 text-sm hover:bg-flaeche-2/50"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium">{w.name}</span>
                      <span className="block truncate text-gedaempft">
                        {w.strasse}, {w.plz} {w.ort}
                      </span>
                    </span>
                    <span className="shrink-0 text-gedaempft">
                      {w._count.wohnungen} {w._count.wohnungen === 1 ? "Einheit" : "Einheiten"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Karte>
      </div>
    </>
  );
}
