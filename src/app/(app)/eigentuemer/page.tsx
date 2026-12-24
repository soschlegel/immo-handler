import { Landmark } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { eigentuemerFelder } from "@/components/eigentuemer/felder";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { spalte } from "@/lib/tabellen-spalten";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { listeEigentuemer } from "@/server/dienste/eigentuemer";
import { legeEigentuemerAnAktion } from "./aktionen";

export const metadata: Metadata = { title: "Eigentümer" };

export default async function EigentuemerSeite() {
  const akteur = await akteurFuerSeite();
  const liste = await listeEigentuemer(akteur);

  const anlegen = darfVerwalten(akteur) ? (
    <FormularDialog
      adresse="eigentuemer-neu"
      knopf="Eigentümer anlegen"
      knopfVariante="primaer"
      icon="plus"
      titel="Eigentümer anlegen"
      beschreibung="Person oder Gesellschaft, der Objekte oder Einheiten gehören. Zuordnen am Wohnobjekt bzw. an der Einheit."
      aktion={legeEigentuemerAnAktion}
      felder={eigentuemerFelder(false)}
      absenden="Anlegen"
    />
  ) : null;

  return (
    <>
      <Seitenkopf
        titel="Eigentümer"
        beschreibung="Wem die Objekte und Einheiten gehören – Vermieter in Mietverträgen, Exposé und im Mieterbereich."
        aktionen={liste.length > 0 ? anlegen : null}
      />
      {liste.length === 0 ? (
        <LeererZustand
          icon={Landmark}
          titel="Noch kein Eigentümer"
          text="Ohne Eigentümer gelten die Angaben des Betreibers (Einstellungen) als Vermieter."
          aktion={anlegen}
        />
      ) : (
        <div className="tabellenbreite-weit">
          <Tabelle karten>
            <TabellenKopf>
              <tr>
                <KopfZelle>Name</KopfZelle>
                <KopfZelle className="hidden @6xl:table-cell">Anschrift</KopfZelle>
                <KopfZelle className={spalte("eigentuemer", "kontakt")}>Kontakt</KopfZelle>
                <KopfZelle rechts>Anteile</KopfZelle>
              </tr>
            </TabellenKopf>
            <TabellenRumpf>
              {liste.map((e) => (
                <Zeile key={e.id}>
                  <Zelle className="w-full max-w-0 @6xl:w-auto @6xl:max-w-none">
                    <Link href={`/eigentuemer/${e.id}`} className="font-medium underline-offset-4 hover:text-akzent hover:underline">
                      {e.name}
                    </Link>
                    <span className="block truncate text-xs text-gedaempft @6xl:hidden">{e.anschrift.replace(/\s*\n\s*/g, ", ")}</span>
                  </Zelle>
                  <Zelle className="hidden text-gedaempft @6xl:table-cell">{e.anschrift.replace(/\s*\n\s*/g, ", ") || "–"}</Zelle>
                  <Zelle className={`${spalte("eigentuemer", "kontakt")} text-gedaempft`}>{[e.email, e.telefon].filter(Boolean).join(" · ") || "–"}</Zelle>
                  <Zelle rechts>{e.anteile}</Zelle>
                </Zeile>
              ))}
            </TabellenRumpf>
          </Tabelle>
        </div>
      )}
    </>
  );
}
