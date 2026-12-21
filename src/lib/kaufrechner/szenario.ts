// Gesamtrechnung eines Szenarios: Kosten, Finanzierung, Vermietung oder Eigennutzung, Umkehrfragen, Stresstest,
// Annahmen und Hinweise. Reine Funktion ohne Datenbank, läuft auch im Browser.
//
// Regeln:
// - Reihenfolge: Kosten → Finanzierung (Monatsrechnung ab `beginnAus`) → Nutzung → Umkehr → Stresstest → Miete im
//   Vergleich (Paket „kauf2“, nur Vermietung).
// - Vermietung: `vermietung` und `umkehr` gefüllt, `eigennutzung` null. Eigennutzung umgekehrt, `umkehr` null.
// - Die Eingaben werden nicht verändert.

import type { Eingaben, ObjektRahmen, SzenarioNutzung } from "./eingaben";
import { rechneFinanzierung } from "./darlehen";
import { rechneAnschaffungsnah } from "./anschaffungsnah";
import { rechneEigennutzung } from "./eigennutzung";
import { rechneKosten } from "./kosten";
import { rechneMieteVergleich } from "./miete-vergleich";
import { beginnAus } from "./rechnen";
import { rechneStresstest } from "./stresstest";
import { annahmenFuer, hinweiseFuer, mieteHinweise, sanierungHinweise } from "./texte";
import type { Ergebnis } from "./typen";
import { rechneUmkehr } from "./umkehr";
import { rechneVermietung } from "./vermietung";

export function rechneSzenario(eingaben: Eingaben, nutzung: SzenarioNutzung, rahmen: ObjektRahmen, stichtag: Date): Ergebnis {
  const beginn = beginnAus(eingaben, stichtag);
  const kosten = rechneKosten(eingaben, rahmen);
  const lauf = rechneFinanzierung(eingaben.finanzierung, beginn);
  const finanzierung = lauf.finanzierung;

  const vermietet = nutzung === "VERMIETUNG";
  const vermietung = vermietet ? rechneVermietung(eingaben, rahmen, kosten, finanzierung).ergebnis : null;
  const eigennutzung = vermietet ? null : rechneEigennutzung(eingaben, finanzierung, lauf.laeufe);
  const umkehrLauf = vermietet ? rechneUmkehr(eingaben, rahmen, beginn, kosten, finanzierung) : null;
  const stresstest = rechneStresstest(eingaben, rahmen, beginn, kosten, lauf, vermietung, eigennutzung);
  const mieteVergleich = vermietet ? rechneMieteVergleich(eingaben, rahmen, umkehrLauf?.umkehr ?? null) : null;

  return {
    nutzung,
    kosten,
    finanzierung,
    vermietung,
    umkehr: umkehrLauf?.umkehr ?? null,
    eigennutzung,
    stresstest,
    mieteVergleich,
    anschaffungsnah: vermietet ? rechneAnschaffungsnah(eingaben, kosten) : null,
    annahmen: annahmenFuer(nutzung),
    hinweise: [
      ...hinweiseFuer(rahmen, kosten, finanzierung, vermietung, eingaben),
      ...(umkehrLauf?.hinweise ?? []),
      ...mieteHinweise(mieteVergleich, rahmen),
      ...sanierungHinweise(eingaben, rahmen, vermietet),
    ],
  };
}
