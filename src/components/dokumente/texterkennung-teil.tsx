// Stand der Texterkennung an einem Dokument (Paket „ocr“): Herkunft des Texts, Status, Fehler, Seiten und der
// Knopf „Texterkennung (erneut) starten“ (ab EDITOR, nur wenn auf dem Server verfügbar).

import { starteTexterkennungAktion } from "@/app/(app)/dokumente/aktionen";
import { Abzeichen, type AbzeichenTon } from "@/components/ui/abzeichen";
import {
  HINWEIS_TEXTERKENNUNG,
  OCR_STATUS_TEXT,
  seitenText,
  texterkennungMoeglich,
  texterkennungStartbar,
  type TexterkennungStatus,
} from "@/lib/texterkennung";
import { TexterkennungKnopf } from "./texterkennung-knopf";

const TON: Record<TexterkennungStatus, AbzeichenTon> = {
  KEINE: "neutral",
  AUSSTEHEND: "akzent",
  LAEUFT: "akzent",
  FERTIG: "erfolg",
  FEHLER: "fehler",
  NICHT_VERFUEGBAR: "warnung",
};

export interface TexterkennungDokument {
  id: string;
  mimeTyp: string;
  kategorie: string;
  text: string | null;
  textQuelle: "AUSZUG" | "TEXTERKENNUNG" | null;
  ocrStatus: TexterkennungStatus;
  ocrSeiten: number | null;
  ocrSeitenGesamt: number | null;
  ocrFehler: string | null;
}

/** Abzeichen für die Kopfzeile „Ausgelesener Text“. */
export function TextQuelleAbzeichen({ d }: { d: TexterkennungDokument }) {
  if (d.textQuelle === "TEXTERKENNUNG") return <Abzeichen ton="warnung">per Texterkennung</Abzeichen>;
  if (d.ocrStatus === "KEINE") return null;
  return <Abzeichen ton={TON[d.ocrStatus]}>{OCR_STATUS_TEXT[d.ocrStatus]}</Abzeichen>;
}

export function TexterkennungTeil({ d, schreiben, verfuegbar }: { d: TexterkennungDokument; schreiben: boolean; verfuegbar: boolean }) {
  const moeglich = texterkennungMoeglich(d.mimeTyp, d.kategorie);
  if (!moeglich && d.ocrStatus === "KEINE") return null;
  const hatTextebene = d.textQuelle === "AUSZUG" && !!d.text?.trim() && d.ocrStatus === "KEINE";
  const seiten = seitenText(d.ocrSeiten, d.ocrSeitenGesamt);
  const knopf = schreiben && verfuegbar && moeglich && !hatTextebene && texterkennungStartbar(d.ocrStatus);
  const zeilen: string[] = [];
  if (d.textQuelle === "TEXTERKENNUNG") zeilen.push(HINWEIS_TEXTERKENNUNG);
  if (d.ocrStatus === "FERTIG" && d.textQuelle !== "TEXTERKENNUNG") zeilen.push("Die Texterkennung hat keinen lesbaren Text gefunden.");
  if (d.ocrStatus === "AUSSTEHEND" || d.ocrStatus === "LAEUFT") zeilen.push("Die Texterkennung läuft im Hintergrund. Seite später neu laden.");
  if (d.ocrStatus === "FERTIG" && seiten) zeilen.push(`Erkannt: ${seiten}.`);
  if (hatTextebene && zeilen.length === 0) return null;
  return (
    <div className="mb-4 flex flex-col gap-2 rounded-lg border border-rand bg-flaeche-2/40 px-3.5 py-3 text-sm">
      {zeilen.map((z) => (
        <p key={z} className="text-gedaempft">
          {z}
        </p>
      ))}
      {d.ocrFehler && (d.ocrStatus === "FEHLER" || d.ocrStatus === "NICHT_VERFUEGBAR" || d.ocrStatus === "FERTIG") && (
        <p role={d.ocrStatus === "FEHLER" ? "alert" : undefined} className={d.ocrStatus === "FEHLER" ? "text-xs font-medium text-fehler" : "text-xs text-gedaempft"}>
          {d.ocrFehler}
        </p>
      )}
      {knopf && <TexterkennungKnopf aktion={starteTexterkennungAktion} id={d.id} erneut={d.ocrStatus !== "KEINE" && d.ocrStatus !== "NICHT_VERFUEGBAR"} />}
      {!verfuegbar && moeglich && !hatTextebene && d.ocrStatus !== "FERTIG" && (
        <p className="text-xs text-gedaempft">Die Texterkennung ist auf diesem Server nicht verfügbar.</p>
      )}
    </div>
  );
}
