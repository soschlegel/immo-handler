import Link from "next/link";
import { Abzeichen, type AbzeichenTon } from "@/components/ui/abzeichen";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { SortierKopf } from "@/components/ui/sortier-kopf";
import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import type { Sortierung } from "@/lib/listen";
import type { MieterListenEintrag, MieterSpalte, MietverhaeltnisZeile } from "@/lib/mieter-liste";
import type { MietStatus } from "@/lib/zeitraum";
import { saldoAnzeige } from "@/components/mietkonto/texte";
import type { KontoKurz } from "@/server/mietkonto/laden";

export const MIET_STATUS: Record<MietStatus, { text: string; ton: AbzeichenTon }> = {
  aktuell: { text: "aktuell", ton: "erfolg" },
  frueher: { text: "früher", ton: "neutral" },
  kuenftig: { text: "künftig", ton: "akzent" },
};

export type MieterTabellenZeile = MieterListenEintrag<MietverhaeltnisZeile & { kaltmieteCent: number }> & {
  /** Paket „mietkonto“: Kurzfassung; null = kein Konto (Kaufkandidat) */
  konto?: Pick<KontoKurz, "saldoCent" | "rueckstandCent" | "rueckstandSeit" | "nichtFaelligCent"> | null;
};

function KontoAbzeichen({ konto }: { konto: MieterTabellenZeile["konto"] }) {
  if (!konto) return null;
  const a = saldoAnzeige(konto);
  return <Abzeichen ton={a.ton}>{a.text}</Abzeichen>;
}

/** „01.01.2020 – 31.12.2023“, laufend „seit 01.01.2022“, künftig ohne Ende „ab 01.02.2027“. */
export function zeitraumText(mv: { beginn: Date; ende: Date | null; status: MietStatus }): string {
  if (mv.ende) return `${formatiereDatum(mv.beginn)} – ${formatiereDatum(mv.ende)}`;
  return `${mv.status === "kuenftig" ? "ab" : "seit"} ${formatiereDatum(mv.beginn)}`;
}

/**
 * Eine Zeile je Mietverhältnis: Mieter, Wohnung, Zeitraum mit Abzeichen, Kaltmiete. Die Zeile führt zum
 * Mietverhältnis, die Wohnung zur Wohnung. Auf schmalen Bildschirmen stehen Wohnung und Zeitraum unter den Namen.
 */
export function MieterTabelle({
  eintraege,
  sortierung,
  sortHref,
}: {
  eintraege: MieterTabellenZeile[];
  sortierung: Sortierung<MieterSpalte>;
  sortHref: (spalte: MieterSpalte) => string;
}) {
  const kopf = (titel: string, spalte: MieterSpalte, className?: string) => (
    <SortierKopf titel={titel} spalte={spalte} sortierung={sortierung} href={sortHref(spalte)} className={className} />
  );
  return (
    <Tabelle>
      <TabellenKopf>
        <tr>
          {kopf("Mieter", "mieter")}
          {kopf("Einheit", "wohnung", "hidden md:table-cell")}
          {kopf("Zeitraum", "beginn", "hidden sm:table-cell")}
          <KopfZelle className="hidden lg:table-cell">Mietkonto</KopfZelle>
          <KopfZelle rechts className="px-2 sm:px-4">
            <span className="sm:hidden">€/Monat</span>
            <span className="hidden sm:inline">Kaltmiete</span>
          </KopfZelle>
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {eintraege.map((mv) => {
          const status = MIET_STATUS[mv.status];
          const wohnung = `${mv.wohnung.wohnobjekt.name} · ${mv.wohnung.bezeichnung}`;
          const wohnungsLink = (
            <Link href={`/wohnungen/${mv.wohnung.id}`} className="relative z-10 break-words underline-offset-4 hover:underline focus-visible:underline">
              {wohnung}
            </Link>
          );
          return (
            <Zeile key={mv.id} className="relative">
              <Zelle className="align-top">
                <Link
                  href={`/mietverhaeltnisse/${mv.id}`}
                  className="font-medium break-words underline-offset-4 after:absolute after:inset-0 hover:underline focus-visible:underline"
                >
                  {mv.mieter.map((m) => m.name).join(", ") || "ohne Namen"}
                </Link>
                <span className="block text-xs text-gedaempft md:hidden">{wohnungsLink}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gedaempft sm:hidden">
                  <Abzeichen ton={status.ton}>{status.text}</Abzeichen>
                  <span className="tabular-nums">{zeitraumText(mv)}</span>
                </span>
                {mv.konto && (
                  <span className="mt-1 block lg:hidden">
                    <KontoAbzeichen konto={mv.konto} />
                  </span>
                )}
              </Zelle>
              <Zelle className="hidden align-top text-gedaempft md:table-cell">{wohnungsLink}</Zelle>
              <Zelle className="hidden align-top sm:table-cell">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="tabular-nums whitespace-nowrap">{zeitraumText(mv)}</span>
                  <Abzeichen ton={status.ton}>{status.text}</Abzeichen>
                </span>
              </Zelle>
              <Zelle className="hidden align-top lg:table-cell">
                <KontoAbzeichen konto={mv.konto} />
              </Zelle>
              <Zelle rechts className="px-2 align-top whitespace-nowrap sm:px-4">
                {formatiereEuro(mv.kaltmieteCent)}
              </Zelle>
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
