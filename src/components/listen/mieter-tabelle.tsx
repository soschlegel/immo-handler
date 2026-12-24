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

interface MietAngaben {
  kaltmieteCent: number;
  nebenkostenVorauszahlungCent: number | null;
  mieter: { name: string; email: string | null; telefon: string | null }[];
}

export type MieterTabellenZeile = MieterListenEintrag<Omit<MietverhaeltnisZeile, "mieter"> & MietAngaben> & {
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
 * Mietverhältnis, die Wohnung zur Wohnung. In schmalen Tabellen stehen Wohnung und Zeitraum unter den Namen, in breiten
 * kommen Kontakt, Vorauszahlung und Warmmiete dazu.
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
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          {kopf("Mieter", "mieter")}
          {kopf("Einheit", "wohnung", "hidden @2xl:table-cell")}
          {kopf("Zeitraum", "beginn", "hidden @lg:table-cell")}
          <KopfZelle className="hidden @3xl:table-cell">Mietkonto</KopfZelle>
          <KopfZelle className="hidden @7xl:table-cell">Kontakt</KopfZelle>
          <KopfZelle rechts className="px-2 sm:px-4">
            <span className="@lg:hidden">€/Monat</span>
            <span className="hidden @lg:inline">Kaltmiete</span>
          </KopfZelle>
          <KopfZelle rechts className="hidden @6xl:table-cell">
            Vorauszahlung
          </KopfZelle>
          <KopfZelle rechts className="hidden @6xl:table-cell">
            Warmmiete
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
                <span className="block text-xs text-gedaempft @2xl:hidden">{wohnungsLink}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gedaempft @lg:hidden">
                  <Abzeichen ton={status.ton}>{status.text}</Abzeichen>
                  <span className="tabular-nums">{zeitraumText(mv)}</span>
                </span>
                {mv.konto && (
                  <span className="mt-1 block @3xl:hidden">
                    <KontoAbzeichen konto={mv.konto} />
                  </span>
                )}
              </Zelle>
              <Zelle className="hidden align-top text-gedaempft @2xl:table-cell">{wohnungsLink}</Zelle>
              <Zelle className="hidden align-top @lg:table-cell">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="tabular-nums whitespace-nowrap">{zeitraumText(mv)}</span>
                  <Abzeichen ton={status.ton}>{status.text}</Abzeichen>
                </span>
              </Zelle>
              <Zelle className="hidden align-top @3xl:table-cell">
                <KontoAbzeichen konto={mv.konto} />
              </Zelle>
              <Zelle className="hidden align-top text-gedaempft @7xl:table-cell">
                {mv.mieter
                  .map((m) => [m.email, m.telefon].filter(Boolean).join(" · "))
                  .filter(Boolean)
                  .map((text, i) => (
                    <span key={i} className="block break-words">
                      {text}
                    </span>
                  ))}
              </Zelle>
              <Zelle rechts className="px-2 align-top whitespace-nowrap sm:px-4">
                {formatiereEuro(mv.kaltmieteCent)}
              </Zelle>
              <Zelle rechts className="hidden align-top whitespace-nowrap text-gedaempft @6xl:table-cell">
                {formatiereEuro(mv.nebenkostenVorauszahlungCent) || "–"}
              </Zelle>
              <Zelle rechts className="hidden align-top whitespace-nowrap @6xl:table-cell">
                {formatiereEuro(mv.kaltmieteCent + (mv.nebenkostenVorauszahlungCent ?? 0))}
              </Zelle>
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
