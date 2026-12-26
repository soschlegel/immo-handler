import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AMT_FELD, ANZAHL_FELDER, NOTIZ_FELD, VERTRAG_FELDER } from "@/components/interessenten/felder";
import { InteressentFormular } from "@/components/interessenten/interessent-formular";
import { datumZuEingabe } from "@/lib/datum";
import { formatiereIban } from "@/lib/iban";
import { interessentName, phaseErlaubt } from "@/lib/interessenten/regeln";
import { akteurFuerSeite } from "@/server/access/akteur";
import { oder404 } from "@/server/aktion";
import { holeInteressent } from "@/server/dienste/interessenten";
import { aendereInteressentAktion } from "../../aktionen";

export const metadata: Metadata = { title: "Interessent bearbeiten" };

export default async function InteressentBearbeitenSeite({ params }: PageProps<"/interessenten/[id]/bearbeiten">) {
  const { id } = await params;
  const i = await oder404(holeInteressent(await akteurFuerSeite(), id));
  if (!i.pruefung) notFound();
  const { personen, ...s } = i.pruefung.stamm;
  // Vertragsdaten erst nach der Entscheidung (Orientierungshilfe der DSK); schon vorhandene bleiben sichtbar, damit Speichern sie nie still löscht.
  const vorhanden = [s.iban, s.kontoinhaber, s.notfallName, s.notfallTelefon, s.notfallBeziehung, ...personen.map((p) => p.geburtsdatum)].some(Boolean);
  const mitVertrag = vorhanden || i.stand === "AUSGEWAEHLT" || i.stand === "VERTRAG";
  const mitAmt = i.pruefung.amt.gesetzt || phaseErlaubt("ANMIETUNG", i.stand);
  const vertrag = { iban: s.iban ? formatiereIban(s.iban) : "", kontoinhaber: s.kontoinhaber ?? "", notfallName: s.notfallName ?? "", notfallTelefon: s.notfallTelefon ?? "", notfallBeziehung: s.notfallBeziehung ?? "" };
  return (
    <InteressentFormular
      titel="Interessent bearbeiten"
      pfad={[
        { text: "Interessenten", href: "/interessenten" },
        { text: interessentName(personen), href: `/interessenten/${id}` },
      ]}
      zurueck={`/interessenten/${id}`}
      aktion={aendereInteressentAktion}
      felder={[...ANZAHL_FELDER, ...(mitAmt ? [AMT_FELD] : []), ...(mitVertrag ? VERTRAG_FELDER : []), NOTIZ_FELD]}
      werte={{ erwachsene: s.erwachsene === null ? "" : String(s.erwachsene), kinder: s.kinder === null ? "" : String(s.kinder), notiz: i.notiz ?? "", amtZahlt: i.pruefung.amt.gesetzt ? "ja" : "nein", ...vertrag }}
      versteckt={{ id, baseVersion: String(i.version) }}
      personen={personen.map((p) => ({ vorname: p.vorname, name: p.name, telefon: p.telefon ?? "", email: p.email ?? "", anschrift: p.anschrift ?? "", anrede: p.anrede ?? "", geburtsdatum: datumZuEingabe(p.geburtsdatum) }))}
      mitVertrag={mitVertrag}
    />
  );
}
