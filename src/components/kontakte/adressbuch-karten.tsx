"use client";

// Tabelle des Adressbuchs (Paket „kontakte“), am Handy als Karten. Im Browser gebaut aus schlanken Angaben (Paket „listen“, Muster
// `BuchungsTabelle`): Nummern, E-Mail und Orte stehen je Zeile zweimal da (schmal und breit) und lagen so viermal in der Seite.

import { Smartphone } from "lucide-react";
import { Abzeichen, type AbzeichenTon } from "@/components/ui/abzeichen";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { Verweis, ZeilenLink } from "@/components/ui/verweis";
import { ADRESS_ART_TEXT, ART_GRUPPEN, type AdressArt, type ArtGruppe } from "@/lib/kontakte/adressbuch";
import { telefonHref } from "@/lib/kontakte/telefon";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import type { TabellenAdresse } from "./adressbuch-zeile";

const TON: Record<ArtGruppe, AbzeichenTon> = { mieter: "akzent", interessenten: "neutral", angehoerige: "neutral", handwerker: "warnung", verwaltung: "neutral", sonstige: "neutral" };
const ton = (art: AdressArt) => TON[ART_GRUPPEN.find((g) => (g.arten as readonly AdressArt[]).includes(art))?.id ?? "sonstige"];
const STAND = { aktuell: { text: "aktuell", ton: "erfolg" }, frueher: { text: "früher", ton: "neutral" }, kuenftig: { text: "künftig", ton: "akzent" } } as const;

function Nummern({ e }: { e: TabellenAdresse }) {
  return (
    <>
      {e.telefon && <Verweis href={telefonHref(e.telefon)}>{e.telefon}</Verweis>}
      {e.mobil && (
        <Verweis symbol={Smartphone} href={telefonHref(e.mobil)}>
          {e.mobil}
        </Verweis>
      )}
    </>
  );
}

function EMail({ e }: { e: TabellenAdresse }) {
  return e.email ? <Verweis href={`mailto:${e.email}`}>{e.email}</Verweis> : null;
}

function Orte({ e }: { e: TabellenAdresse }) {
  return (
    <>
      {e.allgemein && <span className="block">allgemein{e.orte && ", dazu"}</span>}
      {e.orte?.map((o, i) => (
        <span key={i} className="block break-words">
          {o}
        </span>
      ))}
      {e.weitereOrte && (
        <span className="block">
          und {e.weitereOrte} {e.weitereOrte === 1 ? "weiterer Ort" : "weitere Orte"}
        </span>
      )}
    </>
  );
}

function AdressZeile({ e }: { e: TabellenAdresse }) {
  const stand = e.stand && STAND[e.stand];
  return (
    <Zeile>
      <Zelle className="align-top">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <ZeilenLink href={e.href}>{e.anzeige}</ZeilenLink>
          <Abzeichen ton={ton(e.art)}>{ADRESS_ART_TEXT[e.art]}</Abzeichen>
          {stand && <Abzeichen ton={stand.ton}>{stand.text}</Abzeichen>}
          {e.bevorzugt && <Abzeichen ton="erfolg">bevorzugt</Abzeichen>}
        </span>
        {e.unter && <span className="mt-0.5 block text-xs break-words text-gedaempft">{e.unter}</span>}
        <span className={`${stattSpalte("adressbuch", "ort")} mt-0.5 block text-xs text-gedaempft`}>
          <Orte e={e} />
        </span>
        <span className={`${stattSpalte("adressbuch", "telefon")} mt-1 flex flex-wrap gap-x-4 gap-y-1`}>
          <Nummern e={e} />
        </span>
        <span className={`${stattSpalte("adressbuch", "email")} mt-1 flex`}>
          <EMail e={e} />
        </span>
      </Zelle>
      <Zelle className={`${spalte("adressbuch", "telefon")} align-top whitespace-nowrap`}>
        <span className="flex flex-col items-start">{e.telefon || e.mobil ? <Nummern e={e} /> : <span className="text-gedaempft">–</span>}</span>
      </Zelle>
      <Zelle className={`${spalte("adressbuch", "email")} align-top`}>{e.email ? <EMail e={e} /> : <span className="text-gedaempft">–</span>}</Zelle>
      <Zelle className={`${spalte("adressbuch", "ort")} align-top text-gedaempft`}>{e.allgemein || e.orte ? <Orte e={e} /> : "–"}</Zelle>
    </Zeile>
  );
}

/** Eine Zeile je Person oder Firma; der Name führt zum Ursprung, dort wird gepflegt. */
export function AdressbuchKarten({ eintraege }: { eintraege: TabellenAdresse[] }) {
  return (
    <Tabelle karten className="karten-spaet" data-testid="adressbuch">
      <TabellenKopf>
        <tr>
          <KopfZelle>Name</KopfZelle>
          <KopfZelle className={spalte("adressbuch", "telefon")}>Telefon</KopfZelle>
          <KopfZelle className={spalte("adressbuch", "email")}>E-Mail</KopfZelle>
          <KopfZelle className={spalte("adressbuch", "ort")}>Ort</KopfZelle>
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {eintraege.map((e) => (
          <AdressZeile key={e.schluessel} e={e} />
        ))}
      </TabellenRumpf>
    </Tabelle>
  );
}
