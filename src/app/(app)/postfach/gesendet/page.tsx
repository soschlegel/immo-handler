import type { Metadata } from "next";
import { MailListe } from "@/components/mail/mail-liste";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { Seitenwahl } from "@/components/ui/seitenwahl";
import { Verweis } from "@/components/ui/verweis";
import { akteurFuerSeite } from "@/server/access/akteur";
import { holeMailBereit } from "@/server/dienste/mail-einstellung";
import { listeMails } from "@/server/dienste/mail-listen";

export const metadata: Metadata = { title: "Gesendet" };

/** Ausgehende E-Mails (Paket „mailversand“): offene Entwürfe und alles, was gesendet wurde. */
export default async function GesendetSeite({ searchParams }: PageProps<"/postfach/gesendet">) {
  const akteur = await akteurFuerSeite();
  const { seite } = await searchParams;
  const [entwuerfe, gesendet, bereit] = await Promise.all([listeMails(akteur, { entwuerfe: true, proSeite: 50 }), listeMails(akteur, { seite: Number(seite) || 1 }), holeMailBereit(akteur)]);
  return (
    <>
      <Seitenkopf titel="Gesendet" beschreibung="E-Mails, die jemand aus der App gesendet hat, und offene Entwürfe. Nichts geht von selbst hinaus." />
      {!bereit.stand.bereit && (
        <Meldung ton="hinweis" className="mb-6">
          {bereit.stand.grund}{" "}
          {bereit.darfEinrichten ? <Verweis imText href="/einstellungen/versand">E-Mail-Versand einrichten</Verweis> : "Einrichten kann ihn ein Administrator."}
        </Meldung>
      )}
      <div className="flex flex-col gap-8">
        <MailListe mails={entwuerfe.eintraege} ueberschrift={`Entwürfe (${entwuerfe.gesamt})`} />
        <div>
          <MailListe
            mails={gesendet.eintraege}
            ueberschrift={`${gesendet.gesamt} ${gesendet.gesamt === 1 ? "E-Mail" : "E-Mails"} gesendet`}
            leer={{ titel: "Noch nichts gesendet", text: "E-Mails beginnen an einem Schreiben am Mietverhältnis, an einem Schaden mit Handwerker oder an einer eingegangenen E-Mail." }}
          />
          <Seitenwahl seite={gesendet.seite} seiten={gesendet.seiten} href={(n) => (n > 1 ? `/postfach/gesendet?seite=${n}` : "/postfach/gesendet")} zeitlich />
        </div>
      </div>
    </>
  );
}
