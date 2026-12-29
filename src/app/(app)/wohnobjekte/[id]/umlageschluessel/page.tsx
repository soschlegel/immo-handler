import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FormularSeite } from "@/components/formular/formular-seite";
import type { FeldDefinition } from "@/components/formular/typen";
import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { KOSTENART_SCHLUESSEL, SCHLUESSEL_KOSTENARTEN, UMLAGESCHLUESSEL } from "@/lib/mietvertrag/angaben";
import { UMLAGE_TEXT } from "@/lib/mietvertrag/umlage";
import { kostenartText } from "@/lib/nebenkosten/kostenarten";
import { objektReiterHref } from "@/lib/objekt-reiter";
import { akteurFuerSeite } from "@/server/access/akteur";
import { rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { holeUmlagevorgabe } from "@/server/dienste/umlagevorgabe";
import { setzeUmlagevorgabeAktion } from "../../aktionen";

export const metadata: Metadata = { title: "Umlageschlüssel" };

/** Umlageschlüssel je Kostenart als Vorgabe für neue Mietverträge dieses Wohnobjekts. */
export default async function UmlageschluesselSeite({ params }: PageProps<"/wohnobjekte/[id]/umlageschluessel">) {
  const { id } = await params;
  const akteur = await akteurFuerSeite();
  const u = await oder404(holeUmlagevorgabe(akteur, id));
  if (akteur.art !== "sitzung" || !(await rechteAmOrt(akteur, { wohnobjektId: id })).schreiben) notFound();
  const start = u.vorgabe ?? u.vorschlag.umlage;
  const einzeln = KOSTENART_SCHLUESSEL.filter((s) => u.weg || (s !== "WEG" && s !== "MITEIGENTUM"));
  // Ein gespeicherter Schlüssel bleibt wählbar, auch wenn das Objekt inzwischen keine WEG mehr ist.
  const optionen = (bisher: string | undefined) => KOSTENART_SCHLUESSEL.filter((s) => einzeln.includes(s) || s === bisher).map((s) => ({ wert: s, text: UMLAGE_TEXT[s] }));
  const felder: FeldDefinition[] = [
    {
      name: "schluessel",
      beschriftung: "Gilt für alle Kostenarten",
      typ: "auswahl",
      breit: true,
      abschnitt: "Grundregel",
      optionen: UMLAGESCHLUESSEL.filter((s) => s === "WOHNFLAECHE" || u.weg || s === start.schluessel).map((s) => ({ wert: s, text: UMLAGE_TEXT[s] })),
      hinweis: u.weg ? "„Wie in der Eigentümergemeinschaft“ folgt dem jeweils beschlossenen Schlüssel (§ 556a Abs. 3 BGB)." : "Ohne Vereinbarung gilt die Wohnfläche (§ 556a Abs. 1 BGB).",
    },
    ...SCHLUESSEL_KOSTENARTEN.map((nr, i): FeldDefinition => ({
      name: `nr${nr}`,
      beschriftung: kostenartText(nr),
      typ: "auswahl",
      leer: "wie die Grundregel",
      optionen: optionen(start.jeKostenart.find((x) => x.nr === nr)?.schluessel),
      ...(i === 0 ? { abschnitt: "Abweichend je Kostenart" } : {}),
    })),
  ];
  return (
    <FormularSeite
      titel="Umlageschlüssel je Kostenart"
      beschreibung="Vorgabe für neue Mietverträge und Vertragsbedingungen dieses Wohnobjekts, dort je Vertrag änderbar. Bestehende Verträge und Abrechnungen bleiben, wie sie sind."
      pfad={[
        { text: "Wohnobjekte", href: "/wohnobjekte" },
        { text: u.name, href: `/wohnobjekte/${id}` },
      ]}
      zurueck={objektReiterHref(id, "geld")}
      aktion={setzeUmlagevorgabeAktion}
      felder={felder}
      werte={{ schluessel: start.schluessel, ...Object.fromEntries(start.jeKostenart.map((x) => [`nr${x.nr}`, x.schluessel])) }}
      versteckt={{ id, baseVersion: String(u.version) }}
      vorspann={
        <Meldung ton="hinweis" className="mb-2">
          {u.vorgabe
            ? "Gespeicherte Vorgabe. "
            : u.vorschlag.quelle
              ? `Vorschlag aus: ${u.vorschlag.quelle}. Er gilt erst, wenn Sie speichern. `
              : "Noch keine Vorgabe und keine Abrechnung, aus der sich etwas ablesen ließe. "}
          {!u.vorgabe && u.vorschlag.unklar.length > 0 && `Nicht eindeutig und deshalb offen: ${u.vorschlag.unklar.map((nr) => kostenartText(nr)).join(", ")}. `}
          Heizung und Warmwasser fehlen hier: Sie werden immer nach der Heizkostenverordnung verteilt. <Verweis imText href="/wissen/umlagefaehige-kosten">Mehr dazu im Wissen</Verweis>
        </Meldung>
      }
    />
  );
}
