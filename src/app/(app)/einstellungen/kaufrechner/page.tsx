import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setzeRichtwertAktion } from "@/app/(app)/kaufkandidaten/sanierung-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Tabelle, TabellenKopf, TabellenRumpf, Zeile, KopfZelle, Zelle } from "@/components/ui/tabelle";
import { centZuEingabe } from "@/lib/geld";
import { formatiereCent } from "@/lib/kaufrechner/format";
import { akteurFuerSeite } from "@/server/access/akteur";
import { darfVerwalten } from "@/server/access/regeln";
import { istEingeschraenkt } from "@/server/access/sicht";
import { listeRichtwerte } from "@/server/dienste/richtwerte";

export const metadata: Metadata = { title: "Kaufrechner · Einstellungen" };

const spanne = (s: { vonCent: number; bisCent: number }) => `${formatiereCent(s.vonCent)} – ${formatiereCent(s.bisCent)}`;

/** Bereich „Kaufrechner“ (Paket „kauf3“, nur ADMIN): Richtwerte der Sanierungsschätzung je Bauteil anpassen. */
export default async function KaufrechnerEinstellungen() {
  const akteur = await akteurFuerSeite();
  if (!darfVerwalten(akteur) || istEingeschraenkt(akteur)) notFound();
  const r = await listeRichtwerte(akteur);
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight">Richtwerte der Sanierungsschätzung</h2>
        <p className="mt-0.5 max-w-3xl text-sm text-gedaempft">
          Grobe Spannen je Bauteil (brutto, Stand {r.stand}, aus dem Wissensstand des Agenten – bitte prüfen). Eine eigene Spanne ersetzt den mitgelieferten Wert für alle Objekte; beide Felder leeren setzt zurück.
        </p>
      </div>
      <Tabelle>
        <TabellenKopf>
          <Zeile>
            <KopfZelle>Bauteil</KopfZelle>
            <KopfZelle>Bezugsgröße</KopfZelle>
            <KopfZelle>Lebensdauer</KopfZelle>
            <KopfZelle rechts>Mitgeliefert</KopfZelle>
            <KopfZelle rechts>Wirksam</KopfZelle>
            <KopfZelle />
          </Zeile>
        </TabellenKopf>
        <TabellenRumpf>
          {r.bauteile.map((b) => (
            <Zeile key={b.kennung}>
              <Zelle className="font-medium">{b.bezeichnung}</Zelle>
              <Zelle>{b.bezugsgroesse}</Zelle>
              <Zelle>{b.lebensdauer}</Zelle>
              <Zelle rechts>{spanne(b.mitgeliefert)}</Zelle>
              <Zelle rechts>{b.anpassung ? <><Abzeichen ton="akzent">angepasst</Abzeichen> {spanne(b.anpassung)}</> : "wie mitgeliefert"}</Zelle>
              <Zelle>
                <FormularDialog
                  knopf="Anpassen"
                  titel={`Richtwert ${b.bezeichnung}`}
                  beschreibung={`${b.bezugsgroesse}, brutto. ${b.hinweis}`}
                  aktion={setzeRichtwertAktion}
                  felder={[
                    { name: "von", beschriftung: "Von (€)", typ: "euro" },
                    { name: "bis", beschriftung: "Bis (€)", typ: "euro" },
                  ]}
                  werte={{ von: b.anpassung ? centZuEingabe(b.anpassung.vonCent) : "", bis: b.anpassung ? centZuEingabe(b.anpassung.bisCent) : "" }}
                  versteckt={{ bauteil: b.kennung }}
                  absenden="Speichern"
                />
              </Zelle>
            </Zeile>
          ))}
        </TabellenRumpf>
      </Tabelle>
    </section>
  );
}
