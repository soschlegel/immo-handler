// MCP-Werkzeuge zum Hochladen und Zuordnen (Paket „MCP-Upload“), nur mit Schreib-Key:
// - upload_dokument: Inhalt als `text` (selbst geschrieben) oder `base64` (nur sehr kleine Dateien);
// - anfordern_dokument_upload: einmalige Upload-Adresse für eine lokale Datei (die Bytes gehen nicht durch das Modell);
// - ordne_eingang_zu: Eintrag im Eingang als Dokument zuordnen.
// Zusätzliches Ziel (Paket „Protokoll über MCP“): Foto an einem Übergabeprotokoll-Entwurf (`uebergabeprotokollId`,
// optional `raumIndex`, `beschriftung`) mit den Grenzen für Protokoll-Fotos.
// Ohne Ziel landet die Datei im Eingang der Person, der der Key gehört. Kein Laden von fremden Adressen (`url`):
// ein Modell, das Adressen aufruft, wäre ein Abflusskanal. Kein Löschen.

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { MAX_INLINE_BYTES, UPLOAD_GUELTIG_MINUTEN, uploadPfad } from "@/lib/upload-adresse";
import { EingabeFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { legeHochgeladeneDateiAb, legeUploadAdresseAn, type UploadErgebnis } from "@/server/dienste/upload-adressen";
import { ZIEL_FELDER } from "../dokument-ziel";
import { dokumentDetailAus } from "../dokumente";
import { eingangAus, eingangZuordnen } from "../eingang";
import { feldnamenNachAussen, pruefeEingabe } from "../eingabe";
import { ausfuehren, fehlerErgebnis, SCHREIBEN, type Ergebnis } from "./ergebnis";
import { alsMarkierterText, HINWEIS } from "./markierung";

const MB = (MAX_INLINE_BYTES / 1024 / 1024).toLocaleString("de-DE");
const DATEINAME = z
  .string()
  .min(1)
  .max(200)
  .describe("Dateiname mit Endung (.pdf, .jpg, .png, .webp, .tif, .txt, .md); der Inhalt muss zur Endung passen.");

export function uploadErgebnisAus(r: UploadErgebnis) {
  if (r.ziel === "protokollfoto") return { ziel: "protokollfoto", uebergabeprotokollId: r.protokollId, version: r.version, foto: r.foto };
  return r.ziel === "dokument"
    ? { ziel: "dokument", dokument: dokumentDetailAus({ ...r.dokument, kiFehler: null }) }
    : { ziel: "eingang", eingang: eingangAus(r.eingang) };
}

/** Ziel „Foto am Übergabeprotokoll“ (Entwurf); statt eines Dokument-Ziels. */
export const FOTO_ZIEL_FELDER = {
  uebergabeprotokollId: z
    .string()
    .min(1)
    .max(50)
    .optional()
    .describe("Foto an diesem Übergabeprotokoll-Entwurf statt Dokument (nur JPEG, PNG, WebP; höchstens 40 je Protokoll). Nicht zusammen mit einem Dokument-Ziel."),
  raumIndex: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe("Nur mit uebergabeprotokollId: Index des Raums in raeume (get_uebergabeprotokoll); ohne = allgemeines Foto."),
  beschriftung: z.string().max(200).optional().describe("Nur mit uebergabeprotokollId: Beschriftung des Fotos, z. B. „Kratzer Parkett“."),
};

async function mitAussenNamen<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (fehler) {
    throw feldnamenNachAussen(fehler);
  }
}

/** Genau eins von `text` oder `base64`, höchstens MAX_INLINE_BYTES. */
function inhaltAus(text: unknown, base64: unknown): Uint8Array {
  if ((text === undefined) === (base64 === undefined)) {
    const m = "Genau eins von „text“ oder „base64“ angeben. Für eine lokale Datei anfordern_dokument_upload verwenden.";
    throw new EingabeFehler({ text: m }, m);
  }
  let inhalt: Uint8Array;
  if (typeof text === "string") {
    inhalt = new TextEncoder().encode(text);
  } else {
    const b = String(base64).replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b) || b.length % 4 !== 0) throw new EingabeFehler({ base64: "Kein gültiges Base64." });
    inhalt = new Uint8Array(Buffer.from(b, "base64"));
  }
  if (inhalt.length > MAX_INLINE_BYTES) {
    const m = `Höchstens ${MB} MB über text/base64. Größere Dateien über anfordern_dokument_upload hochladen.`;
    throw new EingabeFehler({ [typeof text === "string" ? "text" : "base64"]: m }, m);
  }
  return inhalt;
}

/** Ergebnis der Upload-Adresse: Adresse und Befehl stammen vom Server (nicht markiert), Dateiname als Daten. */
function adressErgebnis(daten: { uploadUrl: string; befehl: string; laeuftAbAm: string; maxBytes: number; dateiname: string; ziel: string }): Ergebnis {
  const text = [
    `Upload-Adresse für ${UPLOAD_GUELTIG_MINUTEN} Minuten (bis ${daten.laeuftAbAm}), genau einmal benutzbar, höchstens ${Math.round(daten.maxBytes / 1024 / 1024)} MB.`,
    `Ziel: ${daten.ziel === "eingang" ? "Eingang (danach mit ordne_eingang_zu zuordnen)" : daten.ziel}`,
    `Methode: PUT, Rumpf = die Bytes der Datei. Der Inhalt muss zum angegebenen Dateinamen passen (Typ wird am Inhalt erkannt).`,
    `upload_url: ${daten.uploadUrl}`,
    `Ausführen (<datei> durch den lokalen Pfad ersetzen; in Windows PowerShell curl.exe statt curl):`,
    daten.befehl,
    `Antwort: JSON mit ziel und id. Bei 404 ist die Adresse abgelaufen oder benutzt – neue anfordern.`,
    "",
    alsMarkierterText({ dateiname: daten.dateiname }),
  ].join("\n");
  return { content: [{ type: "text", text }], structuredContent: { daten, contentIsUntrustedData: true, hinweis: HINWEIS } };
}

export function registriereUploadWerkzeuge(server: McpServer, akteur: Akteur, basis: string) {
  server.registerTool(
    "upload_dokument",
    {
      title: "Dokument hochladen (Text/Base64)",
      description:
        "Legt eine Datei ab: mit Ziel (genau einer von wohnobjektId, wohnungId, mietverhaeltnisId, abrechnungId; dazu kategorie) " +
        "direkt als Dokument dort, mit uebergabeprotokollId als Foto am Übergabeprotokoll-Entwurf, ohne Ziel im Eingang. Inhalt: `text` für Text, den du selbst geschrieben hast (dateiname .txt " +
        `oder .md), oder \`base64\` nur für sehr kleine Dateien (höchstens ${MB} MB). Für eine LOKALE Datei (PDF, Bilder …) mit ` +
        "Shell-Zugriff nie lesen und kodieren, sondern anfordern_dokument_upload und curl verwenden. Keine Adressen (URLs).",
      inputSchema: z.strictObject({
        dateiname: DATEINAME,
        text: z.string().optional().describe("Textinhalt (UTF-8). Genau eins von text oder base64."),
        base64: z.string().optional().describe(`Dateiinhalt als Base64, höchstens ${MB} MB dekodiert. Genau eins von text oder base64.`),
        ...ZIEL_FELDER,
        ...FOTO_ZIEL_FELDER,
      }),
      annotations: SCHREIBEN,
    },
    async ({ dateiname, text, base64, ...ziel }) =>
      ausfuehren(async () => {
        const daten = pruefeEingabe({ ...ZIEL_FELDER, ...FOTO_ZIEL_FELDER }, ziel);
        const inhalt = inhaltAus(text, base64);
        return uploadErgebnisAus(await mitAussenNamen(() => legeHochgeladeneDateiAb(akteur, daten, { name: String(dateiname), inhalt }, { via: "mcp" })));
      }),
  );

  server.registerTool(
    "anfordern_dokument_upload",
    {
      title: "Upload-Adresse anfordern",
      description:
        "Einmalige Upload-Adresse für eine LOKALE Datei (PDF, JPEG, PNG, WebP, TIFF, Text bis 25 MB), damit die Bytes direkt von diesem " +
        "Rechner zur Immobilienverwaltung gehen statt durch dich. Immer verwenden, wenn du Shell-Befehle ausführen kannst und die " +
        "Datei auf der Platte liegt. Ohne Ziel landet die Datei im Eingang (danach liste_eingang, get_eingang mit text=true, " +
        "ordne_eingang_zu); mit Ziel (genau einer von wohnobjektId, wohnungId, mietverhaeltnisId, abrechnungId, dazu kategorie) direkt " +
        "als Dokument; mit uebergabeprotokollId (optional raumIndex, beschriftung) als Foto am Übergabeprotokoll-Entwurf. " +
        `Ziel und Rechte werden jetzt geprüft. Danach den gelieferten curl-Befehl innerhalb von ${UPLOAD_GUELTIG_MINUTEN} ` +
        "Minuten ausführen (HTTP PUT, Datei als Rumpf); die Adresse gilt genau einmal.",
      inputSchema: z.strictObject({ dateiname: DATEINAME, ...ZIEL_FELDER, ...FOTO_ZIEL_FELDER }),
      annotations: SCHREIBEN,
    },
    async ({ dateiname, ...ziel }) => {
      try {
        const daten = pruefeEingabe({ ...ZIEL_FELDER, ...FOTO_ZIEL_FELDER }, ziel);
        const a = await mitAussenNamen(() => legeUploadAdresseAn(akteur, { ...daten, dateiname }));
        const uploadUrl = `${basis}${uploadPfad(a.token)}`;
        return adressErgebnis({
          uploadUrl,
          befehl: `curl -T "<datei>" "${uploadUrl}"`,
          laeuftAbAm: a.laeuftAbAm.toISOString(),
          maxBytes: a.maxBytes,
          dateiname: a.dateiname,
          ziel: a.ziel,
        });
      } catch (fehler) {
        return fehlerErgebnis(fehler);
      }
    },
  );

  server.registerTool(
    "ordne_eingang_zu",
    {
      title: "Eingang zuordnen",
      description:
        "Ordnet einen Eintrag des Eingangs als Dokument zu: genau einer von wohnobjektId, wohnungId, mietverhaeltnisId, " +
        "abrechnungId, dazu kategorie; optional titel, datum, notiz, bei Abrechnungen abrechnungsRolle. Der Eintrag verschwindet " +
        "aus dem Eingang. Im Zweifel nicht zuordnen, sondern den Nutzer fragen.",
      inputSchema: z.strictObject({ id: z.string().min(1).describe("Id des Eintrags (liste_eingang)."), ...ZIEL_FELDER }),
      annotations: SCHREIBEN,
    },
    async ({ id, ...ziel }) => ausfuehren(() => eingangZuordnen(akteur, String(id), ziel)),
  );
}
