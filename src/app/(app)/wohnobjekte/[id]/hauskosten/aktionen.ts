"use server";

// Server Actions der Hauskosten (Paket „nebenkosten“). Ein Posten wird einzeln bearbeitet; die Aktion liest die
// gespeicherte Liste und ruft `aendereHauskosten` mit der geänderten Liste (Rechte und Version prüft der Dienst).

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { datumZuEingabe } from "@/lib/datum";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import type { Akteur } from "@/server/access/regeln";
import {
  aendereHauskosten,
  erzeugeAbrechnungenAusHauskosten,
  hauskostenAusFormular,
  holeHauskosten,
  legeHauskostenAn,
  loescheHauskosten,
  uebernimmHauskostenBuchungen,
} from "@/server/dienste/hauskosten";
import { entscheideHauspostenStichtag } from "@/server/dienste/stichtage";

/** Paket „stichtage“: Betrag eines Postens trotz gesetzlichen Stichtags als umlagefähig bestätigen bzw. das zurücknehmen. */
export async function entscheideHauspostenStichtagAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entscheideHauspostenStichtag(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function legeHauskostenAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeHauskostenAn(akteur, text(daten, "wohnobjektId"), formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnobjekte/${a.wert.wohnobjektId}/hauskosten?jahr=${a.wert.jahr}`);
}

/** Gespeicherte Posten in der Form der Dienst-Eingabe (Beträge als Cent-Zahlen). */
async function gespeichertePosten(akteur: Akteur, id: string) {
  const h = await holeHauskosten(akteur, id);
  return {
    h,
    posten: h.posten.map((p) => ({
      id: p.id,
      kostenart: p.kostenart,
      bezeichnung: p.bezeichnung,
      betrag: p.betragCent,
      umlageschluessel: p.umlageschluessel,
      zaehlerArt: p.zaehlerArt,
      einzelbetraege: (p.einzelbetraege as Record<string, number> | null) ?? null,
      einheitIds: p.einheitIds,
      buchungId: p.buchungId,
      steuerermaessigung: p.steuerermaessigung,
      lohnanteil: p.lohnanteilCent,
      ausnahmeBegruendung: p.ausnahmeBegruendung,
    })),
  };
}

/** Der Dialog zeigt einen Posten, der Dienst nennt Felder je Zeile der Liste („posten.2.betrag“ → „betrag“). */
function feldnamenDesDialogs(e: AktionsErgebnis): AktionsErgebnis {
  if (e.status !== "fehler" || !e.feldFehler) return e;
  return { ...e, feldFehler: Object.fromEntries(Object.entries(e.feldFehler).map(([k, w]) => [k.replace(/^posten\.\d+\./, ""), w])) };
}

export async function setzeHauspostenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const aus = ergebnis(
    await fuehreAus(async (akteur) => {
      const id = text(daten, "id");
      const postenId = text(daten, "postenId");
      const { h, posten } = await gespeichertePosten(akteur, id);
      const eingabe = formularDaten(daten);
      const neu = (hauskostenAusFormular({ posten: [eingabe] }).posten as Record<string, unknown>[])[0];
      const alt = posten.find((p) => p.id === postenId);
      const zeile = { ...(alt ?? {}), ...neu, id: alt?.id ?? null, einheitIds: (neu.einheitIds as string[] | undefined) ?? [], einzelbetraege: neu.einzelbetraege ?? null };
      const liste = alt ? posten.map((p) => (p.id === postenId ? zeile : p)) : [...posten, zeile];
      return aendereHauskosten(akteur, id, text(daten, "baseVersion"), { jahr: h.jahr, zeitraumVon: datumZuEingabe(h.zeitraumVon), zeitraumBis: datumZuEingabe(h.zeitraumBis), notiz: h.notiz, posten: liste });
    }),
  );
  return feldnamenDesDialogs(aus);
}

/** Paket „kuendigung“: nur die Begründung einer Ausnahme ändern, auch an einem festen Posten (löschen lehnt der Dienst ab). */
export async function setzeAusnahmeBegruendungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const aus = ergebnis(
    await fuehreAus(async (akteur) => {
      const id = text(daten, "id");
      const { h, posten } = await gespeichertePosten(akteur, id);
      const ausnahmeBegruendung = text(daten, "ausnahmeBegruendung");
      return aendereHauskosten(akteur, id, text(daten, "baseVersion"), {
        jahr: h.jahr,
        zeitraumVon: datumZuEingabe(h.zeitraumVon),
        zeitraumBis: datumZuEingabe(h.zeitraumBis),
        notiz: h.notiz,
        posten: posten.map((p) => (p.id === text(daten, "postenId") ? { ...p, ausnahmeBegruendung } : p)),
      });
    }),
  );
  return feldnamenDesDialogs(aus);
}

export async function entferneHauspostenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus(async (akteur) => {
      const hid = text(daten, "hauskostenId");
      const { h, posten } = await gespeichertePosten(akteur, hid);
      return aendereHauskosten(akteur, hid, text(daten, "baseVersion"), {
        jahr: h.jahr,
        zeitraumVon: datumZuEingabe(h.zeitraumVon),
        zeitraumBis: datumZuEingabe(h.zeitraumBis),
        notiz: h.notiz,
        posten: posten.filter((p) => p.id !== text(daten, "id")),
      });
    }),
  );
}

export async function uebernimmHauskostenBuchungenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => uebernimmHauskostenBuchungen(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function erzeugeAbrechnungenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => erzeugeAbrechnungenAusHauskosten(akteur, text(daten, "id"))));
}

export async function loescheHauskostenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheHauskosten(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnobjekte/${a.wert.wohnobjektId}/hauskosten`);
}
