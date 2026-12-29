// Mustertext der App, Teil 2: Kaution, Zustand, Reparaturen, Nutzung, Rückgabe, weitere Regelungen, Schluss.
// Zurückhaltend formuliert; wo das Gesetz eine ausgewogene Regel hat, gilt sie, und der Text sagt das.

import { formatiereDatum } from "@/lib/datum";
import { freitextAbsaetze, verweis, type Absatz, type Baustein, type Kontext } from "../vertrag";

export function kaution(k: Kontext): Baustein | null {
  if (!k.a.kaution.betrag.trim()) return null;
  const art = k.a.kaution.art;
  const absaetze: Absatz[] = [{ text: `Der Mieter leistet eine Mietsicherheit (Kaution) von ${k.euro(k.w.kaution, "Kaution")}.` }];
  if (art === "BUERGSCHAFT") {
    absaetze.push({
      text:
        "Die Sicherheit wird durch die unbefristete, selbstschuldnerische Bürgschaft eines Kreditinstituts mit Sitz in der " +
        "Europäischen Union erbracht, die der Mieter dem Vermieter zu Beginn des Mietverhältnisses übergibt.",
    });
  } else {
    absaetze.push({
      text:
        (art === "SPARBUCH"
          ? "Die Sicherheit wird auf einem Sparkonto auf den Namen des Mieters angelegt, dessen Guthaben der Mieter an den Vermieter verpfändet. "
          : "Die Sicherheit wird als Geldbetrag geleistet, bar oder durch Überweisung. ") +
        "Der Mieter darf sie in drei gleichen monatlichen Teilzahlungen erbringen; die erste ist zu Beginn des Mietverhältnisses " +
        "fällig, die weiteren mit den beiden folgenden Mietzahlungen (§ 551 Abs. 2 BGB).",
    });
    if (art === "BAR") {
      absaetze.push({
        text:
          "Der Vermieter legt den Betrag getrennt von seinem Vermögen bei einem Kreditinstitut zu dem für Spareinlagen mit " +
          "dreimonatiger Kündigungsfrist üblichen Zinssatz an. Die Erträge stehen dem Mieter zu und erhöhen die Sicherheit (§ 551 Abs. 3 BGB).",
      });
    }
  }
  absaetze.push({
    text:
      "Nach dem Ende des Mietverhältnisses und der Rückgabe der Mietsache gibt der Vermieter die Sicherheit samt Erträgen " +
      "zurück, soweit ihm keine Ansprüche aus dem Mietverhältnis zustehen. Für eine noch ausstehende Betriebskostenabrechnung " +
      "darf er einen angemessenen Teil bis zur Abrechnung zurückbehalten.",
  });
  return { id: "kaution", titel: "Mietsicherheit", absaetze };
}

export function zustand(k: Kontext): Baustein {
  const z = k.a.zustand;
  const text =
    z.art === "RENOVIERT"
      ? `Der Vermieter übergibt ${k.einheit} renoviert.`
      : z.art === "UNRENOVIERT"
        ? `Der Vermieter übergibt ${k.einheit} unrenoviert in dem Zustand, in dem der Mieter ${k.haus ? "es" : "sie"} besichtigt hat.`
        : z.art === "BESCHREIBUNG"
          ? `Zum Zustand ${k.haus ? "des Hauses" : "der Wohnung"} bei Übergabe: ${k.t(z.beschreibung, "Beschreibung des Zustands")}`
          : k.t(null, "Zustand bei Übergabe");
  const absaetze: Absatz[] = [{ text }];
  if (z.protokoll) {
    absaetze.push({
      text:
        "Bei der Übergabe halten die Parteien den Zustand der Räume, die übergebenen Schlüssel und die Zählerstände gemeinsam " +
        "in einem Übergabeprotokoll fest. Das Protokoll ist Anlage zu diesem Vertrag.",
    });
  }
  absaetze.push({ text: "Rechte des Mieters wegen Mängeln, die bei Übergabe bestehen, bleiben unberührt." });
  return { id: "zustand", titel: "Zustand bei Übergabe", absaetze };
}

export function schoenheitsreparaturen(k: Kontext): Baustein {
  if (k.a.schoenheitsreparaturen === "MIETER") {
    return {
      id: "schoenheit",
      titel: "Schönheitsreparaturen",
      absaetze: [
        {
          text:
            `Da ${k.einheit} renoviert übergeben wird (${verweis("zustand")}), übernimmt der Mieter die laufenden Schönheitsreparaturen ` +
            "während der Mietzeit. Dazu gehören das Tapezieren oder Streichen der Wände und Decken, das Streichen der Heizkörper " +
            "und Heizrohre, der Innentüren sowie der Fenster und Außentüren von innen.",
        },
        {
          text:
            "Schönheitsreparaturen sind fällig, wenn der Zustand der Räume es nach dem Grad der Abnutzung erfordert. Feste Fristen " +
            "gelten nicht. Der Mieter darf die Arbeiten selbst fachgerecht ausführen.",
        },
        {
          text:
            "Eine Renovierung bei Auszug unabhängig vom Zustand schuldet der Mieter nicht, ebenso keine anteilige Zahlung für " +
            "noch nicht fällige Arbeiten.",
        },
      ],
    };
  }
  return {
    id: "schoenheit",
    titel: "Schönheitsreparaturen",
    absaetze: [
      {
        text:
          "Es gilt die gesetzliche Regelung: Schönheitsreparaturen sind Sache des Vermieters (§ 535 Abs. 1 Satz 2 BGB). Der Mieter " +
          `muss ${k.einheit} weder während der Mietzeit noch bei Auszug renovieren.` +
          " Für Schäden, die über die Abnutzung durch " +
          "vertragsgemäßen Gebrauch hinausgehen, haftet er nach den gesetzlichen Vorschriften (§ 538 BGB).",
      },
    ],
  };
}

export function kleinreparaturen(k: Kontext): Baustein | null {
  if (!k.a.kleinreparaturen.aktiv) return null;
  return {
    id: "kleinreparaturen",
    titel: "Kleinreparaturen",
    absaetze: [
      {
        text:
          "Der Mieter trägt die Kosten kleiner Instandhaltungen an Teilen der Mietsache, die seinem häufigen und unmittelbaren " +
          "Zugriff ausgesetzt sind: Installationsgegenstände für Elektrizität, Wasser und Gas, Heiz- und Kocheinrichtungen, " +
          "Fenster- und Türverschlüsse sowie Verschlussvorrichtungen von Fensterläden.",
      },
      {
        text:
          `Das gilt nur, wenn die Kosten im Einzelfall ${k.euro(k.w.kleinEinzel, "Grenze je Reparatur")} nicht übersteigen; ` +
          "liegen sie darüber, trägt der Vermieter sie vollständig. Im Kalenderjahr trägt der Mieter insgesamt höchstens " +
          `${k.euro(k.w.kleinJahr, "Jahresgrenze")}.`,
      },
      {
        text:
          "Der Mieter muss Reparaturen weder selbst ausführen noch beauftragen. Die Pflicht des Vermieters zur Instandhaltung und " +
          "die Haftung für Schäden, die er zu vertreten hat, bleiben unberührt.",
      },
    ],
  };
}

export function erhaltung(k: Kontext): Baustein {
  return {
    id: "erhaltung",
    titel: "Erhaltung, Mängel und Obhut",
    absaetze: [
      { text: "Der Vermieter erhält die Mietsache während der Mietzeit in einem zum vertragsgemäßen Gebrauch geeigneten Zustand (§ 535 Abs. 1 BGB)." },
      {
        text:
          "Zeigt sich ein Mangel oder ist eine Maßnahme zum Schutz der Mietsache vor einer unvorhergesehenen Gefahr nötig, " +
          "teilt der Mieter dies dem Vermieter unverzüglich mit (§ 536c BGB).",
      },
      {
        text:
          "Der Mieter geht mit der Mietsache und den gemeinsam genutzten Einrichtungen pfleglich um. Er lüftet und heizt die Räume " +
          "in zumutbarem Umfang so, dass keine Feuchtigkeitsschäden entstehen.",
      },
      {
        text:
          `${k.Einheit} ist mit Rauchwarnmeldern nach dem Recht des Landes ausgestattet. Der Mieter entfernt sie nicht, deckt sie ` +
          "nicht ab und meldet Störungen unverzüglich. Wer die Betriebsbereitschaft sicherstellt, richtet sich nach dem Landesrecht; " +
          "soweit es dem Vermieter die Wahl lässt, übernimmt der Vermieter die Wartung.",
      },
    ],
  };
}

/**
 * Vorlage 1.6 (Paket „belegung“): Belegung der Mietsache. Bewusst ohne feste Grenze je Zimmer und ohne eigene Rechtsfolge. § 540 und § 553 BGB
 * (übermäßige Belegung als Grund, die Erlaubnis zu versagen: § 553 Abs. 1 Satz 2) gelesen am 29.12.2026 auf gesetze-im-internet.de.
 */
function belegung(k: Kontext): Absatz {
  const n = k.w.personen;
  return {
    text:
      (n === null ? "" : `Zu Beginn des Mietverhältnisses wird die Mietsache von ${n === 1 ? "einer Person" : `${n} Personen`} bewohnt. `) +
      "Ziehen weitere Personen auf Dauer ein, teilt der Mieter dies dem Vermieter mit. Eine Überbelegung ist nicht gestattet. Sie liegt vor, " +
      "wenn die Zahl der Bewohner im Verhältnis zu Größe und Zuschnitt der Räume den vertragsgemäßen Gebrauch überschreitet. Das gesetzliche " +
      `Recht des Mieters, Ehegatten, Lebenspartner, Kinder und andere nahe Angehörige in ${k.einheit} aufzunehmen, und § 553 BGB bleiben unberührt.`,
  };
}

export function nutzung(k: Kontext): Baustein {
  return {
    id: "nutzung",
    titel: "Belegung, Untervermietung, Tierhaltung und bauliche Veränderungen",
    absaetze: [
      belegung(k),
      {
        text:
          "Der Mieter darf die Mietsache oder Teile davon Dritten nur mit Erlaubnis des Vermieters überlassen, insbesondere " +
          "untervermieten. Ein Anspruch auf Erlaubnis besteht nach § 553 BGB; verweigert der Vermieter sie, gilt § 540 Abs. 1 BGB.",
      },
      {
        text:
          "Kleintiere, die üblicherweise in Käfigen, Aquarien oder Terrarien gehalten werden, darf der Mieter ohne Zustimmung " +
          "halten, soweit Art und Zahl keine Störung der Nachbarn oder Schäden an der Mietsache erwarten lassen. Für andere Tiere, " +
          "etwa Hunde oder Katzen, braucht der Mieter die Zustimmung des Vermieters. Der Vermieter entscheidet im Einzelfall nach " +
          "Abwägung der Interessen aller Beteiligten.",
      },
      {
        text:
          "Bauliche Veränderungen, Ein- und Umbauten nimmt der Mieter nur mit vorheriger Zustimmung des Vermieters vor. Ansprüche " +
          "des Mieters nach § 554 BGB (etwa für Barrierereduzierung, das Laden elektrischer Fahrzeuge oder Einbruchschutz) bleiben unberührt.",
      },
    ],
  };
}

export function betreten(k: Kontext): Baustein {
  return {
    id: "betreten",
    titel: "Betreten der Mietsache",
    absaetze: [
      {
        text:
          "Der Vermieter oder eine von ihm beauftragte Person darf die Mietsache bei einem sachlichen Anlass nach rechtzeitiger " +
          "Ankündigung zu einer angemessenen Tageszeit betreten, etwa zum Ablesen von Zählern, für notwendige Arbeiten oder wenn " +
          `${k.einheit} verkauft oder neu vermietet werden soll. Bei Gefahr` +
          " für Personen oder die Mietsache ist der Zutritt auch " +
          "ohne Ankündigung zu gewähren.",
      },
    ],
  };
}

export function rueckgabe(): Baustein {
  return {
    id: "rueckgabe",
    titel: "Ende des Mietverhältnisses und Rückgabe",
    absaetze: [
      {
        text:
          "Bei Ende des Mietverhältnisses gibt der Mieter die Mietsache geräumt mit allen Schlüsseln zurück. Soweit " +
          "Teppichböden mitvermietet sind, reinigt er sie vor der Rückgabe, wenn ihr Zustand es nach dem Grad der Verschmutzung erfordert. Den Zustand halten die Parteien gemeinsam in einem Protokoll fest.",
      },
      {
        text:
          "Einrichtungen, die der Mieter eingebaut hat, darf er wegnehmen (§ 539 Abs. 2 BGB). Den ursprünglichen Zustand stellt er " +
          "wieder her, soweit nichts anderes vereinbart ist.",
      },
      { text: `Ob bei Auszug Schönheitsreparaturen geschuldet sind, richtet sich allein nach ${verweis("schoenheit")}.` },
      {
        text:
          "Setzt der Mieter den Gebrauch nach dem Ende der Mietzeit fort, verlängert sich das Mietverhältnis nicht stillschweigend; " +
          "§ 545 BGB ist ausgeschlossen.",
      },
    ],
  };
}

export function mehrereMieter(k: Kontext): Baustein | null {
  if (!k.mehrereMieter) return null;
  return {
    id: "mehrereMieter",
    titel: "Mehrere Mieter",
    absaetze: [
      { text: "Mehrere Mieter haften für alle Pflichten aus diesem Vertrag als Gesamtschuldner (§ 421 BGB)." },
      { text: "Erklärungen, die das Mietverhältnis als Ganzes betreffen, insbesondere eine Kündigung, geben alle Mieter ab bzw. erhalten alle Mieter." },
    ],
  };
}

export function weitereRegelungen(k: Kontext): Baustein | null {
  const a = k.a.anlagen;
  const absaetze: Absatz[] = [];
  if (a.hausordnung) {
    absaetze.push({
      text: "Die Hausordnung (Anlage) ist Teil dieses Vertrags. Sie regelt das Zusammenleben im Haus und schränkt die Rechte aus diesem Vertrag nicht ein.",
    });
  }
  if (a.energieausweis) {
    const datum = k.w.energieausweisDatum ? ` vom ${formatiereDatum(k.w.energieausweisDatum)}` : "";
    absaetze.push({
      text: `Der Vermieter hat dem Mieter vor Abschluss dieses Vertrags den Energieausweis${datum} vorgelegt (§ 80 Gebäudeenergiegesetz). Der Energieausweis dient der Information.`,
    });
  }
  if (a.datenschutz) {
    absaetze.push({
      text: "Wie der Vermieter personenbezogene Daten der Mieter verarbeitet, steht in den Datenschutzhinweisen (Anlage, Art. 13 DSGVO).",
    });
  }
  if (absaetze.length === 0) return null;
  return { id: "weiteres", titel: "Hausordnung, Energieausweis und Datenschutz", absaetze };
}

export function sondervereinbarungen(k: Kontext): Baustein | null {
  const teile = freitextAbsaetze(k.a.sondervereinbarungen);
  if (teile.length === 0) return null;
  return { id: "sonder", titel: "Sondervereinbarungen", absaetze: teile.map((text) => ({ text })) };
}

export function schluss(): Baustein {
  return {
    id: "schluss",
    titel: "Schlussbestimmungen",
    absaetze: [
      { text: "Mündliche Nebenabreden bestehen nicht. Änderungen und Ergänzungen sollen zum Nachweis in Textform festgehalten werden." },
      {
        text:
          "Ist eine Bestimmung dieses Vertrags unwirksam, bleibt der Vertrag im Übrigen wirksam. An die Stelle der unwirksamen " +
          "Bestimmung tritt die gesetzliche Regelung (§ 306 Abs. 2 BGB).",
      },
      { text: "Jede Partei erhält eine unterschriebene Ausfertigung dieses Vertrags." },
    ],
  };
}
