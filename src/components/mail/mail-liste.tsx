// Liste ausgehender E-Mails (Paket „mailversand“): unter Post › Gesendet und am Bezug (Mietverhältnis, Schaden, E-Mail).

import { Paperclip, Send } from "lucide-react";
import type { ReactNode } from "react";
import { Abzeichen } from "@/components/ui/abzeichen";
import { LeererZustand } from "@/components/ui/leerer-zustand";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { ZeilenLink } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { formatiereZeitpunkt } from "@/lib/datum";
import { MAIL_ART_TEXT } from "@/lib/mail/regeln";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import type { MailZeile } from "@/server/dienste/mail-listen";
import { MAIL_STAND, MAIL_TON } from "./anzeige";

export function MailListe({ mails, ueberschrift, leer, ohneBezug = false, aktionen }: { mails: MailZeile[]; ueberschrift: string; leer?: { titel: string; text: ReactNode }; ohneBezug?: boolean; aktionen?: ReactNode }) {
  if (mails.length === 0 && !leer) return null;
  return (
    <section aria-label={ueberschrift} className="@container min-w-0">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 className="text-base font-semibold tracking-tight">{ueberschrift}</h2>
        {aktionen}
      </div>
      {mails.length === 0 ? (
        <LeererZustand icon={Send} titel={leer!.titel} text={leer!.text} className="py-10" />
      ) : (
        <Tabelle karten>
          <TabellenKopf>
            <tr>
              <KopfZelle className={spalte("mails", "am")}>Datum</KopfZelle>
              <KopfZelle>Betreff</KopfZelle>
              <KopfZelle className={spalte("mails", "an")}>An</KopfZelle>
              {!ohneBezug && <KopfZelle className={spalte("mails", "bezug")}>Gehört zu</KopfZelle>}
              <KopfZelle className={spalte("mails", "person")}>Von</KopfZelle>
              <KopfZelle>Stand</KopfZelle>
            </tr>
          </TabellenKopf>
          <TabellenRumpf>
            {mails.map((m) => (
              <Zeile key={m.id} data-mail={m.id}>
                <Zelle className={cn(spalte("mails", "am"), "whitespace-nowrap text-gedaempft tabular-nums")}>{formatiereZeitpunkt(m.am)}</Zelle>
                <Zelle className="w-full max-w-0">
                  <ZeilenLink href={`/postfach/gesendet/${m.id}`} className="block min-w-0 truncate">{m.betreff}</ZeilenLink>
                  <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-gedaempft">
                    <span className={stattSpalte("mails", "am")}>{formatiereZeitpunkt(m.am)} ·</span>
                    {MAIL_ART_TEXT[m.art]}
                    {m.anhaenge > 0 && (
                      <span className="inline-flex items-center gap-0.5">
                        <Paperclip className="size-3" aria-hidden />
                        {m.anhaenge} {m.anhaenge === 1 ? "Anhang" : "Anhänge"}
                      </span>
                    )}
                  </span>
                  <span className={cn(stattSpalte("mails", "an"), "block truncate text-xs text-gedaempft")}>an {m.an.join(", ") || "–"}</span>
                  {!ohneBezug && m.bezug && <span className={cn(stattSpalte("mails", "bezug"), "block truncate text-xs text-gedaempft")}>{m.bezug.text}</span>}
                </Zelle>
                <Zelle className={cn(spalte("mails", "an"), "max-w-64 truncate text-gedaempft")} title={m.an.join(", ")}>{m.an.join(", ") || "–"}</Zelle>
                {!ohneBezug && <Zelle className={cn(spalte("mails", "bezug"), "max-w-72 truncate text-gedaempft")} title={m.bezug?.text}>{m.bezug?.text ?? "–"}</Zelle>}
                <Zelle className={cn(spalte("mails", "person"), "max-w-48 truncate text-gedaempft")}>{m.person ?? "–"}</Zelle>
                <Zelle className="whitespace-nowrap">
                  <Abzeichen ton={MAIL_TON[m.zustand]}>{MAIL_STAND[m.zustand]}</Abzeichen>
                </Zelle>
              </Zeile>
            ))}
          </TabellenRumpf>
        </Tabelle>
      )}
    </section>
  );
}
