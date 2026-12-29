// Abschnitte „Abrechnungen“ (Reiter „Geld“), „Dokumente“ und „E-Mails“ (Reiter „Dokumente & Post“) der Einheit.

import { einheitReiterHref } from "@/lib/einheit-reiter";
import { SICHTBAR } from "@/lib/kurzliste";
import { Receipt } from "lucide-react";
import { FormularLink } from "@/components/formular/formular-link";
import { AbrechnungsTabelle } from "@/components/abrechnungen/abrechnungs-tabelle";
import { DokumentenListe } from "@/components/dokumente/dokumenten-liste";
import { EmailListe } from "@/components/emails/email-liste";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { Verweis } from "@/components/ui/verweis";
import { listeAbrechnungen } from "@/server/dienste/abrechnungen";
import { listeDokumente } from "@/server/dienste/dokumente";
import { versandVermerke } from "@/server/dienste/mail-listen";
import { listeEmails } from "@/server/dienste/emails";
import { sichtbarFuer } from "@/lib/ansicht/bereiche";
import { formularSeite } from "@/lib/formular/adresse";
import type { ReiterAngaben } from "./einheit";

export async function ReiterAbrechnungen({ akteur, w, rechte }: Omit<ReiterAngaben, "heute">) {
  const alle = await listeAbrechnungen(akteur, { wohnungId: w.id });
  // Paket „ansicht“: ohne Vermietung nur das Hausgeld; was fehlt, steht darunter.
  const abrechnungen = sichtbarFuer(akteur)("nebenkosten") ? alle : alle.filter((a) => a.art !== "NEBENKOSTEN");
  const ausgeblendet = alle.length - abrechnungen.length;
  const abrechnungAnlegen = rechte.schreiben ? (
    <FormularLink href={formularSeite("/abrechnungen/neu", { wohnung: w.id })} icon="plus">
      Abrechnung anlegen
    </FormularLink>
  ) : null;

  return (
    <div>
      {abrechnungen.length === 0 ? (
        <LeererZustand icon={Receipt} titel="Noch keine Abrechnung" aktion={abrechnungAnlegen} className="py-10" />
      ) : (
        <>
          {abrechnungAnlegen && <div className="mb-4 flex justify-end">{abrechnungAnlegen}</div>}
          <AbrechnungsTabelle grenze={SICHTBAR} abrechnungen={abrechnungen} />
        </>
      )}
      {ausgeblendet > 0 && <p className="mt-3 text-sm text-gedaempft">{ausgeblendet === 1 ? "Eine Nebenkostenabrechnung ist" : `${ausgeblendet} Nebenkostenabrechnungen sind`} in Ihrer Ansicht ausgeblendet.</p>}
    </div>
  );
}

export async function ReiterDokumente({ akteur, w, rechte }: Omit<ReiterAngaben, "heute">) {
  const dokumente = await listeDokumente(akteur, { art: "wohnung", id: w.id });
  const vermerke = await versandVermerke(akteur, dokumente.map((d) => d.id));
  return (
    <div>
      {/* Fotos (Paket „Exposé“) stehen im Reiter „Exposé“, nicht in der Dokumentenliste. */}
      <DokumentenListe
        ueberschrift="Dokumente"
        dokumente={dokumente.filter((d) => d.kategorie !== "FOTO")}
        ort={{ art: "wohnung", id: w.id }}
        titelOrt={{ name: w.bezeichnung }}
        schreiben={rechte.schreiben}
        vermerke={vermerke}
      />
      {dokumente.some((d) => d.kategorie === "FOTO") && (
        <p className="mt-3 text-sm text-gedaempft">
          Fotos der Einheit stehen im Reiter{" "}
          <Verweis imText href={einheitReiterHref(w.id, "expose")} scroll={false}>Exposé</Verweis>
          .
        </p>
      )}
    </div>
  );
}

export async function ReiterEmails({ akteur, w }: Pick<ReiterAngaben, "akteur" | "w">) {
  const emails = await listeEmails(akteur, { ort: { art: "wohnung", id: w.id }, proSeite: 50 });
  return (
    <div>
      <EmailListe
        grenze={SICHTBAR}
        ueberschrift="E-Mails"
        emails={emails.eintraege}
        leerText="E-Mails, die dieser Einheit oder einem ihrer Mietverhältnisse zugeordnet sind, erscheinen hier. Mails des Wohnobjekts stehen auf dessen Seite."
        aktionen={
          emails.gesamt > emails.eintraege.length && (
            <Verweis href={`/postfach?ort=wohnung:${w.id}`} className="text-sm">Alle {emails.gesamt} im Postfach</Verweis>
          )
        }
      />
    </div>
  );
}
