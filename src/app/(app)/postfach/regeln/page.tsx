import { notFound } from "next/navigation";
import { Filter } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { regelFelder, zielOptionen } from "@/components/emails/optionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { akteurFuerSeite } from "@/server/access/akteur";
import { istEingeschraenkt } from "@/server/access/sicht";
import { darfSchreiben, darfUnterangabeLoeschen } from "@/server/access/regeln";
import { listeOrte } from "@/server/dienste/dokumente";
import { listeRegeln } from "@/server/dienste/email-regeln";
import { listeHausverwaltungen } from "@/server/dienste/hausverwaltungen";
import { aendereRegelAktion, legeRegelAnAktion, loescheRegelAktion } from "../aktionen";

export const metadata: Metadata = { title: "E-Mail-Regeln" };

type Regel = Awaited<ReturnType<typeof listeRegeln>>[number];

function ziel(r: Regel): { text: string; href: string } {
  if (r.hausverwaltung) return { text: `Hausverwaltung · ${r.hausverwaltung.name}`, href: `/hausverwaltungen/${r.hausverwaltung.id}` };
  if (r.wohnobjekt) return { text: `Wohnobjekt · ${r.wohnobjekt.name}`, href: `/wohnobjekte/${r.wohnobjekt.id}` };
  if (r.wohnung) return { text: `Wohnung · ${r.wohnung.wohnobjekt.name} / ${r.wohnung.bezeichnung}`, href: `/wohnungen/${r.wohnung.id}?reiter=emails` };
  if (r.mietverhaeltnis) {
    return {
      text: `Mietverhältnis · ${r.mietverhaeltnis.wohnung.bezeichnung} – ${r.mietverhaeltnis.mieter.map((m) => m.name).join(", ")}`,
      href: `/mietverhaeltnisse/${r.mietverhaeltnis.id}`,
    };
  }
  return { text: "–", href: "/postfach" };
}

/** Ziel als Auswahlwert „art:id“ (Vorbelegung beim Bearbeiten). */
function zielWert(r: Regel): string {
  if (r.hausverwaltungId) return `hausverwaltung:${r.hausverwaltungId}`;
  if (r.wohnobjektId) return `wohnobjekt:${r.wohnobjektId}`;
  if (r.wohnungId) return `wohnung:${r.wohnungId}`;
  if (r.mietverhaeltnisId) return `mietverhaeltnis:${r.mietverhaeltnisId}`;
  return "";
}

export default async function RegelnSeite() {
  const akteur = await akteurFuerSeite();
  // Regeln wirken auf alle Postfächer: für eingeschränkte Sicht gibt es die Seite nicht (Paket „zugang“).
  if (istEingeschraenkt(akteur)) notFound();
  const schreiben = darfSchreiben(akteur);
  const loeschen = darfUnterangabeLoeschen(akteur);
  const [regeln, orte, hvs] = await Promise.all([
    listeRegeln(akteur),
    schreiben ? listeOrte(akteur) : null,
    schreiben ? listeHausverwaltungen(akteur) : [],
  ]);

  const anlegen = orte ? (
    <FormularDialog
      knopf="Regel anlegen"
      knopfVariante={regeln.length === 0 ? "primaer" : "sekundaer"}
      icon="plus"
      titel="Regel anlegen"
      beschreibung="Mails dieser Adresse bzw. Domain werden abgerufen und automatisch zugeordnet."
      aktion={legeRegelAnAktion}
      felder={regelFelder(zielOptionen(orte, hvs))}
      werte={{ mitZuordnen: "ja" }}
      absenden="Anlegen"
    />
  ) : null;

  return (
    <>
      <Seitenkopf
        vorzeile={<Brotkrumen pfad={[{ text: "Postfach", href: "/postfach" }, { text: "Regeln" }]} />}
        titel="E-Mail-Regeln"
        beschreibung="Eine Regel ordnet Mails einer Adresse oder Domain einem Ort zu. Regeln gehen vor Mietern, Kontakten und Hausverwaltungen; eine ganze Adresse vor einer Domain."
        aktionen={regeln.length > 0 && anlegen}
      />
      {regeln.length === 0 ? (
        <LeererZustand
          icon={Filter}
          titel="Noch keine Regel"
          text="Ohne Regel ordnet der Abruf nach den Adressen der Mieter, Kontakte und Hausverwaltungen zu."
          aktion={anlegen}
        />
      ) : (
        <Tabelle>
          <TabellenKopf>
            <tr>
              <KopfZelle>Gilt für</KopfZelle>
              <KopfZelle>Zuordnen zu</KopfZelle>
              <KopfZelle>
                <span className="sr-only">Aktionen</span>
              </KopfZelle>
            </tr>
          </TabellenKopf>
          <TabellenRumpf>
            {regeln.map((r) => {
              const z = ziel(r);
              return (
                <Zeile key={r.id}>
                  <Zelle className="font-mono text-xs break-all">{r.muster}</Zelle>
                  <Zelle className="min-w-0">
                    <Link href={z.href} className="underline-offset-4 hover:text-akzent hover:underline">
                      {z.text}
                    </Link>
                  </Zelle>
                  <Zelle className="pr-1 pl-0 align-top sm:px-2">
                    <div className="-my-1 flex flex-col items-end sm:flex-row sm:justify-end">
                      {orte && (
                        <FormularDialog
                          knopf={`Regel „${r.muster}“ bearbeiten`}
                          knopfVariante="geist"
                          icon="stift"
                          nurIcon
                          titel="Regel bearbeiten"
                          beschreibung="Ändert sich die Adresse, holt der nächste Abruf ihre Mails für den Importzeitraum nach. Schon zugeordnete Mails der bisherigen Adresse bleiben, wo sie sind."
                          aktion={aendereRegelAktion}
                          felder={regelFelder(zielOptionen(orte, hvs))}
                          werte={{ muster: r.muster, ziel: zielWert(r), mitZuordnen: "ja" }}
                          versteckt={{ id: r.id, baseVersion: String(r.version) }}
                        />
                      )}
                      {loeschen && (
                        <FormularDialog
                          knopf={`Regel „${r.muster}“ löschen`}
                          nurIcon
                          knopfVariante="geist"
                          icon="loeschen"
                          titel={`Regel „${r.muster}“ löschen?`}
                          aktion={loescheRegelAktion}
                          felder={[]}
                          versteckt={{ id: r.id }}
                          absenden="Löschen"
                          absendenVariante="gefahr"
                          vorspann={
                            <p className="text-gedaempft">
                              Bereits zugeordnete E-Mails bleiben, wo sie sind. Ist die Adresse sonst nirgends hinterlegt, ruft der
                              Abruf ihre Mails künftig nicht mehr ab.
                            </p>
                          }
                        />
                      )}
                    </div>
                  </Zelle>
                </Zeile>
              );
            })}
          </TabellenRumpf>
        </Tabelle>
      )}
    </>
  );
}
