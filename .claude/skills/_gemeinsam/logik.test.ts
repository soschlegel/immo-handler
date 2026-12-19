import { describe, expect, it } from "vitest";
import {
  baseRef,
  buildPackageEnv,
  checkPackageName,
  checkPagePath,
  checkPort,
  checkTestPath,
  commandLineReferences,
  databasesToDrop,
  devPort,
  imageName,
  isProtectedDatabase,
  judgeVitest,
  mainRepoDirtyWarning,
  parseEnv,
  parseProcessLines,
  parseVitestSummary,
  portCandidates,
  refuseRemoval,
  selectProcesses,
} from "./logik.mjs";

describe("checkPackageName", () => {
  it("nimmt kurze, kleine Namen", () => {
    expect(checkPackageName("probe")).toEqual({ ok: true, name: "probe" });
    expect(checkPackageName("paket2")).toEqual({ ok: true, name: "paket2" });
  });
  it("lehnt Trenner, Großbuchstaben und Unsinn ab", () => {
    for (const n of ["a", "Probe", "pa-ket", "pa_ket", "2paket", "../x", "", "x".repeat(22), undefined]) {
      expect(checkPackageName(n).ok).toBe(false);
    }
  });
  it("lehnt reservierte Namen ab", () => {
    for (const n of ["dev", "test", "e2e", "main", "aufbau", "digitalbrain"]) expect(checkPackageName(n).ok).toBe(false);
  });
});

describe("Datenbanken", () => {
  const vorhanden = ["immo_dev", "immo_test", "immo_probe_dev", "immo_probe_test", "immo_probex_dev", "immo_pro_dev", "digitalbrain", "digitalbrain_probe_dev", "postgres"];
  it("löscht nur die des Pakets", () => {
    expect(databasesToDrop("probe", vorhanden)).toEqual(["immo_probe_dev", "immo_probe_test"]);
    expect(databasesToDrop("pro", vorhanden)).toEqual(["immo_pro_dev"]);
  });
  it("schützt Haupt-, System- und digitalbrain-Datenbanken", () => {
    for (const n of ["immo_dev", "immo_test", "postgres", "template1", "digitalbrain", "immo_digitalbrain_dev"]) expect(isProtectedDatabase(n)).toBe(true);
    expect(isProtectedDatabase("immo_probe_dev")).toBe(false);
  });
  it("liefert nichts für ungültige Paketnamen", () => {
    expect(databasesToDrop("dev", ["immo_dev", "immo_dev_dev"])).toEqual([]);
    expect(databasesToDrop("", vorhanden)).toEqual([]);
  });
});

describe("Ports", () => {
  it("wählt Zehner ab 3010 und überspringt belegte", () => {
    expect(portCandidates([]).slice(0, 2)).toEqual([3010, 3020]);
    expect(portCandidates([3010, 3030])[0]).toBe(3020);
    expect(portCandidates([])).not.toContain(3000);
  });
  it("prüft Portangaben", () => {
    expect(checkPort("3040")).toBe(3040);
    expect(checkPort("80")).toBeNull();
    expect(checkPort("70000")).toBeNull();
    expect(checkPort("30a0")).toBeNull();
  });
  it("findet den Port des Servers", () => {
    expect(devPort({ PORT: "3010" })).toBe(3010);
    expect(devPort({ AUTH_URL: "http://localhost:3020" })).toBe(3020);
    expect(devPort({})).toBe(3000);
  });
});

describe("buildPackageEnv", () => {
  const vorlage = "# Kommentar\nDATABASE_URL=postgresql://immo:immo@localhost:5434/immo_dev\nAUTH_SECRET=geheim\nAUTH_URL=http://localhost:3000\nDATA_DIR=./daten\nADMIN_EMAILS=a@b.de\n";
  it("setzt eigene Datenbanken, Port, Adresse und Ablage", () => {
    const env = parseEnv(buildPackageEnv(vorlage, { paket: "probe", port: 3010, worktreePath: "C:/x/immo-handler-probe", secret: "neu" }));
    expect(env.DATABASE_URL).toBe("postgresql://immo:immo@localhost:5434/immo_probe_dev");
    expect(env.DATABASE_URL_TEST).toBe("postgresql://immo:immo@localhost:5434/immo_probe_test");
    expect(env.PORT).toBe("3010");
    expect(env.AUTH_URL).toBe("http://localhost:3010");
    expect(env.DATA_DIR).toBe("C:/x/immo-handler-probe/daten");
    expect(env.AUTH_SECRET).toBe("geheim");
    expect(env.ADMIN_EMAILS).toBe("a@b.de");
  });
  it("ergänzt ein leeres Geheimnis", () => {
    const env = parseEnv(buildPackageEnv("AUTH_SECRET=\n", { paket: "probe", port: 3010, worktreePath: "/x", secret: "neu" }));
    expect(env.AUTH_SECRET).toBe("neu");
  });
});

describe("Branch und Worktree", () => {
  it("nimmt origin/aufbau nur, wenn es ihn gibt", () => {
    expect(baseRef(true)).toBe("origin/aufbau");
    expect(baseRef(false)).toBe("aufbau");
  });
  it("verweigert Hauptrepo und fremde Branches", () => {
    const mainRoot = "C:\\Dev\\immo-handler";
    expect(refuseRemoval({ mainRoot, worktreePath: mainRoot, branch: "paket/x1", windows: true })).not.toBeNull();
    expect(refuseRemoval({ mainRoot, worktreePath: "C:\\Dev", branch: "paket/x1", windows: true })).not.toBeNull();
    expect(refuseRemoval({ mainRoot, worktreePath: "C:\\Dev\\immo-handler-x1", branch: "aufbau", windows: true })).not.toBeNull();
    expect(refuseRemoval({ mainRoot, worktreePath: "C:\\Dev\\immo-handler-x1", branch: "paket/x1", windows: true })).toBeNull();
  });
});

describe("Prozesse", () => {
  it("liest Tab-Zeilen und übergeht Störungen", () => {
    const text = "#< CLIXML\r\n12\t4\tnode.exe\tnode C:\\Dev\\a\tb\r\nkaputt\r\n13\t12\tcmd.exe\t\r\n";
    expect(parseProcessLines(text)).toEqual([
      { pid: 12, ppid: 4, name: "node.exe", commandLine: "node C:\\Dev\\a\tb" },
      { pid: 13, ppid: 12, name: "cmd.exe", commandLine: "" },
    ]);
  });
  it("erkennt nur den ganzen Worktree-Pfad", () => {
    const dir = "C:\\Dev\\immo-handler-probe";
    expect(commandLineReferences('node "C:\\Dev\\immo-handler-probe\\node_modules\\next\\dist\\bin\\next" dev', dir, true)).toBe(true);
    expect(commandLineReferences("node c:/dev/immo-handler-probe/x.js", dir, true)).toBe(true);
    expect(commandLineReferences("node C:\\Dev\\immo-handler-probe2\\x.js", dir, true)).toBe(false);
    expect(commandLineReferences("node C:\\Dev\\immo-handler\\x.js", dir, true)).toBe(false);
  });
  it("lässt sich selbst und die Vorfahren aus", () => {
    const dir = "C:\\Dev\\immo-handler-probe";
    const list = [
      { pid: 1, ppid: 0, name: "pwsh", commandLine: `pwsh -c cd ${dir}` },
      { pid: 2, ppid: 1, name: "node", commandLine: "node abschliessen.mjs probe" },
      { pid: 3, ppid: 9, name: "node", commandLine: `node ${dir}\\node_modules\\next\\dist\\bin\\next dev` },
      { pid: 4, ppid: 3, name: "node", commandLine: "node worker.js" },
    ];
    expect(selectProcesses(list, dir, { selfPid: 2, windows: true }).map((p) => p.pid)).toEqual([3]);
  });
});

describe("Vitest-Auswertung", () => {
  const ok = " Test Files  4 passed (4)\n      Tests  40 passed (40)\n   Start at  10:00:00\n";
  const skip = " Test Files  4 passed | 1 skipped (5)\n      Tests  38 passed | 2 skipped (40)\n";
  const rot = " Test Files  1 failed | 3 passed (4)\n      Tests  1 failed | 39 passed (40)\n";
  it("liest die Zusammenfassung", () => {
    expect(parseVitestSummary(skip)).toEqual({ passed: 38, failed: 0, skipped: 2, todo: 0, total: 40 });
    expect(parseVitestSummary("\u001b[2m      Tests \u001b[22m 3 passed | 1 todo (4)")).toEqual({ passed: 3, failed: 0, skipped: 0, todo: 1, total: 4 });
    expect(parseVitestSummary("nichts")).toBeNull();
  });
  it("bewertet ok, WARNUNG und FEHLER", () => {
    expect(judgeVitest(0, ok)).toEqual({ status: "ok", detail: "40 bestanden, 0 übersprungen" });
    expect(judgeVitest(0, skip)).toEqual({ status: "WARNUNG", detail: "38 bestanden, 2 übersprungen" });
    expect(judgeVitest(1, rot)).toEqual({ status: "FEHLER", detail: "39 bestanden, 1 fehlgeschlagen, 0 übersprungen" });
    expect(judgeVitest(1, "Error: kaputt")).toEqual({ status: "FEHLER", detail: "Exit 1" });
    expect(judgeVitest(0, "")).toEqual({ status: "WARNUNG", detail: "keine Zusammenfassung gefunden" });
  });
});

describe("Argumente für pruefen und ansehen", () => {
  it("prüft Testpfade", () => {
    expect(checkTestPath("src\\server\\x.test.ts")).toBe("src/server/x.test.ts");
    expect(checkTestPath(".claude/skills/_gemeinsam/logik.test.ts")).toBe(".claude/skills/_gemeinsam/logik.test.ts");
    expect(checkTestPath("../x")).toBeNull();
    expect(checkTestPath("/etc/x")).toBeNull();
    expect(checkTestPath("C:/x")).toBeNull();
  });
  it("prüft Seitenpfade und benennt Bilder", () => {
    expect(checkPagePath("/wohnobjekte")).toBe(true);
    expect(checkPagePath("//evil.example")).toBe(false);
    expect(checkPagePath("http://x")).toBe(false);
    expect(checkPagePath("/a/../b")).toBe(false);
    expect(imageName("/", 390)).toBe("start_390.png");
    expect(imageName("/hilfe", 1440, true)).toBe("hilfe_1440_dunkel.png");
  });
});

describe("mainRepoDirtyWarning", () => {
  it("ohne Änderungen (oder nur Bilder von ansehen) keine Warnung", () => {
    expect(mainRepoDirtyWarning("")).toBeNull();
    expect(mainRepoDirtyWarning("\n")).toBeNull();
    expect(mainRepoDirtyWarning("?? .agent-bilder/\n")).toBeNull();
  });
  it("nennt Zahl und Dateien", () => {
    expect(mainRepoDirtyWarning(" M docs/betrieb/variablen.md\r\n?? neu.txt\n")).toBe(
      "Hauptrepo hat 2 nicht eingecheckte Änderung(en): docs/betrieb/variablen.md, neu.txt",
    );
    // Ausgabe von git() ist getrimmt: erste Zeile ohne führendes Leerzeichen.
    expect(mainRepoDirtyWarning("M a.ts\nMM b.ts\nR  c.ts -> d.ts")).toBe("Hauptrepo hat 3 nicht eingecheckte Änderung(en): a.ts, b.ts, c.ts -> d.ts");
  });
  it("kürzt lange Listen", () => {
    const viele = Array.from({ length: 7 }, (_, i) => ` M d${i}.ts`).join("\n");
    expect(mainRepoDirtyWarning(viele)).toBe("Hauptrepo hat 7 nicht eingecheckte Änderung(en): d0.ts, d1.ts, d2.ts, d3.ts, d4.ts und 2 weitere");
  });
});
