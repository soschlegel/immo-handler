// Arten „wissensartikel“ (nur lesen) und „wissensnotizen“ für REST und MCP (Paket „wissen“). Nur Eingabe und Ausgabe; Rechte und Regeln
// stehen in src/server/dienste/wissen.ts. Notizen löschen geht nur in der Web-Oberfläche.

import { z } from "zod";
import { alsText } from "@/lib/wissen/text";
import { WISSEN_HINWEIS, WISSEN_THEMEN, type WissenArtikel } from "@/lib/wissen/typ";
import { artikelHref, findeArtikel, notizHref } from "@/lib/wissen/wissen";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { aendereWissenNotiz, holeWissenArtikel, holeWissenNotiz, legeWissenNotizAn, listeWissenArtikel, listeWissenNotizen, type WissenNotizAnsicht } from "@/server/dienste/wissen";
import type { Art } from "./arten";
import { ergaenze, pruefeEingabe, type Felder } from "./eingabe";
import { datum, kopf, mitAussenNamen, tag, text, verlangeBaseVersion } from "./gemeinsam";
import { seiteAusDienst, seiteAusListe } from "./seiten";

const artikelKurz = (a: WissenArtikel) => ({ id: a.id, thema: a.thema, titel: a.titel, kurz: a.kurz, stand: a.stand, link: artikelHref(a.id) });

export const wissensartikel: Art = {
  name: "wissensartikel",
  einzahl: "wissensartikel",
  bezeichnung: "Wissen: mitgelieferter Fachartikel fürs Vermieten mit Stand und Quellen",
  filter: [{ name: "thema", typ: "text", beschreibung: `Nur dieses Thema: ${WISSEN_THEMEN.map((t) => `${t.id} (${t.titel})`).join(", ")}.` }],
  blaettern: true,
  liste: async (a, f) => seiteAusListe(f, "Artikeln", await listeWissenArtikel(a, { thema: typeof f.thema === "string" ? f.thema : undefined }), artikelKurz),
  hole: async (a, id) => {
    const artikel = await holeWissenArtikel(a, id);
    const notizen = await listeWissenNotizen(a, { artikelId: id });
    return {
      ...artikelKurz(artikel),
      hinweis: WISSEN_HINWEIS,
      text: alsText(artikel),
      quellen: artikel.quellen,
      notizen: notizen.map((n) => ({ id: n.id, titel: n.titel, pruefenAm: tag(n.pruefenAm) })),
    };
  },
};

const NOTIZ_FELDER: Felder = {
  artikelId: text().describe("Id eines Artikels (liste_wissensartikel); null = ohne Artikel („Sonstiges“)."),
  titel: z.string({ error: "Bitte einen Titel angeben." }).describe("Titel, höchstens 200 Zeichen."),
  text: z.string({ error: "Bitte einen Text angeben." }).describe("Reiner Text mit Zeilenumbrüchen; Zeilen mit „- “ werden Listen, http(s)-Adressen Links. Quelle und Stand örtlicher Werte mit nennen."),
  pruefenAm: datum().describe("Gilt bis bzw. prüfen am (JJJJ-MM-TT); danach zeigt die App einen Hinweis am Artikel."),
};
const AENDERN_FELDER: Felder = {
  ...NOTIZ_FELDER,
  titel: z.string({ error: "Bitte einen Titel angeben." }).optional().describe("Titel, höchstens 200 Zeichen."),
  text: z.string({ error: "Bitte einen Text angeben." }).optional().describe("Reiner Text; ersetzt den bisherigen ganz."),
};

const notizAus = (n: WissenNotizAnsicht) => ({
  ...kopf(n),
  artikelId: n.artikelId,
  artikelTitel: findeArtikel(n.artikelId)?.titel ?? null,
  titel: n.titel,
  text: n.text,
  pruefenAm: tag(n.pruefenAm),
  link: notizHref(n),
});

export const wissensnotizen: Art = {
  name: "wissensnotizen",
  einzahl: "wissensnotiz",
  bezeichnung: "Wissen: eigene Notiz des Betreibers zu einem Artikel oder ohne Artikel",
  filter: [
    { name: "artikel", typ: "text", beschreibung: "Nur Notizen dieses Artikels (Id)." },
    { name: "sonstige", typ: "boolean", beschreibung: "true: nur Notizen ohne (vorhandenen) Artikel." },
  ],
  anlegenFelder: NOTIZ_FELDER,
  aendernFelder: AENDERN_FELDER,
  blaettern: true,
  hinweisSchreiben:
    "Nur auf Wunsch des Nutzers und nur mit belegten Angaben (Quelle und Stand in den Text). Alle Personen der Verwaltung lesen Notizen; keine Angaben zu einzelnen Mietern eintragen. Schreiben nur mit uneingeschränktem Zugriff; Löschen nur in der Web-Oberfläche.",
  liste: (a, f) => seiteAusDienst(f, "Notizen", (b) => listeWissenNotizen(a, { artikelId: typeof f.artikel === "string" ? f.artikel : undefined, sonstige: f.sonstige === true }, b), notizAus),
  hole: async (a, id) => notizAus(await holeWissenNotiz(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    return notizAus(await mitAussenNamen(() => legeWissenNotizAn(a, pruefeEingabe(NOTIZ_FELDER, eingabe))));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(AENDERN_FELDER, eingabe);
    const alles = ergaenze(AENDERN_FELDER, notizAus(await holeWissenNotiz(a, id)), daten);
    return notizAus(await mitAussenNamen(() => aendereWissenNotiz(a, id, baseVersion, alles)));
  },
};
