// Abschnitte „Abrechnungen“ (Reiter „Geld“), „Dokumente“ und „E-Mails“ (Reiter „Zähler & Dokumente“) der Einheit.

import { Receipt } from "lucide-react";
import Link from "next/link";
import { AbrechnungDialog } from "@/components/abrechnungen/abrechnung-dialog";
import { AbrechnungsTabelle } from "@/components/abrechnungen/abrechnungs-tabelle";
import { abrechnungFelder, co2Vorlagen, mvText } from "@/components/abrechnungen/felder";
import { DokumentenListe } from "@/components/dokumente/dokumenten-liste";
import { EmailListe } from "@/components/emails/email-liste";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { abrechnungsAuswahl, listeAbrechnungen } from "@/server/dienste/abrechnungen";
import { listeDokumente } from "@/server/dienste/dokumente";
import { listeEmails } from "@/server/dienste/emails";
import { legeAbrechnungAnAktion } from "../../abrechnungen/aktionen";
import { wasText, type ReiterAngaben } from "./einheit";

export async function ReiterAbrechnungen({ akteur, w, rechte, heute }: ReiterAngaben) {
  const [abrechnungen, auswahl] = await Promise.all([
    listeAbrechnungen(akteur, { wohnungId: w.id }),
    rechte.schreiben ? abrechnungsAuswahl(akteur, w.id) : null,
  ]);
  const abrechnungAnlegen = auswahl ? (
    <AbrechnungDialog
      knopf="Abrechnung anlegen"
      icon="plus"
      titel="Abrechnung anlegen"
      beschreibung={`für ${wasText(w)} ${w.bezeichnung}`}
      aktion={legeAbrechnungAnAktion}
      felder={abrechnungFelder({
        mietverhaeltnisse: auswahl.mvs.map((m) => ({ wert: m.id, text: mvText(m) })),
        hausgeld: auswahl.hausgeld.map((h) => ({ wert: h.id, text: `Hausgeld ${h.jahr}` })),
        ohneHausgeld: !w.wohnobjekt.weg,
      })}
      werte={{ jahr: String(heute.getUTCFullYear() - 1), ...(w.wohnobjekt.weg ? {} : { art: "NEBENKOSTEN" }) }}
      versteckt={{ wohnungId: w.id }}
      posten={[]}
      co2Vorlagen={co2Vorlagen(auswahl.hausgeld)}
      absenden="Anlegen"
    />
  ) : null;

  return (
    <div className="max-w-5xl">
      {abrechnungen.length === 0 ? (
        <LeererZustand icon={Receipt} titel="Noch keine Abrechnung" aktion={abrechnungAnlegen} className="py-10" />
      ) : (
        <>
          {abrechnungAnlegen && <div className="mb-4 flex justify-end">{abrechnungAnlegen}</div>}
          <AbrechnungsTabelle abrechnungen={abrechnungen} />
        </>
      )}
    </div>
  );
}

export async function ReiterDokumente({ akteur, w, rechte }: Omit<ReiterAngaben, "heute">) {
  const dokumente = await listeDokumente(akteur, { art: "wohnung", id: w.id });
  return (
    <div className="max-w-5xl">
      {/* Fotos (Paket „Exposé“) stehen im Reiter „Exposé“, nicht in der Dokumentenliste. */}
      <DokumentenListe
        ueberschrift="Dokumente"
        dokumente={dokumente.filter((d) => d.kategorie !== "FOTO")}
        ort={{ art: "wohnung", id: w.id }}
        schreiben={rechte.schreiben}
      />
      {dokumente.some((d) => d.kategorie === "FOTO") && (
        <p className="mt-3 text-sm text-gedaempft">
          Fotos der Einheit stehen im Reiter{" "}
          <Link href={`/wohnungen/${w.id}?reiter=expose`} scroll={false} className="text-akzent underline-offset-4 hover:underline">
            Exposé
          </Link>
          .
        </p>
      )}
    </div>
  );
}

export async function ReiterEmails({ akteur, w }: Pick<ReiterAngaben, "akteur" | "w">) {
  const emails = await listeEmails(akteur, { ort: { art: "wohnung", id: w.id }, proSeite: 50 });
  return (
    <div className="max-w-5xl">
      <EmailListe
        ueberschrift="E-Mails"
        emails={emails.eintraege}
        leerText="E-Mails, die dieser Einheit oder einem ihrer Mietverhältnisse zugeordnet sind, erscheinen hier. Mails des Wohnobjekts stehen auf dessen Seite."
        aktionen={
          emails.gesamt > emails.eintraege.length && (
            <Link href={`/postfach?ort=wohnung:${w.id}`} className="text-sm font-medium text-akzent underline-offset-4 hover:underline">
              Alle {emails.gesamt} im Postfach
            </Link>
          )
        }
      />
    </div>
  );
}
