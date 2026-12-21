// Karten „Wer sieht dieses Objekt“ (Wohnobjekt) und „Personen mit Zugang“ (Eigentümer), nur für ADMIN (Paket „zugang“).

import Link from "next/link";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteKopf } from "@/components/ui/karte";
import { SICHT_TEXT } from "@/lib/zugang";
import { darfVerwalten, istRolle, ROLLEN_BEZEICHNUNG, type Akteur } from "@/server/access/regeln";
import { personenMitZugriff, zugaengeDesEigentuemers } from "@/server/dienste/zugang";

const rolle = (r: string) => (istRolle(r) ? ROLLEN_BEZEICHNUNG[r] : r);

export async function WerSiehtKarte({ akteur, wohnobjektId }: { akteur: Akteur; wohnobjektId: string }) {
  if (!darfVerwalten(akteur)) return null;
  const wer = await personenMitZugriff(akteur, wohnobjektId);
  return (
    <Karte>
      <KarteKopf titel="Wer sieht dieses Objekt" beschreibung="Personen mit Zugriff auf alles und mit eingeschränkter Sicht." />
      <ul className="divide-y divide-rand text-sm">
        {wer.eingeschraenkt.map((p) => (
          <li key={p.email} className="flex items-center justify-between gap-3 px-5 py-2.5">
            <span className="min-w-0 truncate">{p.email}</span>
            <Abzeichen ton={p.art === "eigen" ? "akzent" : "neutral"}>{SICHT_TEXT[p.art]}</Abzeichen>
          </li>
        ))}
        <li className="px-5 py-2.5 text-gedaempft">
          Alles sehen: {wer.alles.map((p) => `${p.email} (${rolle(p.rolle)})`).join(", ") || "niemand"}
        </li>
      </ul>
    </Karte>
  );
}

export async function ZugaengeKarte({ akteur, eigentuemerId }: { akteur: Akteur; eigentuemerId: string }) {
  if (!darfVerwalten(akteur)) return null;
  const zugaenge = await zugaengeDesEigentuemers(akteur, eigentuemerId);
  return (
    <Karte className="self-start">
      <KarteKopf titel="Personen mit Zugang" beschreibung="Handeln für diesen Eigentümer (eingeschränkte Sicht). Pflege unter Einstellungen › Zugang." />
      {zugaenge.length === 0 ? (
        <p className="px-5 py-3 text-sm text-gedaempft">Niemand.</p>
      ) : (
        <ul className="divide-y divide-rand text-sm">
          {zugaenge.map((z) => (
            <li key={z.id}>
              <Link href={`/einstellungen/zugang/${z.id}`} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-flaeche-2/50">
                <span className="min-w-0 truncate">{z.email}</span>
                <span className="flex shrink-0 gap-1">
                  <Abzeichen>{rolle(z.rolle)}</Abzeichen>
                  {!z.eingeschraenkt && <Abzeichen ton="warnung">Zugriff: alles</Abzeichen>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Karte>
  );
}
