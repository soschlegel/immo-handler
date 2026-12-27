// Versandvermerk und Knopf „Per E-Mail senden“ an einem Schreiben (Paket „mailversand“). Der Knopf öffnet einen Entwurf; gesendet wird erst in
// der Vorschau. Den Status des Schreibens („versendet“) ändert das nicht. Server-Komponente.

import { Mail } from "lucide-react";
import { GesperrtKnopf } from "@/components/formular/gesperrt-knopf";
import { entwirfDokumentMailAktion, entwirfSchreibenMailAktion } from "@/app/(app)/postfach/gesendet/aktionen";
import { Verweis } from "@/components/ui/verweis";
import { datumZuEingabe } from "@/lib/datum";
import { vermerkText, type MailVermerk } from "@/lib/mail/vermerk";
import type { MailBereit, MailStand } from "@/server/dienste/mail-listen";
import { MailKnopf } from "./mail-knopf";

export const VersandVermerke = ({ dokumentId, stand }: { dokumentId: string; stand: MailStand }) => <VermerkListe vermerke={stand.vermerke.get(dokumentId) ?? []} />;

export function VermerkListe({ vermerke }: { vermerke: readonly MailVermerk[] }) {
  if (vermerke.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1 text-sm" aria-label="Versand per E-Mail" data-versandvermerk>
      {vermerke.map((v) => (
        <li key={v.mailId} className="flex items-start gap-2">
          <Mail className={`mt-1 size-3.5 shrink-0 ${v.zustand === "GESENDET" ? "text-gedaempft" : "text-warnung"}`} aria-hidden />
          <span className="min-w-0 break-words text-gedaempft">
            {vermerkText(v)}{" "}
            <Verweis imText href={`/postfach/gesendet/${v.mailId}`}>E-Mail ansehen</Verweis>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Vorbelegung von „Als versendet vermerken“: Ging das Schreiben per E-Mail hinaus, stehen Tag und Weg schon da – eintragen muss es ein Mensch. */
export function versandWerte(stand: MailStand, dokumentId: string | null, heute: Date): { versendetAm: string; versandWeg: string } {
  const v = dokumentId ? stand.vermerke.get(dokumentId)?.find((x) => x.zustand === "GESENDET") : undefined;
  return v ? { versendetAm: v.tag, versandWeg: "EMAIL" } : { versendetAm: datumZuEingabe(heute), versandWeg: "POST" };
}

/** Ohne nutzbaren Versandweg: Der Knopf bleibt und erklärt, was fehlt und wo man es einrichtet. */
export function OhneWegKnopf({ bereit, text }: { bereit: MailBereit; text: string }) {
  return <GesperrtKnopf knopf={text} titel="Kein Versandweg" meldung={bereit.grund!} href={bereit.einrichten} hrefText="Versandweg anlegen" />;
}

export function SchreibenSendenKnopf({ dokumentId, stand, text }: { dokumentId: string; stand: MailStand; text?: string }) {
  if (!stand.bereit.schreibbar || !stand.mailbar.has(dokumentId)) return null;
  const knopf = text ?? "Per E-Mail senden";
  if (stand.bereit.grund) return <OhneWegKnopf bereit={stand.bereit} text={knopf} />;
  return <MailKnopf aktion={entwirfSchreibenMailAktion} versteckt={{ dokumentId }} text={knopf} />;
}

/** Ein beliebiges Dokument (Paket „pdfversand“); `bereit` null = kein Knopf. Ein Schreiben an die Mieter öffnet seinen eigenen Entwurf. */
export function DokumentSendenKnopf({ dokumentId, bereit }: { dokumentId: string; bereit: MailBereit | null }) {
  if (!bereit?.schreibbar) return null;
  const knopf = "Per E-Mail senden";
  if (bereit.grund) return bereit.einrichten ? <OhneWegKnopf bereit={bereit} text={knopf} /> : <GesperrtKnopf knopf={knopf} titel="Per E-Mail senden geht hier nicht" meldung={bereit.grund} />;
  return <MailKnopf aktion={entwirfDokumentMailAktion} versteckt={{ dokumentId }} text={knopf} />;
}
