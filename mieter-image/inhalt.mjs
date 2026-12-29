// Was in das Mieter-Image gehört (npm run build:mieter). Die einzige Liste: Danach stellt bauen.mjs
// den Quelltext zusammen, danach prüfen src/mieter-image.test.ts (Quelltext) und pruefen.mjs (fertiger Build).
//
// Eine neue Seite für Mieter kommt in ROUTEN dazu. Eine Seite oder Route der Verwaltung gehört nie hierher.

/**
 * Ordner unter src/app, die das Mieter-Image bekommt; dazu alle Dateien direkt in src/app (Rahmen, Manifest, Symbole, Fehlerseiten).
 * Ohne api/auth: Die Route brauchen nur GitHub und Google; Anmelden mit Passwort, Prüfen der Sitzung und Abmelden laufen über Seiten und
 * Server Actions.
 */
export const APP_ORDNER = [
  "(auth)",
  "(datei)/mein",
  "(oeffentlich)",
  "(rechtliches)",
  "api/health",
  "api/mein",
  "mein",
  "schriften",
  "sw.js",
];

/** Alle Adressen des fertigen Mieter-Images, abschließend. */
export const ROUTEN = [
  "/",
  "/_not-found",
  "/angaben/[token]",
  "/anmelden",
  "/anmelden/zweiter-faktor",
  "/ansicht/[token]",
  "/api/health",
  "/api/mein/dokumente/[id]/datei",
  "/api/mein/schaeden/[id]/fotos/[fotoId]",
  "/api/mein/uebergaben/[id]/fotos/[fotoId]",
  "/api/mein/uebergaben/[id]/unterschrift/[rolle]",
  "/apple-icon.png",
  "/datenschutz",
  "/einladung/[token]",
  "/icon.svg",
  "/impressum",
  "/manifest.webmanifest",
  "/mein",
  "/mein/[mv]",
  "/mein/[mv]/abrechnungen/[id]",
  "/mein/[mv]/schaeden/[id]",
  "/mein/[mv]/schaeden/neu",
  "/mein/[mv]/uebergaben/[id]",
  "/mein/datei/[art]/[...ids]",
  "/mein/hilfe",
  "/mein/konto",
  "/nutzungsbedingungen",
  "/sw.js",
];

/**
 * Quelltext, der im Mieter-Image nie liegen darf. bauen.mjs lässt diese Dateien schon beim Zusammenstellen weg: Zieht ein gemeinsamer Dienst
 * eine davon herein, scheitert der Build. Dann den Import trennen, nicht die Liste kürzen.
 */
export const GESPERRT = [
  { grund: "Oberfläche und Server Actions der Verwaltung", muster: /^src\/app\/\((app|druck)\)\// },
  { grund: "Dateiansicht der Verwaltung", muster: /^src\/app\/\(datei\)\/datei\// },
  { grund: "Schnittstellen und Datei-Routen der Verwaltung", muster: /^src\/app\/api\/(?!(health|mein)\/)/ },
  { grund: "Suche der Verwaltung", muster: /^src\/(server\/suche\/|server\/dienste\/(schnell)?suche\.|components\/(suche\/|rahmen\/(rahmen|handy-leiste)))/ },
  { grund: "E-Mail-Versand", muster: /^src\/server\/(mail\/|dienste\/(mail-|versandwege))/ },
  { grund: "E-Mail-Abruf", muster: /^src\/server\/(gmail\/|dienste\/(gmail-|emails?[.-]))/ },
  { grund: "Abruf fremder Adressen und Push-Versand", muster: /^src\/server\/(abruf\/|erinnerungen\/(push|lauf|mieter-lauf)\.ts|dienste\/anzeige-abruf)/ },
  { grund: "KI", muster: /^src\/server\/(ki\/|dienste\/(ki-|[a-z-]+-ki\.|auslesevorschlaege))/ },
  { grund: "Bank und Kontoabgleich", muster: /^src\/server\/(bank\/|kontoabgleich\/|dienste\/kontoabgleich)/ },
  { grund: "Steuer", muster: /^src\/(server|lib)\/steuer\/|^src\/server\/dienste\/steuer/ },
  { grund: "Auswertungen", muster: /^src\/(server|lib|components)\/auswertungen\/|^src\/server\/dienste\/auswertungen/ },
  { grund: "REST, MCP und API-Keys", muster: /^src\/server\/(schnittstellen\/|access\/key-akteur|dienste\/api-keys)/ },
  { grund: "Unterschriftsbild", muster: /^src\/server\/(unterschrift\/|dienste\/unterschrift)/ },
  { grund: "Worker und Arten der Hintergrundarbeit", muster: /^src\/(worker\/|server\/jobs\/arten\/)/ },
  { grund: "Texterkennung", muster: /^src\/server\/(texterkennung\/|dienste\/texterkennung)/ },
  { grund: "Einrichten des Mieter-Images durch die Verwaltung", muster: /^src\/server\/(mieter-rolle\/|mieter-ablage\/|mieter-image-angaben-nachfuehren|dienste\/mieteransicht)/ },
  { grund: "Tests und Testhilfen", muster: /\.test\.tsx?$|^src\/server\/testdatenbank\/|test-hilfe\.ts$|^src\/server\/beispieldaten\// },
];

/** Pakete, die im fertigen Mieter-Image nicht liegen dürfen (Ordner unter node_modules). */
export const GESPERRTE_PAKETE = ["@anthropic-ai/sdk", "@modelcontextprotocol", "nodemailer", "pdfkit", "prisma", "unpdf"];

const mitSchraegstrich = (pfad) => pfad.replaceAll("\\", "/");

/** Grund, warum eine Datei (Pfad ab Repository) nicht in das Mieter-Image darf, oder null. */
export function gesperrtWeil(pfad) {
  const p = mitSchraegstrich(pfad);
  return GESPERRT.find((g) => g.muster.test(p))?.grund ?? null;
}

/** Gehört diese Datei (Pfad ab Repository, unter src/) in den Arbeitsordner des Mieter-Images? */
export function gehoertInsMieterImage(pfad) {
  const p = mitSchraegstrich(pfad);
  if (gesperrtWeil(p)) return false;
  if (!p.startsWith("src/app/")) return true;
  const imApp = p.slice("src/app/".length);
  return !imApp.includes("/") || APP_ORDNER.some((o) => imApp.startsWith(`${o}/`));
}
