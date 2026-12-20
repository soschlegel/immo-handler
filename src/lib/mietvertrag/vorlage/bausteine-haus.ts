// Mustertext der App, Teil 3 (Vorlage 1.1): Regelungen nur für ein vermietetes Haus – Garten, Zugänge und
// Winterdienst, Schornsteinfeger und Wartung. Eigenständig formuliert und bewusst zurückhaltend: Jede Pflicht gilt
// nur, wenn sie im Formular gewählt ist („keine Regelung“ = nichts im Vertrag, es gilt das Gesetz). Übernimmt der
// Mieter eine Arbeit selbst, werden dafür keine Kosten als Betriebskosten umgelegt.

import { verweis, type Absatz, type Baustein, type Kontext } from "../vertrag";

const GARTEN_VORGABE =
  "Rasen mähen, Beete, Wege und Flächen von Unkraut und Laub freihalten, Hecken und Sträucher in üblichem Umfang schneiden";

function garten(k: Kontext): Absatz | null {
  const h = k.a.haus;
  if (h.garten === "MIETER") {
    const umfang = h.gartenText.trim().replace(/[.\s]+$/, "") || GARTEN_VORGABE;
    return {
      text:
        `Der Mieter pflegt den mitvermieteten Garten in einfacher, ortsüblicher Weise: ${umfang}. Arbeiten, die besondere ` +
        "Fachkunde, Geräte oder eine Genehmigung erfordern, etwa das Fällen oder starke Zurückschneiden von Bäumen, bleiben " +
        "Sache des Vermieters. Wesentlich umgestalten darf der Mieter den Garten nur mit Zustimmung des Vermieters. Für die " +
        "Gartenpflege werden insoweit keine Kosten als Betriebskosten umgelegt.",
    };
  }
  if (h.garten === "VERMIETER") {
    return {
      text:
        "Die Pflege des Gartens übernimmt der Vermieter oder ein von ihm beauftragter Dienst. Die Kosten gehören zu den " +
        `Betriebskosten (§ 2 Nr. 10 BetrKV, ${verweis("betriebskosten")}). Der Mieter darf den Garten seiner Bestimmung entsprechend nutzen.`,
    };
  }
  return null;
}

function wege(k: Kontext): Absatz | null {
  const h = k.a.haus;
  if (h.wege === "MIETER") {
    return {
      text:
        "Der Mieter übernimmt die Reinigung und den Winterdienst (Schnee räumen, bei Glätte streuen) auf den Zugängen und der " +
        "Zufahrt des Grundstücks und, soweit die Gemeinde diese Pflichten den Anliegern übertragen hat, auf dem Gehweg vor dem " +
        "Grundstück, jeweils im Umfang der örtlichen Satzung. Ist er verhindert, etwa durch Urlaub oder Krankheit, sorgt er für " +
        "eine Vertretung. Für diese Arbeiten werden insoweit keine Kosten als Betriebskosten umgelegt.",
    };
  }
  if (h.wege === "VERMIETER") {
    return {
      text:
        "Die Reinigung und den Winterdienst auf den Zugängen, der Zufahrt und, soweit vorgeschrieben, auf dem Gehweg vor dem " +
        "Grundstück übernimmt der Vermieter oder ein von ihm beauftragter Dienst. Die Kosten gehören zu den Betriebskosten, " +
        `soweit die Betriebskostenverordnung sie erfasst (${verweis("betriebskosten")}).`,
    };
  }
  return null;
}

function wartung(k: Kontext): Absatz | null {
  const h = k.a.haus;
  if (h.wartung === "MIETER") {
    return {
      text:
        "Der Mieter beauftragt die vorgeschriebenen Messungen und Kehrarbeiten des Schornsteinfegers sowie die regelmäßige " +
        "Wartung der Heizungs- und Warmwasseranlage selbst bei einem Fachbetrieb und trägt die Kosten unmittelbar; sie werden " +
        "dann nicht als Betriebskosten abgerechnet. Auf Verlangen weist er die Arbeiten nach. Reparaturen und der Austausch von " +
        "Teilen, die über die Wartung hinausgehen, bleiben Sache des Vermieters; eine Vereinbarung über Kleinreparaturen bleibt unberührt.",
    };
  }
  if (h.wartung === "VERMIETER") {
    return {
      text:
        "Die vorgeschriebenen Messungen und Kehrarbeiten des Schornsteinfegers sowie die regelmäßige Wartung der Heizungs- und " +
        `Warmwasseranlage veranlasst der Vermieter. Der Mieter ermöglicht nach rechtzeitiger Ankündigung den Zugang (${verweis("betreten")}). ` +
        `Die Kosten gehören zu den Betriebskosten, soweit die Betriebskostenverordnung sie erfasst (${verweis("betriebskosten")}).`,
    };
  }
  return null;
}

/** Nur bei einem Haus und nur, wenn mindestens eine Regelung gewählt ist. */
export function hausUndGrundstueck(k: Kontext): Baustein | null {
  if (!k.haus) return null;
  const absaetze = [garten(k), wege(k), wartung(k)].filter((a): a is Absatz => a !== null);
  if (absaetze.length === 0) return null;
  return { id: "haus", titel: "Garten, Wege und Wartung", absaetze };
}
