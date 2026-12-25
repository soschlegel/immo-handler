import { Mail, Phone, Smartphone } from "lucide-react";
import Link from "next/link";
import { Abzeichen, type AbzeichenTon } from "@/components/ui/abzeichen";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { ADRESS_ART_TEXT, ART_GRUPPEN, type AdressArt, type ArtGruppe } from "@/lib/kontakte/adressbuch";
import { gewerkeText } from "@/lib/kontakte/gewerk";
import { telefonHref } from "@/lib/kontakte/telefon";
import { spalte, stattSpalte } from "@/lib/tabellen-spalten";
import type { AdressbuchSeite } from "@/server/dienste/adressbuch";

type Eintrag = AdressbuchSeite["eintraege"][number];

const TON: Record<ArtGruppe, AbzeichenTon> = { mieter: "akzent", interessenten: "neutral", angehoerige: "neutral", handwerker: "warnung", verwaltung: "neutral", sonstige: "neutral" };
const ton = (art: AdressArt) => TON[ART_GRUPPEN.find((g) => (g.arten as readonly AdressArt[]).includes(art))?.id ?? "sonstige"];
const STAND = { aktuell: { text: "aktuell", ton: "erfolg" }, frueher: { text: "früher", ton: "neutral" }, kuenftig: { text: "künftig", ton: "akzent" } } as const;

const LINK = "inline-flex min-h-6 min-w-0 items-center gap-1.5 hover:text-akzent";
/** Höchstens so viele Orte je Zeile; der Rest steht am Ursprung. */
const MAX_ORTE = 3;

function Nummern({ e }: { e: Eintrag }) {
  return (
    <>
      {e.telefon && (
        <a href={telefonHref(e.telefon)} className={LINK}>
          <Phone className="size-3.5 shrink-0" aria-hidden />
          {e.telefon}
        </a>
      )}
      {e.mobil && (
        <a href={telefonHref(e.mobil)} className={LINK}>
          <Smartphone className="size-3.5 shrink-0" aria-hidden />
          {e.mobil}
        </a>
      )}
    </>
  );
}

function EMail({ e }: { e: Eintrag }) {
  if (!e.email) return null;
  return (
    <a href={`mailto:${e.email}`} className={LINK}>
      <Mail className="size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 break-all">{e.email}</span>
    </a>
  );
}

function Orte({ e }: { e: Eintrag }) {
  const mehr = e.orte.length - MAX_ORTE;
  return (
    <>
      {e.allgemein && <span className="block">allgemein{e.orte.length > 0 && ", dazu"}</span>}
      {e.orte.slice(0, MAX_ORTE).map((o, i) => (
        <span key={i} className="block break-words">
          {o.href ? (
            <Link href={o.href} className="underline-offset-4 hover:underline">
              {o.text}
            </Link>
          ) : (
            o.text
          )}
        </span>
      ))}
      {mehr > 0 && (
        <Link href={e.href} className="underline-offset-4 hover:underline">
          und {mehr} {mehr === 1 ? "weiterer Ort" : "weitere Orte"}
        </Link>
      )}
    </>
  );
}

/** Eine Zeile je Person oder Firma; der Name führt zum Ursprung, dort wird gepflegt. */
export function AdressbuchTabelle({ eintraege }: { eintraege: Eintrag[] }) {
  return (
    <Tabelle karten data-testid="adressbuch">
      <TabellenKopf>
        <tr>
          <KopfZelle>Name</KopfZelle>
          <KopfZelle className={spalte("adressbuch", "telefon")}>Telefon</KopfZelle>
          <KopfZelle className={spalte("adressbuch", "email")}>E-Mail</KopfZelle>
          <KopfZelle className={spalte("adressbuch", "ort")}>Ort</KopfZelle>
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {eintraege.map((e) => {
          const stand = e.stand && STAND[e.stand];
          const unter = [e.name ? e.firma : null, e.bezeichnung, gewerkeText(e.gewerke)].filter(Boolean).join(" · ");
          return (
            <Zeile key={e.schluessel}>
              <Zelle className="align-top">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link href={e.href} className="font-medium break-words underline-offset-4 hover:text-akzent hover:underline">
                    {e.anzeige}
                  </Link>
                  <Abzeichen ton={ton(e.art)}>{ADRESS_ART_TEXT[e.art]}</Abzeichen>
                  {stand && <Abzeichen ton={stand.ton}>{stand.text}</Abzeichen>}
                  {e.bevorzugt && <Abzeichen ton="erfolg">bevorzugt</Abzeichen>}
                </span>
                {unter && <span className="mt-0.5 block text-xs break-words text-gedaempft">{unter}</span>}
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
              <Zelle className={`${spalte("adressbuch", "ort")} align-top text-gedaempft`}>{e.allgemein || e.orte.length ? <Orte e={e} /> : "–"}</Zelle>
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}
