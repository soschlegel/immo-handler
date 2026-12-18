import { Building2, MapPin, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { wohnobjektFelder } from "@/components/stammdaten/felder";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte } from "@/components/ui/karte";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfSchreiben } from "@/server/access/regeln";
import { listeHausverwaltungen } from "@/server/dienste/hausverwaltungen";
import { listeWohnobjekte } from "@/server/dienste/wohnobjekte";
import { legeWohnobjektAnAktion } from "./aktionen";

export const metadata: Metadata = { title: "Wohnobjekte" };

export default async function WohnobjekteSeite() {
  const akteur = await akteurFuerSeite();
  const [liste, hausverwaltungen] = await Promise.all([listeWohnobjekte(akteur), listeHausverwaltungen(akteur)]);

  const anlegen = darfSchreiben(akteur) ? (
    <FormularDialog
      knopf="Wohnobjekt anlegen"
      knopfVariante="primaer"
      icon="plus"
      titel="Wohnobjekt anlegen"
      aktion={legeWohnobjektAnAktion}
      felder={wohnobjektFelder(hausverwaltungen.map((h) => ({ wert: h.id, text: h.name })))}
      absenden="Anlegen"
    />
  ) : null;

  return (
    <>
      <Seitenkopf
        titel="Wohnobjekte"
        beschreibung="Häuser mit Hausverwaltung und Wohnungen."
        aktionen={liste.length > 0 ? anlegen : null}
      />
      {liste.length === 0 ? (
        <LeererZustand
          icon={Building2}
          titel="Noch kein Wohnobjekt"
          text="Legen Sie zuerst das Haus an, danach darin die Wohnungen."
          aktion={anlegen}
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {liste.map((w) => {
            const leer = w.anzahlWohnungen - w.anzahlVermietet;
            return (
              <li key={w.id}>
                <Link href={`/wohnobjekte/${w.id}`} className="group block h-full">
                  <Karte className="flex h-full flex-col gap-4 p-5 transition-colors group-hover:border-rand-stark">
                    <div className="flex items-start gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-akzent-weich text-akzent-weich-text">
                        <Building2 className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <h2 className="font-semibold tracking-tight group-hover:text-akzent">{w.name}</h2>
                        <p className="mt-0.5 flex items-start gap-1.5 text-sm text-gedaempft">
                          <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                          <span>
                            {w.strasse}, {w.plz} {w.ort}
                          </span>
                        </p>
                      </div>
                    </div>
                    <p className="flex items-center gap-1.5 text-sm text-gedaempft">
                      <Users className="size-3.5 shrink-0" aria-hidden />
                      {w.hausverwaltung?.name ?? "Keine Hausverwaltung"}
                    </p>
                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-rand pt-4 text-sm">
                      <span className="font-medium">
                        {w.anzahlWohnungen} {w.anzahlWohnungen === 1 ? "Wohnung" : "Wohnungen"}
                      </span>
                      {w.anzahlWohnungen > 0 && (
                        <>
                          <Abzeichen ton="erfolg">{w.anzahlVermietet} vermietet</Abzeichen>
                          {leer > 0 && <Abzeichen ton="warnung">{leer} leer</Abzeichen>}
                        </>
                      )}
                    </div>
                  </Karte>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
