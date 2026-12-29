// Geführter Weg „Nebenkostenabrechnung erstellen“ (Paket „nebenkosten“): Zeitraum → Kosten → Verteilung →
// Vorauszahlungen → Ergebnis und Schreiben. Jeder Schritt speichert sofort (Entwurf); jederzeit unterbrechbar.

import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Hinweise, SchrittKosten, SchrittVerteilung, SchrittZeitraum } from "@/components/nebenkosten/schritte-kosten";
import { SchrittErgebnis, SchrittVorauszahlungen } from "@/components/nebenkosten/schritte-ergebnis";
import { STATUS } from "@/components/abrechnungen/felder";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Brotkrumen } from "@/components/ui/brotkrumen";
import { buttonKlassen } from "@/components/ui/button";
import { LinkReiter } from "@/components/ui/link-reiter";
import { Meldung } from "@/components/ui/meldung";
import { Seitenkopf } from "@/components/ui/seitenkopf";
import { MehrImWissen } from "@/components/wissen/mehr-im-wissen";
import { Verweis } from "@/components/ui/verweis";
import { festMeldung, istFesteAbrechnung } from "@/lib/abrechnung-sperre";
import { formatiereDatum } from "@/lib/datum";
import { akteurFuerSeite } from "@/server/access/akteur";
import { RegelFehler } from "@/server/access/fehler";
import { darfAmOrt, rechteAmOrt } from "@/server/access/sicht";
import { oder404 } from "@/server/aktion";
import { listeDokumente } from "@/server/dienste/dokumente";
import { holeMailStand } from "@/server/dienste/mail-listen";
import { holeNebenkostenStand } from "@/server/dienste/nebenkosten";
import { holeUnterschriftWahl } from "@/server/dienste/unterschrift-einsetzen";

export const metadata: Metadata = { title: "Nebenkostenabrechnung erstellen" };

/** `weiter`: Text des Knopfs, der vom Schritt davor hierher führt */
const SCHRITTE = [
  { id: "zeitraum", titel: "1 Zeitraum", weiter: "" },
  { id: "kosten", titel: "2 Kosten", weiter: "Kosten wählen" },
  { id: "verteilung", titel: "3 Verteilung", weiter: "Verteilung prüfen" },
  { id: "vorauszahlungen", titel: "4 Vorauszahlungen", weiter: "Vorauszahlungen prüfen" },
  { id: "ergebnis", titel: "5 Ergebnis und Schreiben", weiter: "Ergebnis und Schreiben" },
];

/** Unter jedem Schritt (Paket „wegweiser“): wo man steht und wie es weitergeht. */
function SchrittFuss({ id, schritt }: { id: string; schritt: string }) {
  const nr = SCHRITTE.findIndex((x) => x.id === schritt);
  const naechster = SCHRITTE[nr + 1];
  return (
    <nav aria-label="Weiter im Ablauf" className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-rand pt-4">
      <p className="text-sm text-gedaempft">
        Schritt {nr + 1} von {SCHRITTE.length}
      </p>
      {naechster && (
        <Link href={`/abrechnungen/${id}/nebenkosten?schritt=${naechster.id}`} replace className={buttonKlassen("primaer")}>
          Weiter: {naechster.weiter}
          <ArrowRight aria-hidden />
        </Link>
      )}
    </nav>
  );
}

export default async function NebenkostenSeite({ params, searchParams }: PageProps<"/abrechnungen/[id]/nebenkosten">) {
  const { id } = await params;
  const schritt = String((await searchParams).schritt ?? "zeitraum");
  if (!SCHRITTE.some((x) => x.id === schritt)) notFound();
  const akteur = await akteurFuerSeite();
  const s = await oder404(holeNebenkostenStand(akteur, id).catch((e: unknown) => {
    if (e instanceof RegelFehler) notFound();
    throw e;
  }));
  const rechte = await rechteAmOrt(akteur, { abrechnungId: id });
  const hauskosten = await darfAmOrt(akteur, { wohnobjektId: s.wohnung.wohnobjekt.id }, "lesen");
  // Paket „sperre2“: versendet bzw. erledigt = fest; die Knöpfe bleiben und erklären Grund und Weg
  const fest = istFesteAbrechnung({ art: "NEBENKOSTEN", status: s.abrechnung.status });
  const schreiben = rechte.schreiben && !fest;
  const gesperrt = fest && rechte.schreiben ? festMeldung(s.abrechnung.status) : undefined;
  const dokumente =
    schritt === "ergebnis"
      ? (await listeDokumente(akteur, { art: "abrechnung", id })).filter((d) => d.abrechnungsRolle === "ANSCHREIBEN").map((d) => ({ id: d.id, titel: d.titel }))
      : [];
  const mail = await holeMailStand(akteur, dokumente.map((d) => d.id));
  const unterschrift = schritt === "ergebnis" && rechte.schreiben && akteur.art === "sitzung" ? await holeUnterschriftWahl(akteur, { wohnungId: s.wohnung.id }) : null;
  const status = STATUS[s.abrechnung.status];
  const mieter = s.mietverhaeltnis?.mieter.join(", ") ?? "";

  return (
    <>
      <Seitenkopf
        vorzeile={
          <Brotkrumen
            pfad={[
              { text: "Abrechnungen", href: "/abrechnungen" },
              { text: `Nebenkosten ${s.abrechnung.jahr}`, href: `/abrechnungen/${id}` },
              { text: "Erstellen" },
            ]}
          />
        }
        titel={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            Nebenkostenabrechnung {s.abrechnung.jahr}
            <Abzeichen ton={status.ton}>{status.text}</Abzeichen>
          </span>
        }
        beschreibung={`${s.wohnung.wohnobjekt.name} · ${s.wohnung.bezeichnung} · an ${mieter} · ${formatiereDatum(s.kostenzeitraum.von)} – ${formatiereDatum(s.kostenzeitraum.bis)}`}
      />
      <div className="mb-4 flex flex-col gap-3">
        {fest && (
          <Meldung ton="hinweis">
            {festMeldung(s.abrechnung.status)}{" "}
            <Verweis imText href={`/abrechnungen/${id}`}>Zur Abrechnung</Verweis>
          </Meldung>
        )}
        <Hinweise s={s} schreiben={schreiben} hauskosten={hauskosten} />
        <MehrImWissen href="/wissen/nebenkosten-abrechnung" />
      </div>
      <LinkReiter reiter={SCHRITTE} aktiv={schritt} param="schritt">
        <div className="pt-4">
          {schritt === "zeitraum" && <SchrittZeitraum s={s} schreiben={schreiben} />}
          {schritt === "kosten" && <SchrittKosten s={s} schreiben={schreiben} gesperrt={gesperrt} />}
          {schritt === "verteilung" && <SchrittVerteilung s={s} schreiben={schreiben} gesperrt={gesperrt} />}
          {schritt === "vorauszahlungen" && <SchrittVorauszahlungen s={s} schreiben={schreiben} gesperrt={gesperrt} />}
          {schritt === "ergebnis" && <SchrittErgebnis s={s} schreiben={rechte.schreiben} dokumente={dokumente} mail={mail} unterschrift={unterschrift} />}
        </div>
        <SchrittFuss id={id} schritt={schritt} />
      </LinkReiter>
    </>
  );
}
