// Belegt am laufenden Stack, dass das Mieter-Image die Dateien der Verwaltung nicht erreicht (Paket „ablage“, docs/betrieb/mieter-image.md):
// startet docker-compose.yml unter eigenem Namen mit eigenem Ordner, legt erfundene Daten an, prüft von innen und räumt alles wieder weg.
//
//   docker build -t immo-ablage-test:dev . && docker build --target mieter -t immo-ablage-test-mieter:dev .
//   node scripts/pruefe-mieter-ablage.mjs
//
// Der Ordner liegt im Dateisystem des Docker-Hosts (unter Docker Desktop in dessen virtueller Maschine), damit Rechte und Links echt sind.

import { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const NAME = "immo-ablage-test";
const ORDNER = `/var/lib/${NAME}`;
const MIETER_PORT = "3019";
const MARKE = `NUR-VERWALTUNG-${randomBytes(6).toString("hex")}`;
const env = {
  ...process.env,
  MSYS_NO_PATHCONV: "1",
  COMPOSE_PROFILES: "mieter",
  IMAGE_REPO: NAME,
  IMAGE_TAG: "dev",
  DATA_ROOT: ORDNER,
  POSTGRES_USER: "immo",
  POSTGRES_DB: "immo",
  POSTGRES_PASSWORD: randomBytes(16).toString("hex"),
  AUTH_SECRET: randomBytes(32).toString("base64"),
  AUTH_URL: "https://verwaltung.example.org",
  ADMIN_EMAILS: "admin@example.com",
  APP_PORT: "3018",
  MIETER_PORT,
  MIETER_URL: "https://mieter.example.org",
  MIETER_UMGESTELLT: "ja",
  MIETER_AUTH_SECRET: randomBytes(32).toString("base64"),
  MIETER_DB_PASSWORT: randomBytes(24).toString("hex"),
};
const compose = (...a) => ["compose", "-f", fileURLToPath(new URL("../docker-compose.yml", import.meta.url)), "-p", NAME, "--env-file", process.platform === "win32" ? "NUL" : "/dev/null", ...a];
const docker = (a, input) => execFileSync("docker", a, { env, input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
const imDienst = (dienst, befehl, input) => {
  const r = spawnSync("docker", ["exec", "-i", `${NAME}-${dienst}-1`, "sh", "-c", befehl], { env, input, encoding: "utf8" });
  return { ok: r.status === 0, text: `${r.stdout}${r.stderr}`.trim() };
};
const sql = (text, rolle = "immo") => docker(["exec", "-i", "-e", `PGPASSWORD=${rolle === "immo" ? env.POSTGRES_PASSWORD : env.MIETER_DB_PASSWORT}`, `${NAME}-db-1`, "psql", "-h", "127.0.0.1", "-U", rolle, "-d", "immo", "-v", "ON_ERROR_STOP=1", "-qAt"], text).trim();
const sha = (inhalt) => createHash("sha256").update(inhalt).digest("hex");
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

let fehler = 0;
function pruefe(was, gut, zusatz = "") {
  if (!gut) fehler++;
  console.log(`${gut ? "ok    " : "FEHLER"} ${was}${zusatz ? ` (${zusatz})` : ""}`);
}
/** Millisekunden, bis die Bedingung gilt; null nach 90 s. */
async function dauerBis(bedingung) {
  const start = Date.now();
  while (Date.now() - start < 90_000) {
    if (await bedingung()) return Date.now() - start;
    await warte(100);
  }
  return null;
}
const sekunden = (ms) => (ms === null ? "nie" : `${(ms / 1000).toFixed(1).replace(".", ",")} s`);

function raeumeWeg() {
  spawnSync("docker", compose("down", "--volumes", "--remove-orphans"), { env, stdio: "ignore" });
  spawnSync("docker", ["run", "--rm", "-v", "/var/lib:/v", "node:24-alpine", "rm", "-rf", `/v/${NAME}`], { env, stdio: "ignore" });
}

/** Legt eine Datei in die Ablage der Verwaltung, wie es `legeDateiAb` tut. */
function legeAb(inhalt) {
  const hash = sha(inhalt);
  const r = imDienst("app", `su-exec 1001:1001 sh -c 'mkdir -p /srv/data/app/files/${hash.slice(0, 2)} && base64 -d > /srv/data/app/files/${hash.slice(0, 2)}/${hash}'`, Buffer.from(inhalt).toString("base64"));
  if (!r.ok) throw new Error(r.text);
  return hash;
}
const audit = (aktion) => `INSERT INTO "AuditLog" (id, kanal, aktion, "objektArt", "objektId") VALUES (gen_random_uuid()::text, 'WEB', '${aktion}', 'Dokument', 'd');`;
const FREIGABE = "/srv/data/mieter/freigabe";
const EINGANG = "/srv/data/mieter/eingang";

async function haupt() {
  raeumeWeg();
  for (const image of [`${NAME}:dev`, `${NAME}-mieter:dev`]) {
    if (spawnSync("docker", ["image", "inspect", image], { stdio: "ignore" }).status !== 0) throw new Error(`Image ${image} fehlt; erst bauen (siehe Dateikopf).`);
  }
  console.log("Stack startet …");
  docker(compose("up", "-d", "--wait", "--wait-timeout", "400"));

  const frei = legeAb(`Hausordnung, freigegeben ${randomBytes(4).toString("hex")}`);
  const geheim = { "Dokument ohne Freigabe": legeAb(`${MARKE} Dokument`), Unterschriftsbild: legeAb(`${MARKE} Unterschrift`), Bankauszug: legeAb(`${MARKE} Bankauszug`) };
  const sitzung = randomBytes(24).toString("hex");
  sql(`BEGIN;
    INSERT INTO "User" (id, email, rolle, "updatedAt") VALUES ('u', 'mieter@example.com', 'MIETER', now());
    INSERT INTO "Session" ("sessionToken", "userId", expires, "createdAt", "updatedAt") VALUES ('${sitzung}', 'u', now() + interval '1 day', now(), now());
    INSERT INTO "Wohnobjekt" (id, name, strasse, plz, ort, "geaendertAm") VALUES ('o', 'Haus', 'Weg 1', '10115', 'Berlin', now());
    INSERT INTO "Wohnung" (id, "wohnobjektId", bezeichnung, "geaendertAm") VALUES ('w', 'o', 'WE 1', now());
    INSERT INTO "Mietverhaeltnis" (id, "wohnungId", beginn, "kaltmieteCent", "geaendertAm") VALUES ('m', 'w', '2025-01-01', 50000, now());
    INSERT INTO "Mieter" (id, "mietverhaeltnisId", name, "geaendertAm") VALUES ('p', 'm', 'Mara Muster', now());
    INSERT INTO "MieterZugang" (id, "userId", "mieterId") VALUES ('z', 'u', 'p');
    INSERT INTO "Eigentuemer" (id, name, anschrift, "geaendertAm") VALUES ('e', 'Vera Eigen', 'Weg 2', now());
    INSERT INTO "Unterschriftsbild" ("eigentuemerId", sha256, breite, hoehe, "geaendertAm") VALUES ('e', '${geheim.Unterschriftsbild}', 1, 1, now());
    INSERT INTO "EingangsDatei" (id, "nutzerId", dateiname, "mimeTyp", groesse, sha256) VALUES ('b', 'u', 'bank.csv', 'text/plain', 1, '${geheim.Bankauszug}');
    INSERT INTO "Dokument" (id, titel, kategorie, dateiname, "mimeTyp", groesse, sha256, "mietverhaeltnisId", "fuerMieter", "geaendertAm") VALUES
      ('d', 'Hausordnung', 'SONSTIGES', 'h.txt', 'text/plain', 1, '${frei}', 'm', false, now()), ('g', 'Intern', 'SONSTIGES', 'g.txt', 'text/plain', 1, '${geheim["Dokument ohne Freigabe"]}', 'm', false, now());
    INSERT INTO "Schaden" (id, titel, "gemeldetAm", "gemeldetVon", "mietverhaeltnisId", "wohnungId", "geaendertAm") VALUES ('s', 'Tür', current_date, 'MIETERBEREICH', 'm', 'w', now());
    ${audit("anlegen")} COMMIT;`);

  const abruf = async (pfad) => (await fetch(`http://127.0.0.1:${MIETER_PORT}${pfad}`, { headers: { cookie: `__Secure-authjs.session-token=${sitzung}`, host: "mieter.example.org", "x-forwarded-proto": "https" }, redirect: "manual" })).status;
  const dokument = "/api/mein/dokumente/d/datei";
  const imMieter = (befehl) => imDienst("mieter", befehl);

  pruefe("Freigabe: vorher 404", (await abruf(dokument)) === 404);
  sql(`BEGIN; UPDATE "Dokument" SET "fuerMieter" = true WHERE id = 'd'; ${audit("aendern")} COMMIT;`);
  let ms = await dauerBis(async () => (await abruf(dokument)) === 200);
  pruefe("Freigegebenes Dokument ist im Mieter-Image abrufbar", ms !== null, sekunden(ms));

  // Von innen: keine der Dateien der Verwaltung, weder dem Namen noch dem Inhalt nach
  const mounts = docker(["inspect", "-f", "{{range .Mounts}}{{.Source}}>{{.Destination}}:{{.RW}} {{end}}", `${NAME}-mieter-1`]).trim();
  pruefe("Eingebunden sind nur freigabe (lesend) und eingang", mounts.split(" ").sort().join(" ") === [`${ORDNER}/mieter/eingang>${EINGANG}:true`, `${ORDNER}/mieter/freigabe>${FREIGABE}:false`].join(" "), mounts);
  for (const [was, hash] of Object.entries(geheim)) pruefe(`${was}: kein Pfad im Container`, imMieter(`find / -name '${hash}*' -not -path '/proc/*' 2>/dev/null`).text === "");
  pruefe("Kein Inhalt der Verwaltung im Container", imMieter(`grep -rl '${MARKE}' / --exclude-dir=proc --exclude-dir=sys --exclude-dir=dev 2>/dev/null | head -3`).text === "");
  pruefe("Gegenprobe: In der Verwaltung liegen sie", imDienst("app", `grep -rl '${MARKE}' /srv/data/app/files | wc -l`).text === "3");
  pruefe("Läuft ohne root und ohne Fähigkeiten", imMieter("id -u; grep CapEff /proc/self/status").text.replace(/\s+/g, " ") === "1001 CapEff: 0000000000000000");

  // Schreiben in die Freigabe
  const datei = `${FREIGABE}/${frei}`;
  for (const [was, befehl] of [
    ["anlegen", `touch ${FREIGABE}/neu`],
    ["überschreiben", `echo x > ${datei}`],
    ["löschen", `rm ${datei}`],
    ["Rechte ändern", `chmod 777 ${datei}`],
    ["über den offenen Deskriptor beschreiben", `exec 3< ${datei} && echo x > /proc/self/fd/3`],
    ["in den Eingang verlinken", `ln ${datei} ${EINGANG}/link`],
    ["beschreibbar neu einbinden", `mount -o remount,rw ${FREIGABE}`],
  ]) {
    const r = imMieter(befehl);
    pruefe(`Freigabe ${was}: abgelehnt`, !r.ok, r.text.split("\n").at(-1).slice(0, 90));
  }
  const stand = (dienst, pfad) => imDienst(dienst, `stat -c '%i %h' ${pfad}`).text;
  const original = `/srv/data/app/files/${frei.slice(0, 2)}/${frei}`;
  pruefe("Freigabe ist eine Kopie, kein Hardlink", stand("mieter-dateien", datei).split(" ")[0] !== stand("mieter-dateien", original).split(" ")[0] && stand("mieter-dateien", original).endsWith(" 1"));

  // Upload über den Eingang, wie ihn das Mieter-Image schreibt (eigene Rolle, eigener Ordner)
  const foto = await sharp({ create: { width: 40, height: 30, channels: 3, background: "#456" } }).jpeg().toBuffer();
  const zeile = (id, hash) => `INSERT INTO "SchadenFoto" (id, "schadenId", "vomMieter", dateiname, "mimeTyp", groesse, sha256, reihenfolge, "imEingang") VALUES ('${id}', 's', true, 'x.jpg', 'image/jpeg', 1, '${hash}', 1, true);`;
  const auditMieter = `INSERT INTO "AuditLog" (id, kanal, aktion, "objektArt", "objektId") VALUES (gen_random_uuid()::text, 'WEB', 'ergaenzen', 'Schaden', 's');`;
  imDienst("mieter", `base64 -d > ${EINGANG}/${sha(foto)}`, foto.toString("base64"));
  // Dazu Untergeschobenes: Link auf eine Datei der Verwaltung, bekannter Hash ohne Datei, Text statt Bild, ein Ordner
  imMieter(`ln -s /srv/data/app/files/${geheim.Bankauszug.slice(0, 2)}/${geheim.Bankauszug} ${EINGANG}/${geheim.Bankauszug}`);
  const text = `kein Bild ${MARKE.length}`;
  imMieter(`printf '%s' '${text}' > ${EINGANG}/${sha(text)}; mkdir ${EINGANG}/ordner; mkfifo ${EINGANG}/${"a".repeat(64)}`);
  sql(`BEGIN; ${zeile("f1", sha(foto))} ${zeile("f2", geheim.Bankauszug)} ${zeile("f3", geheim.Unterschriftsbild)} ${zeile("f4", sha(text))} ${zeile("f5", "a".repeat(64))} ${auditMieter} COMMIT;`, "immo_mieter");
  pruefe("Foto ist für den Mieter sofort abrufbar", (await abruf("/api/mein/schaeden/s/fotos/f1")) === 200);
  ms = await dauerBis(() => sql(`SELECT "imEingang" FROM "SchadenFoto" WHERE id = 'f1'`) === "f");
  pruefe("Foto ist in der Ablage der Verwaltung", ms !== null && imDienst("app", `test -f /srv/data/app/files/${sha(foto).slice(0, 2)}/${sha(foto)}`).ok, sekunden(ms));
  pruefe("Foto danach weiter abrufbar", (await dauerBis(async () => imMieter(`test ! -e ${EINGANG}/${sha(foto)}`).ok)) !== null && (await abruf("/api/mein/schaeden/s/fotos/f1")) === 200);
  await warte(5000);
  pruefe("Untergeschobenes bleibt draußen", sql(`SELECT count(*) FROM "SchadenFoto" WHERE "imEingang"`) === "4" && imMieter(`ls ${FREIGABE}`).text.split("\n").sort().join() === [frei, sha(foto)].sort().join());
  pruefe("Dateien der Verwaltung sind unverändert", imDienst("app", `cd /srv/data/app/files && for f in */*; do [ "$(sha256sum "$f" | cut -c1-64)" = "\${f#*/}" ] || echo "$f"; done`).text === "");
  pruefe("Zeile ohne „imEingang“ lehnt die Datenbank ab", spawnSync("docker", ["exec", "-e", `PGPASSWORD=${env.MIETER_DB_PASSWORT}`, `${NAME}-db-1`, "psql", "-h", "127.0.0.1", "-U", "immo_mieter", "-d", "immo", "-c", zeile("f9", geheim.Bankauszug).replace("true);", "false);")], { env }).status !== 0);

  sql(`BEGIN; UPDATE "Dokument" SET "fuerMieter" = false WHERE id = 'd'; ${audit("aendern")} COMMIT;`);
  ms = await dauerBis(() => imMieter(`test ! -e ${datei}`).ok);
  pruefe("Zurückgenommene Freigabe ist aus dem Ordner verschwunden", ms !== null && (await abruf(dokument)) === 404, sekunden(ms));

  // Geleerter Ordner (Wiederherstellung): nach dem Neustart des Dienstes wieder da
  // als uid 1001: root hat im Container kein Recht, fremde Ordner zu ändern
  pruefe("Freigabe geleert", imDienst("mieter-dateien", `su-exec 1001:1001 sh -c 'rm ${FREIGABE}/*'`).ok && imMieter(`ls ${FREIGABE}`).text === "");
  docker(["restart", `${NAME}-mieter-dateien-1`]);
  ms = await dauerBis(() => imMieter(`test -f ${FREIGABE}/${sha(foto)}`).ok);
  pruefe("Geleerte Freigabe baut der Dienst nach dem Neustart neu auf", ms !== null, sekunden(ms));
  console.log(docker(["stats", "--no-stream", "--format", "{{.Name}} {{.MemUsage}}"]).split("\n").filter((z) => z.startsWith(NAME)).join("\n"));
  console.log(docker(["logs", `${NAME}-mieter-dateien-1`]).trim());

  // Falsch eingebunden: Das Mieter-Image startet nicht.
  const starte = (...mounts) => spawnSync("docker", ["run", "--rm", "-e", "DATABASE_URL=x", "-e", "AUTH_SECRET=x", "-e", "AUTH_URL=https://a.example", ...mounts.flatMap((m) => ["-v", m]), `${NAME}-mieter:dev`], { env, encoding: "utf8", timeout: 20_000 });
  const alt = starte(`${ORDNER}/app:/daten`);
  pruefe("Mit dem Datenordner der Verwaltung startet es nicht", alt.status === 1 && alt.stderr.includes("Datenordner der Verwaltung"));
  const beschreibbar = starte(`${ORDNER}/mieter:/daten`);
  pruefe("Mit beschreibbarer Freigabe startet es nicht", beschreibbar.status === 1 && beschreibbar.stderr.includes("nur lesend einbinden"));
}

haupt()
  .catch((e) => {
    fehler++;
    console.error(String(e.stderr || e.stack || e).slice(-3000));
    for (const d of ["app", "worker", "mieter-dateien", "mieter"]) console.error(`--- ${d}\n${spawnSync("docker", ["logs", "--tail", "15", `${NAME}-${d}-1`], { encoding: "utf8" }).stderr ?? ""}`);
  })
  .finally(() => {
    raeumeWeg();
    console.log(fehler ? `\n${fehler} Prüfung(en) gescheitert.` : "\nTrennung belegt.");
    process.exit(fehler ? 1 : 0);
  });
