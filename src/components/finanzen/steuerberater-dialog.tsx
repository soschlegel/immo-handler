"use client";

// „PDF für den Steuerberater“ auf der Steuer-Seite (Paket „steuer2“): Umfang wählen, dann herunterladen (PDF oder ZIP mit
// Belegen, Route /api/finanzen/steuerberater) oder am Objekt ablegen (Server Action). Drei Angaben → Popup.

import { legeSteuerberaterPdfAbAktion } from "@/app/(app)/finanzen/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { AktionsErgebnis } from "@/components/formular/typen";
import type { AuswahlOption } from "@/components/ui/auswahl";

/** Wie ein Klick auf einen Download-Link (wie „CSV herunterladen“): Die Seite bleibt stehen, Fehler zeigt der Browser. */
function ladeHerunter(adresse: string) {
  const a = document.createElement("a");
  a.href = adresse;
  a.download = "";
  document.body.append(a);
  a.click();
  a.remove();
}

export function SteuerberaterDialog({ jahr, eigentuemer, objekte, ablegen }: { jahr: number; eigentuemer: { id: string; name: string } | null; objekte: AuswahlOption[]; ablegen: boolean }) {
  const aktion = async (vorher: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> => {
    const ausgabe = String(daten.get("ausgabe"));
    if (ausgabe === "ablegen") return legeSteuerberaterPdfAbAktion(vorher, daten);
    const p = new URLSearchParams({ jahr: String(jahr), format: ausgabe });
    if (eigentuemer) p.set("eigentuemer", eigentuemer.id);
    const objekt = String(daten.get("wohnobjektId") ?? "");
    if (objekt) p.set("wohnobjekt", objekt);
    ladeHerunter(`/api/finanzen/steuerberater?${p.toString()}`);
    return { status: "ok", zeitpunkt: Date.now(), hinweis: "PDF wird erstellt, der Download startet gleich" };
  };
  return (
    <FormularDialog
      knopf="PDF für den Steuerberater"
      titel={`PDF für den Steuerberater ${jahr}`}
      beschreibung={`Ein Dokument mit einer Summe: Gliederung je Einheit, Abschreibungen, „Bitte prüfen“, Buchungen je Rubrik und die Überleitung zur Jahresmappe.${eigentuemer ? ` Beträge mit dem Anteil von ${eigentuemer.name}.` : ""} Überschlag, keine Steuerberatung.`}
      aktion={aktion}
      felder={[
        { name: "wohnobjektId", beschriftung: "Umfang", typ: "ort", auswahlTitel: "Umfang wählen", optionen: objekte, leer: "Alle Objekte", breit: true },
        {
          name: "ausgabe",
          beschriftung: "Ausgabe",
          typ: "auswahl",
          optionen: [
            { wert: "pdf", text: "PDF herunterladen" },
            { wert: "zip", text: "ZIP herunterladen: PDF und alle Belege des Jahres" },
            ...(ablegen ? [{ wert: "ablegen", text: "PDF als Dokument am Objekt ablegen" }] : []),
          ],
          hinweis: ablegen ? "Ablegen geht nur für ein einzelnes Objekt." : undefined,
          breit: true,
        },
      ]}
      werte={{ ausgabe: "pdf", wohnobjektId: "" }}
      versteckt={{ jahr: String(jahr), eigentuemerId: eigentuemer?.id ?? "" }}
      absenden="PDF erzeugen"
    />
  );
}
