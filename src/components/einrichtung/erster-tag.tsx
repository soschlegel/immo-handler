// Übersicht ohne Wohnobjekt (Paket „einstieg“): geführter Einstieg statt leerer Karten. Die Schritte führen nur zu den
// vorhandenen Seiten und Dialogen; dazu ein Link zur Kurzanleitung der Hilfe.

import { BookOpen, Building2 } from "lucide-react";
import Link from "next/link";
import type { Schritt } from "@/lib/einrichtung/erste-schritte";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { ErsteSchritteListe } from "./erste-schritte";

export interface ErsterTagDaten {
  schritte: Schritt[];
  naechster: Schritt | null;
  anlegen: "ja" | "ohne-eigentuemer" | "nur-lesen";
  eingeschraenkt: boolean;
}

export function ErsterTag({ daten }: { daten: ErsterTagDaten }) {
  if (daten.anlegen !== "ja") {
    return (
      <Karte data-erster-tag={daten.anlegen} className="max-w-2xl">
        <KarteKopf titel="Noch kein Wohnobjekt in Ihrer Sicht" />
        <div className="flex items-start gap-3 px-5 py-4 text-sm">
          <Building2 className="mt-0.5 size-5 shrink-0 text-gedaempft" aria-hidden />
          <div className="space-y-2">
            {daten.anlegen === "ohne-eigentuemer" ? (
              <p>
                Neue Wohnobjekte legen Personen an, die für einen Eigentümer handeln – sie gehören dann diesem Eigentümer.
                Bitten Sie einen Administrator, Ihren Zugang mit einem Eigentümer zu verknüpfen oder Ihnen ein Wohnobjekt
                freizugeben.
              </p>
            ) : (
              <p>
                Sie können lesen, aber nichts anlegen.{" "}
                {daten.eingeschraenkt
                  ? "Sobald ein Administrator Ihnen Wohnobjekte freigibt, erscheinen sie hier."
                  : "Sobald jemand mit Schreibrecht den Bestand erfasst, erscheint er hier."}
              </p>
            )}
            <p>
              <Link href="/hilfe#erste-schritte" className="font-medium text-akzent underline-offset-4 hover:underline">
                Erste Schritte in der Hilfe
              </Link>
            </p>
          </div>
        </div>
      </Karte>
    );
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Karte data-erster-tag="ja">
        <KarteKopf
          titel="Willkommen – so geht es los"
          beschreibung={
            daten.eingeschraenkt
              ? "In wenigen Schritten zum ersten Mietkonto. Neue Wohnobjekte gehören dem Eigentümer, für den Sie handeln."
              : "In wenigen Schritten zum ersten Mietkonto. Jeder Schritt führt zum passenden Knopf; danach geht es hier weiter."
          }
        />
        <div className="p-2 sm:p-3">
          <ErsteSchritteListe schritte={daten.schritte} naechster={daten.naechster} />
        </div>
      </Karte>
      <Karte className="self-start">
        <KarteKopf titel="Zum Nachlesen" />
        <div className="space-y-3 px-5 py-4 text-sm">
          <p>
            Wohnobjekt ist das Haus bzw. die Anlage, Einheit jede eigene Wohnung, jedes Haus und jeder Stellplatz darin,
            Mietverhältnis der Vertrag mit den Mietern einer Einheit.
          </p>
          <p className="flex flex-col gap-1.5">
            <Link href="/hilfe#erste-schritte" className="inline-flex items-center gap-1.5 font-medium text-akzent underline-offset-4 hover:underline">
              <BookOpen className="size-4" aria-hidden />
              Erste Schritte in der Hilfe
            </Link>
            <Link href="/hilfe#kurzanleitung" className="inline-flex items-center gap-1.5 font-medium text-akzent underline-offset-4 hover:underline">
              <BookOpen className="size-4" aria-hidden />
              Kurzanleitung
            </Link>
          </p>
        </div>
      </Karte>
    </div>
  );
}
