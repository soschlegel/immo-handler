// Datenbank-Tests (Paket „luecken“): Aufgaben der App zum Einzug und Auszug sind erledigt, sobald ihr Anlass erfüllt ist – je Anlass
// über den echten Dienst, mit AuditLog. Von Hand angelegte und veränderte Aufgaben bleiben unberührt.

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { datumZuEingabe, heute, plusTage } from "@/lib/datum";
import type { AuszugSchritt } from "@/lib/kuendigung/aufgaben";
import { WGB_AUFGABE, WGB_SCHRITT } from "@/lib/wohnungsgeber/regeln";
import { db } from "@/server/db";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { legeAbrechnungAn, setzeAbrechnungsStatus } from "./abrechnungen";
import { aendereAufgabe } from "./aufgaben";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import { zaehleMeineErinnerungen } from "./erinnerungen";
import { setzeInteressentStand } from "./interessenten";
import { interessentenBestand, neuerInteressent, version as interessentVersion } from "./interessenten-test-hilfe";
import { aendereKautionsbewegung, legeKautionsbewegungAn } from "./kaution";
import { rechneKautionAb } from "./kaution-abrechnung";
import { markiereKautionErledigt } from "./kaution-erledigung";
import { legeMietverhaeltnisAn } from "./mietverhaeltnisse";
import { hatTestDatenbank } from "./test-hilfe";
import { legeUebergabeprotokollAn, schliesseUebergabeAb } from "./uebergabeprotokolle";
import { erzeugeAuszugsbestaetigung, erzeugeWohnungsgeberbestaetigung, setzeWohnungsgeberStand } from "./wohnungsgeber";

const ENDE = "2025-09-30";

describe.skipIf(!hatTestDatenbank)("Aufgaben der App erledigen (Datenbank)", () => {
  const n = mitNutzern();
  let ablage: string;
  beforeAll(async () => {
    ablage = await mkdtemp(join(tmpdir(), "immo-aufgaben-erledigen-"));
    process.env.DATA_DIR = ablage;
  });
  afterAll(async () => {
    await rm(ablage, { recursive: true, force: true });
  });

  const status = async (id: string) => (await db.aufgabe.findUniqueOrThrow({ where: { id } })).status;
  const version = async (id: string) => (await db.mietverhaeltnis.findUniqueOrThrow({ where: { id } })).version;

  /** Beendetes Mietverhältnis; `aufgabe` legt eine Aufgabe wie die App an. */
  async function ausgezogen() {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const mv = await legeMietverhaeltnisAn(ed, w1.id, { beginn: "2020-01-01", ende: ENDE, kaltmiete: "650", nebenkostenVorauszahlung: "100", kaution: "1000", kontoAb: datumZuEingabe(heute()), mieter: [{ name: "Mara Muster" }] });
    const aufgabe = async (auszugSchritt: AuszugSchritt | null, titel = auszugSchritt ?? "Eigene") =>
      (await db.aufgabe.create({ data: { titel, wohnungId: w1.id, mietverhaeltnisId: mv.id, auszugSchritt } })).id;
    return { ed, w1, mv, aufgabe };
  }

  async function eingezogen() {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const beginn = datumZuEingabe(plusTage(heute(), -3));
    const mv = await legeMietverhaeltnisAn(ed, w1.id, { kaltmiete: "650", mieter: [{ name: "Mara Muster" }], beginn, wgbAufgabe: "ja" });
    const app = await db.aufgabe.findFirstOrThrow({ where: { einzugSchritt: WGB_SCHRITT } });
    return { ed, w1, mv, beginn, app };
  }

  it("Wohnungsgeberbestätigung: mit dem Festhalten beim Erzeugen, mit AuditLog; ohne Festhalten nicht", async () => {
    const { ed, w1, mv, beginn, app } = await eingezogen();
    const eigene = await db.aufgabe.create({ data: { titel: WGB_AUFGABE.titel, wohnungId: w1.id, mietverhaeltnisId: mv.id } });
    await erzeugeWohnungsgeberbestaetigung(ed, mv.id, { einzug: beginn });
    expect(await status(app.id)).toBe("OFFEN");
    await erzeugeWohnungsgeberbestaetigung(ed, mv.id, { einzug: beginn, festhalten: "ja" });
    expect(await db.aufgabe.findUniqueOrThrow({ where: { id: app.id } })).toMatchObject({ status: "ERLEDIGT", erledigtAm: heute(), version: 2 });
    expect(await db.auditLog.findMany({ where: { objektArt: "Aufgabe", objektId: app.id, aktion: "status" } })).toMatchObject([
      { nutzerId: n.editor.id, details: { von: "OFFEN", nach: "ERLEDIGT", automatisch: true, anlass: WGB_SCHRITT } },
    ]);
    expect(await status(eigene.id)).toBe("OFFEN");
  });

  it("Wohnungsgeberbestätigung: über „Stand festhalten“; „wieder offen“ und veränderte Aufgaben ändern nichts", async () => {
    const { ed, mv, app } = await eingezogen();
    await setzeWohnungsgeberStand(ed, mv.id, await version(mv.id), {});
    expect(await status(app.id)).toBe("OFFEN");
    await aendereAufgabe(ed, app.id, app.version, { titel: "WGB – erst mit Kim sprechen", mietverhaeltnisId: mv.id });
    const stand = { ausgestelltAm: datumZuEingabe(heute()), weg: "ELEKTRONISCH" };
    await setzeWohnungsgeberStand(ed, mv.id, await version(mv.id), stand);
    expect(await status(app.id)).toBe("OFFEN");
    await db.aufgabe.update({ where: { id: app.id }, data: { version: 1 } });
    await setzeWohnungsgeberStand(ed, mv.id, await version(mv.id), stand);
    expect(await status(app.id)).toBe("ERLEDIGT");
  });

  it("Kaution: erledigt mit der letzten Rückzahlung, nicht vorher; eigene Aufgabe bleibt", async () => {
    const { ed, mv, aufgabe } = await ausgezogen();
    const [app, eigene, zaehler] = [await aufgabe("KAUTION"), await aufgabe(null), await aufgabe("ZAEHLER")];
    await legeKautionsbewegungAn(ed, mv.id, { art: "EINZAHLUNG", datum: "2020-01-01", betrag: "1000" });
    const r = await legeKautionsbewegungAn(ed, mv.id, { art: "RUECKZAHLUNG", datum: "2025-11-01", betrag: "900" });
    expect(await status(app)).toBe("OFFEN");
    await aendereKautionsbewegung(ed, r.id, r.version, { datum: "2025-11-01", betrag: "1000" });
    expect([await status(app), await status(eigene), await status(zaehler)]).toEqual(["ERLEDIGT", "OFFEN", "OFFEN"]);
  });

  it("Kaution: erledigt mit dem Schreiben bzw. mit „als erledigt markieren“", async () => {
    const a = await ausgezogen();
    const schreiben = await a.aufgabe("KAUTION");
    await legeKautionsbewegungAn(a.ed, a.mv.id, { art: "EINZAHLUNG", datum: "2020-01-01", betrag: "1000" });
    await rechneKautionAb(a.ed, a.mv.id, { datum: datumZuEingabe(heute()), einbehalte: [], rueckzahlungAm: datumZuEingabe(heute()) });
    expect(await status(schreiben)).toBe("ERLEDIGT");
    const b = await legeMietverhaeltnisAn(a.ed, a.w1.id, { beginn: "2018-01-01", ende: "2019-12-31", kaltmiete: "600", kaution: "900", kontoAb: datumZuEingabe(heute()), mieter: [{ name: "Kim Alt" }] });
    const markiert = (await db.aufgabe.create({ data: { titel: "Kaution", wohnungId: a.w1.id, mietverhaeltnisId: b.id, auszugSchritt: "KAUTION" } })).id;
    await markiereKautionErledigt(a.ed, b.id, { datum: "2020-02-01", grund: "bar zurückgegeben" });
    expect(await status(markiert)).toBe("ERLEDIGT");
  });

  it("Nebenkosten: nur die versendete Abrechnung für den Zeitraum des Auszugs", async () => {
    const { ed, w1, mv, aufgabe } = await ausgezogen();
    const app = await aufgabe("NEBENKOSTEN");
    const lege = (jahr: number, von: string, bis: string) => legeAbrechnungAn(ed, w1.id, { art: "NEBENKOSTEN", jahr: String(jahr), zeitraumVon: von, zeitraumBis: bis, mietverhaeltnisId: mv.id, posten: [] });
    const vorjahr = await lege(2024, "2024-01-01", "2024-12-31");
    await setzeAbrechnungsStatus(ed, vorjahr.id, vorjahr.version, { status: "VERSENDET" });
    expect(await status(app)).toBe("OFFEN");
    const auszug = await lege(2025, "2025-01-01", ENDE);
    expect(await status(app)).toBe("OFFEN");
    await setzeAbrechnungsStatus(ed, auszug.id, auszug.version, { status: "VERSENDET" });
    expect(await status(app)).toBe("ERLEDIGT");
  });

  it("Übergabe: Das Auszugsprotokoll erledigt Termin und Protokoll, nicht das Ablesen der Zähler; das Einzugsprotokoll nichts", async () => {
    const { ed, mv, aufgabe } = await ausgezogen();
    const [termin, protokoll, zaehler] = [await aufgabe("TERMIN"), await aufgabe("PROTOKOLL"), await aufgabe("ZAEHLER")];
    const alle = async () => [await status(termin), await status(protokoll), await status(zaehler)];
    const schliesse = async (art: string, datum: string) => {
      const p = await legeUebergabeprotokollAn(ed, mv.id, { art, datum, keineZaehler: true });
      await schliesseUebergabeAb(ed, p.id, p.version, { hinweis: "Original im Ordner." });
    };
    await schliesse("EINZUG", "2020-01-01");
    expect(await alle()).toEqual(["OFFEN", "OFFEN", "OFFEN"]);
    await schliesse("AUSZUG", ENDE);
    expect(await alle()).toEqual(["ERLEDIGT", "ERLEDIGT", "OFFEN"]);
  });

  it("Bestätigung des Auszugs", async () => {
    const { ed, mv, aufgabe } = await ausgezogen();
    const app = await aufgabe("AUSZUGSBESTAETIGUNG");
    await erzeugeAuszugsbestaetigung(ed, mv.id, { auszug: ENDE });
    expect(await status(app)).toBe("ERLEDIGT");
  });

  // Paket „luecken3“: Der Hinweis verschwindet für alle Personen in derselben Transaktion, nicht erst mit dem nächsten Lauf des Workers.
  const offeneHinweise = (id: string) => db.erinnerung.count({ where: { anlass: "aufgabe", bezugId: id, erledigtAm: null } });

  it("Hinweis und Zahl an der Glocke gehen mit, bei allen Personen; Hinweise zu anderen Aufgaben bleiben", async () => {
    const { ed, mv, aufgabe } = await ausgezogen();
    const [app, eigene] = [await aufgabe("AUSZUGSBESTAETIGUNG"), await aufgabe(null)];
    await db.aufgabe.updateMany({ where: { id: { in: [app, eigene] } }, data: { faelligAm: plusTage(heute(), -1) } });
    await fuehreErinnerungslaufAus({ ohneVersand: true });
    const personen = await offeneHinweise(app);
    expect(personen).toBeGreaterThan(1);
    const glocke = await zaehleMeineErinnerungen(ed);
    await erzeugeAuszugsbestaetigung(ed, mv.id, { auszug: ENDE });
    expect(await status(app)).toBe("ERLEDIGT");
    expect(await offeneHinweise(app)).toBe(0);
    expect(await offeneHinweise(eigene)).toBe(personen);
    expect(await zaehleMeineErinnerungen(ed)).toBe(glocke - 1);
  });

  it("Besichtigung eines Interessenten: Der Standwechsel erledigt die Terminaufgabe samt Hinweis", async () => {
    const ed = n.editor.sitzung;
    const { w1 } = await interessentenBestand(n.admin.sitzung);
    const id = await neuerInteressent(ed, w1.id, "BESICHTIGUNG_GEPLANT");
    const termin = await db.aufgabe.findFirstOrThrow({ where: { interessentId: id } });
    await db.aufgabe.update({ where: { id: termin.id }, data: { faelligAm: heute() } });
    await fuehreErinnerungslaufAus({ ohneVersand: true });
    expect(await offeneHinweise(termin.id)).toBeGreaterThan(1);
    await setzeInteressentStand(ed, id, await interessentVersion(id), { stand: "AUSGEWAEHLT" });
    expect(await status(termin.id)).toBe("ERLEDIGT");
    expect(await offeneHinweise(termin.id)).toBe(0);
  });
});
