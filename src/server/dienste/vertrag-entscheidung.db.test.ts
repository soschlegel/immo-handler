// Datenbank-Test (Paket „weiterlaufen“): „Soll weiterlaufen“ und „Diesmal nicht kündigen“ nehmen den Vertrag überall weg (Filter, „Als Nächstes“,
// „Was steht an“, Glocke) und kommen zurück; nach der Verlängerung wieder fällig; Version, Rechte, AuditLog.

import { afterEach, describe, expect, it, vi } from "vitest";
import { datumZuEingabe, heute as heuteBerechnen, plusTage } from "@/lib/datum";
import { plusMonate } from "@/lib/vertraege";
import { EingabeFehler, KonfliktFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import { mitNutzern } from "@/server/schnittstellen/test-hilfe";
import { ladeAlsNaechstes, ladeWasStehtAn } from "./als-naechstes";
import { zaehleMeineErinnerungen } from "./erinnerungen";
import { finanzBestand } from "./finanz-test-hilfe";
import { hatTestDatenbank } from "./test-hilfe";
import { aendereVertrag, holeVertrag, legeVertragAn, listeVertraege } from "./vertraege";
import { setzeVertragsEntscheidung } from "./vertrag-entscheidung";

// Dienstag; die Frist von drei Monaten führt an diesem Tag nicht über ein Monatsende.
const FESTES_HEUTE = new Date("2026-03-03T10:00:00Z");

describe.skipIf(!hatTestDatenbank)("Entscheidungen zum Kündigungstermin (Datenbank)", () => {
  const n = mitNutzern();
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Vertrag mit Kündigungstermin in 20 Tagen, Verlängerung um ein Jahr, samt Hinweisen aller Personen. */
  async function aufbau() {
    vi.useFakeTimers({ toFake: ["Date"], now: FESTES_HEUTE });
    const { objekt } = await finanzBestand(n.admin.sitzung);
    const termin = plusTage(heuteBerechnen(), 20);
    const angaben = { kategorie: "TELEKOMMUNIKATION", name: "Internet", ende: datumZuEingabe(plusMonate(termin, 3)), kuendigungsfristMonate: "3", verlaengerungMonate: "12" };
    const v = await legeVertragAn(n.admin.sitzung, { ...angaben, wohnobjektId: objekt.id });
    await lauf();
    return { v, angaben, termin: datumZuEingabe(termin) };
  }
  const lauf = () => fuehreErinnerungslaufAus({ jetzt: new Date(), ohneVersand: true });
  const oben = async () => (await ladeAlsNaechstes(n.admin.sitzung)).zeilen.filter((z) => z.quelle === "vertrag");
  const hinweise = async () => (await ladeWasStehtAn(n.admin.sitzung)).hinweise.filter((h) => h.anlass === "vertrag");
  const handeln = async () => (await listeVertraege(n.viewer.sitzung, { handeln: true })).gesamt;
  const glocke = () => zaehleMeineErinnerungen(n.viewer.sitzung);
  const stand = async () => [(await oben()).length, (await hinweise()).length, await handeln()];

  it("„Diesmal nicht kündigen“: überall sofort weg, mit Rückweg; nach der Verlängerung wieder fällig", async () => {
    const { v, termin } = await aufbau();
    const ed = n.editor.sitzung;
    expect(await stand()).toEqual([1, 1, 1]);
    const vorher = await glocke();
    expect((await oben())[0].vertrag).toEqual({ id: v.id, version: 1, name: "Internet", termin });
    expect((await hinweise())[0].vertrag).toMatchObject({ id: v.id, termin });

    await setzeVertragsEntscheidung(ed, v.id, 1, { nichtKuendigenTermin: termin });
    expect(await stand()).toEqual([0, 0, 0]);
    expect(await glocke()).toBe(vorher - 1);
    expect((await holeVertrag(ed, v.id)).stand).toMatchObject({ handeln: false, entscheidung: "termin" });
    await lauf();
    expect(await stand()).toEqual([0, 0, 0]);

    // Rückgängig: sofort wieder da, auch für andere Personen
    await setzeVertragsEntscheidung(ed, v.id, 2, { nichtKuendigenTermin: "" });
    expect(await stand()).toEqual([1, 1, 1]);
    expect(await glocke()).toBe(vorher);

    // Ein Jahr später ist der nächste Termin dran, ohne dass jemand etwas aufhebt.
    await setzeVertragsEntscheidung(ed, v.id, 3, { nichtKuendigenTermin: termin });
    vi.setSystemTime(new Date("2027-03-03T10:00:00Z"));
    await lauf();
    expect(await stand()).toEqual([1, 1, 1]);
    expect((await hinweise())[0].datum).toBe(termin.replace("2026", "2027"));
    const audit = await db.auditLog.findMany({ where: { objektArt: "Vertrag", objektId: v.id, aktion: "aendern" }, orderBy: { zeitpunkt: "asc" } });
    expect(audit.map((a) => (a.details as { nichtKuendigenTermin: string | null }).nichtKuendigenTermin)).toEqual([termin, null, termin]);
  });

  it("„Soll weiterlaufen“: dauerhaft ohne Hinweis, auch im Formular; aufgehoben kommt er zurück, notfalls mit dem nächsten Abgleich", async () => {
    const { v, angaben } = await aufbau();
    const ed = n.editor.sitzung;
    await setzeVertragsEntscheidung(ed, v.id, 1, { sollWeiterlaufen: "ja" });
    expect(await stand()).toEqual([0, 0, 0]);
    expect((await holeVertrag(ed, v.id)).stand).toMatchObject({ handeln: false, entscheidung: "dauerhaft" });
    vi.setSystemTime(new Date("2027-03-03T10:00:00Z"));
    await lauf();
    expect(await stand()).toEqual([0, 0, 0]);
    vi.setSystemTime(FESTES_HEUTE);

    // Bearbeiten ohne die Angabe lässt sie stehen, „nein“ hebt sie auf.
    expect(await aendereVertrag(ed, v.id, 2, { ...angaben, name: "Internet neu" })).toMatchObject({ sollWeiterlaufen: true });
    await aendereVertrag(ed, v.id, 3, { ...angaben, sollWeiterlaufen: "nein" });
    expect(await stand()).toEqual([1, 1, 1]);
    await aendereVertrag(ed, v.id, 4, { ...angaben, sollWeiterlaufen: "ja" });
    expect(await stand()).toEqual([0, 0, 0]);

    // Am Dienst vorbei aufgehoben: Der Abgleich holt denselben Hinweis zurück.
    await db.vertrag.update({ where: { id: v.id }, data: { sollWeiterlaufen: false } });
    expect((await hinweise()).length).toBe(0);
    await lauf();
    expect((await hinweise()).length).toBe(1);
  });

  it("geänderte Laufzeit: Die Entscheidung zum alten Termin greift nicht mehr; ein anderer Tag als der geltende wird abgelehnt", async () => {
    const { v, angaben, termin } = await aufbau();
    const ed = n.editor.sitzung;
    await expect(setzeVertragsEntscheidung(ed, v.id, 1, { nichtKuendigenTermin: "2026-04-01" })).rejects.toBeInstanceOf(EingabeFehler);
    await expect(setzeVertragsEntscheidung(ed, v.id, 1, {})).rejects.toBeInstanceOf(EingabeFehler);
    await expect(setzeVertragsEntscheidung(ed, v.id, 1, { sollWeiterlaufen: "ja", nichtKuendigenTermin: termin })).rejects.toBeInstanceOf(EingabeFehler);
    expect((await holeVertrag(ed, v.id)).version).toBe(1);
    await setzeVertragsEntscheidung(ed, v.id, 1, { nichtKuendigenTermin: termin });
    await aendereVertrag(ed, v.id, 2, { ...angaben, kuendigungsfristMonate: "2" });
    expect((await holeVertrag(ed, v.id)).stand).toMatchObject({ handeln: true, entscheidung: null });
    await expect(setzeVertragsEntscheidung(ed, v.id, 1, { sollWeiterlaufen: "ja" })).rejects.toBeInstanceOf(KonfliktFehler);
    await expect(legeVertragAn(ed, { ...angaben, nichtKuendigenTermin: "2026-04-01" })).rejects.toBeInstanceOf(EingabeFehler);
  });

  it("Betrachter sehen den Hinweis ohne Knopf und dürfen nicht entscheiden", async () => {
    const { v, termin } = await aufbau();
    const vi1 = n.viewer.sitzung;
    expect((await ladeAlsNaechstes(vi1)).zeilen.find((z) => z.quelle === "vertrag")).toMatchObject({ vertrag: null });
    expect((await ladeWasStehtAn(vi1)).hinweise.find((h) => h.anlass === "vertrag")).toMatchObject({ vertrag: null });
    await expect(setzeVertragsEntscheidung(vi1, v.id, 1, { nichtKuendigenTermin: termin })).rejects.toBeInstanceOf(VerbotenFehler);
  });
});
