import { Verweis } from "@/components/ui/verweis";
import { NACHLADEN_AB, SICHTBAR } from "@/lib/kurzliste";
import { legeVertragAnAktion } from "@/app/(app)/vertraege/aktionen";
import { buchungsOptionen } from "@/components/finanzen/felder";
import type { Akteur } from "@/server/access/regeln";
import { rechteAmOrt, type OrtRechte } from "@/server/access/sicht";
import { finanzOrtFelder } from "@/server/dienste/finanz-ort";
import { finanzAuswahl } from "@/server/dienste/finanz-auswahl";
import type { FinanzOrt } from "@/server/dienste/finanz-ort";
import { VERTRAEGE_TITEL } from "@/lib/vertraege";
import { listeVertraege } from "@/server/dienste/vertraege";
import { VertragDialog } from "./vertrag-dialog";
import { VertragsListe } from "./vertrags-liste";

/**
 * Verträge eines Orts mit Summe der Jahreskosten und Knopf zum Anlegen. Ohne Verträge und ohne Schreibrecht
 * erscheint nichts (ruhige Seite).
 */
export async function VertraegeAmOrt({
  akteur,
  ort,
  ueberschrift = VERTRAEGE_TITEL,
  rechte: rechteVorab,
}: {
  akteur: Akteur;
  ort: FinanzOrt;
  ueberschrift?: string;
  /** Rechte am Ort, wenn die Seite sie schon kennt (spart die Abfrage). */
  rechte?: OrtRechte;
}) {
  const rechte = rechteVorab ?? (await rechteAmOrt(akteur, finanzOrtFelder(ort)));
  const schreiben = rechte.schreiben;
  const [liste, auswahl] = await Promise.all([
    listeVertraege(akteur, { ort, proSeite: NACHLADEN_AB }),
    schreiben ? finanzAuswahl(akteur, ort) : Promise.resolve(null),
  ]);
  if (liste.gesamt === 0 && !schreiben) return null;
  const optionen = auswahl ? buchungsOptionen(auswahl) : null;
  const istWohnung = ort.art === "wohnung";

  return (
    <section aria-labelledby={`vertraege-${ort.id}`} className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={`vertraege-${ort.id}`} className="text-base font-semibold tracking-tight">
          {ueberschrift}
          {liste.gesamt > 0 ? ` (${liste.gesamt})` : ""}
        </h2>
        {liste.gesamt > liste.eintraege.length && <Verweis href={`/vertraege?ort=${ort.art}:${ort.id}`} className="text-sm">Alle {liste.gesamt} unter „{VERTRAEGE_TITEL}“</Verweis>}
        {optionen && (
          <VertragDialog
            knopf="Vertrag anlegen"
            icon="plus"
            titel="Vertrag anlegen"
            beschreibung={istWohnung ? "für diese Einheit" : "am Wohnobjekt (nicht einer Einheit zugeordnet)"}
            aktion={legeVertragAnAktion}
            optionen={optionen}
            ortFest={`${ort.art}:${ort.id}`}
            absenden="Anlegen"
          />
        )}
      </div>
      <VertragsListe
        grenze={SICHTBAR}
        vertraege={liste.eintraege}
        optionen={optionen}
        schreiben={schreiben}
        loeschen={rechte.unterangabeLoeschen}
        summeCent={liste.gesamt > 1 ? liste.summeJahreskostenCent : undefined}
        leerText={istWohnung ? "Keine Verträge für diese Einheit." : "Keine Verträge am Objekt (z. B. Gebäudeversicherung, Wartung)."}
      />
    </section>
  );
}
