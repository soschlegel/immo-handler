import { Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { HAUSVERWALTUNG_FELDER } from "@/components/stammdaten/felder";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { listeHausverwaltungen } from "@/server/dienste/hausverwaltungen";
import { legeHausverwaltungAnAktion } from "./aktionen";

export const metadata: Metadata = { title: "Hausverwaltungen" };

export default async function HausverwaltungenSeite() {
  const akteur = await akteurFuerSeite();
  const liste = await listeHausverwaltungen(akteur);

  const anlegen = darfSchreiben(akteur) ? (
    <FormularDialog
      adresse="hausverwaltung-neu"
      knopf="Hausverwaltung anlegen"
      knopfVariante="primaer"
      icon="plus"
      titel="Hausverwaltung anlegen"
      aktion={legeHausverwaltungAnAktion}
      felder={HAUSVERWALTUNG_FELDER}
      absenden="Anlegen"
    />
  ) : null;

  return (
    <>
      <Seitenkopf
        titel="Hausverwaltungen"
        beschreibung="Hausverwaltungen mit Ansprechpartnern und den Wohnobjekten, die sie betreuen."
        aktionen={liste.length > 0 ? anlegen : null}
      />
      {liste.length === 0 ? (
        <LeererZustand
          icon={Users}
          titel="Noch keine Hausverwaltung"
          text="Legen Sie die Hausverwaltung an, bevor Sie ihr Wohnobjekte zuordnen."
          aktion={anlegen}
        />
      ) : (
        <div className="tabellenbreite-weit">
          <Tabelle karten>
            <TabellenKopf>
              <tr>
                <KopfZelle>Name</KopfZelle>
                <KopfZelle className={spalte("hausverwaltungen", "ansprechpartner")}>Ansprechpartner</KopfZelle>
                <KopfZelle className={spalte("hausverwaltungen", "kontakt")}>Kontakt</KopfZelle>
                <KopfZelle className="hidden @6xl:table-cell">Anschrift</KopfZelle>
                <KopfZelle rechts>Wohnobjekte</KopfZelle>
              </tr>
            </TabellenKopf>
            <TabellenRumpf>
              {liste.map((hv) => (
                <Zeile key={hv.id}>
                  <Zelle>
                    <Link
                      href={`/hausverwaltungen/${hv.id}`}
                      className="font-medium underline-offset-4 hover:text-akzent hover:underline"
                    >
                      {hv.name}
                    </Link>
                    {hv.ansprechpartner && <span className={`${stattSpalte("hausverwaltungen", "ansprechpartner")} block text-xs text-gedaempft`}>{hv.ansprechpartner}</span>}
                  </Zelle>
                  <Zelle className={`${spalte("hausverwaltungen", "ansprechpartner")} text-gedaempft`}>{hv.ansprechpartner ?? "–"}</Zelle>
                  <Zelle className={`${spalte("hausverwaltungen", "kontakt")} text-gedaempft`}>
                    {[hv.email, hv.telefon].filter(Boolean).join(" · ") || "–"}
                  </Zelle>
                  <Zelle className="hidden text-gedaempft @6xl:table-cell">{hv.anschrift?.replace(/\s*\n\s*/g, ", ") || "–"}</Zelle>
                  <Zelle rechts>{hv._count.wohnobjekte}</Zelle>
                </Zeile>
              ))}
            </TabellenRumpf>
          </Tabelle>
        </div>
      )}
    </>
  );
}
