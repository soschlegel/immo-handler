// Prüft den fertigen Build des Mieter-Images (.eingang/.next): genau die Adressen aus inhalt.mjs, in den gebündelten Dateien des Servers kein
// gesperrter Quelltext, im auslieferbaren Ordner weder Worker noch gesperrte Pakete noch eine .env, dafür eine ladbare Bildverarbeitung.
// Läuft am Ende jedes Baus (bauen.mjs), also auch im Dockerfile und damit im Workflow: Ein Mieter-Image mit Code der Verwaltung ergibt kein
// Image. Einzeln: node mieter-image/pruefen.mjs

import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GESPERRTE_PAKETE, gesperrtWeil, ROUTEN } from "./inhalt.mjs";

const mitSchraegstrich = (pfad) => pfad.replaceAll("\\", "/");

function alleDateien(ordner) {
  if (!existsSync(ordner)) return [];
  return readdirSync(ordner, { recursive: true, withFileTypes: true })
    .filter((e) => !e.isDirectory())
    .map((e) => mitSchraegstrich(join(e.parentPath, e.name)));
}

/** Quelldateien (Pfad ab `src/`), aus denen die Bündel des Servers entstanden sind, aus deren Source-Maps. */
export function gebuendelteQuellen(dotNext) {
  const quellen = new Set();
  const nimm = (karte) => {
    for (const quelle of karte.sources ?? []) {
      const m = /(?:^|\/)\.mieter-image\/(src\/.+)$/.exec(decodeURIComponent(mitSchraegstrich(String(quelle))));
      if (m) quellen.add(m[1]);
    }
    for (const teil of karte.sections ?? []) nimm(teil.map);
  };
  for (const datei of alleDateien(join(dotNext, "server"))) if (datei.endsWith(".map")) nimm(JSON.parse(readFileSync(datei, "utf8")));
  return quellen;
}

export function pruefeBuild(ordner) {
  const dotNext = join(ordner, ".next");
  const maengel = [];

  const routen = new Set(Object.values(JSON.parse(readFileSync(join(dotNext, "app-path-routes-manifest.json"), "utf8"))));
  routen.delete("/_global-error"); // legt Next in jedem Build selbst an
  for (const r of routen) if (!ROUTEN.includes(r)) maengel.push(`Adresse nicht vorgesehen: ${r}`);
  for (const r of ROUTEN) if (!routen.has(r)) maengel.push(`Adresse fehlt: ${r}`);

  const quellen = gebuendelteQuellen(dotNext);
  // Ohne diese Gegenprobe bliebe eine Änderung an Pfaden oder Source-Maps von Next unbemerkt, und die Prüfung fände nie etwas.
  for (const erwartet of ["src/server/dienste/mieterportal-schaeden.ts", "src/server/dienste/interessentenportal.ts", "src/app/mein/[mv]/schaeden/aktionen.ts"]) {
    if (!quellen.has(erwartet)) maengel.push(`Prüfung unwirksam: ${erwartet} steht in keiner Source-Map`);
  }
  for (const q of quellen) {
    const grund = gesperrtWeil(q);
    if (grund) maengel.push(`${grund}: ${q}`);
  }

  const auslieferung = join(dotNext, "standalone");
  const dateien = alleDateien(auslieferung).map((d) => d.slice(mitSchraegstrich(resolve(auslieferung)).length + 1));
  if (!dateien.some((d) => d.endsWith("/server.js") && !d.includes("node_modules"))) maengel.push("server.js fehlt in der Auslieferung");
  for (const d of dateien) {
    if (GESPERRTE_PAKETE.some((p) => d.includes(`node_modules/${p}/`))) maengel.push(`Gesperrtes Paket: ${d}`);
    else if (!d.includes("node_modules/") && /(^|\/)(worker\.mjs|\.env[^/]*|[^/]+\.tsx?)$/.test(d)) maengel.push(`Gehört nicht in die Auslieferung: ${d}`);
  }
  // Fotos und Nachweise brauchen sharp samt seiner Bibliothek; fehlt sie, startet die App trotzdem und lehnt jedes Bild ab.
  try {
    createRequire(join(resolve(auslieferung), "server.js"))("sharp");
  } catch (fehler) {
    maengel.push(`sharp lässt sich aus der Auslieferung nicht laden: ${String(fehler.message).split("\n")[0]}`);
  }
  return maengel;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const maengel = pruefeBuild(fileURLToPath(new URL("../.mieter-image", import.meta.url)));
  console.log(maengel.length ? maengel.join("\n") : "Mieter-Image in Ordnung.");
  process.exit(maengel.length ? 1 : 0);
}
