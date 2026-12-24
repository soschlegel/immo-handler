// Datenbank-Tests: Eigentümer und Eigentumsanteile (Paket „eigentuemer“).

import { describe, expect, it } from "vitest";
import { KonfliktFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import { db } from "@/server/db";
import { eigentumDerEinheit, orteDesEigentuemers, vermieterDerEinheit } from "@/server/eigentum/wirksam";
import { holeEigentumAmOrt, setzeEigentumsanteile } from "./eigentum";
import {
  aendereEigentuemer,
  holeEigentuemer,
  holeEigentuemerSteuerId,
  legeEigentuemerAn,
  listeEigentuemer,
  loescheEigentuemer,
} from "./eigentuemer";
import { suche } from "./suche";
import { admin, adminKey, editor, hatTestDatenbank, mitLeererDatenbank, viewer } from "./test-hilfe";
import { legeVermieterangabenAn } from "./vermieterangaben";
import { legeWohnobjektAn } from "./wohnobjekte";
import { legeWohnungAn } from "./wohnungen";

const STEUER_ID = "12 345 678 901";

async function bestand() {
  const objekt = await legeWohnobjektAn(admin, { name: "Haus A", strasse: "Weg 1", plz: "12345", ort: "Ort" });
  const w1 = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 1" });
  const w2 = await legeWohnungAn(admin, objekt.id, { bezeichnung: "WE 2" });
  const vater = await legeEigentuemerAn(admin, { name: "Vater", anschrift: "Altweg 1", steuerId: STEUER_ID, iban: "DE89 3704 0044 0532 0130 00" });
  const ich = await legeEigentuemerAn(admin, { name: "Ich", anschrift: "Neuweg 2" });
  const frau = await legeEigentuemerAn(admin, { name: "Frau", anschrift: "Neuweg 2" });
  return { objekt, w1, w2, vater, ich, frau };
}

describe.skipIf(!hatTestDatenbank)("Eigentümer (Datenbank)", () => {
  mitLeererDatenbank();

  it("Steuer-ID liegt verschlüsselt vor, nur ADMIN liest sie, nie in Liste, Detail oder AuditLog", async () => {
    const { vater } = await bestand();
    const roh = await db.eigentuemer.findUniqueOrThrow({ where: { id: vater.id } });
    expect(roh.steuerIdVerschluesselt).toMatch(/^v1\./);
    expect(roh.steuerIdVerschluesselt).not.toContain("345");
    expect(await holeEigentuemerSteuerId(admin, vater.id)).toBe(STEUER_ID);
    for (const a of [editor, viewer, adminKey]) await expect(holeEigentuemerSteuerId(a, vater.id)).rejects.toThrow(VerbotenFehler);
    const detail = await holeEigentuemer(viewer, vater.id);
    expect(detail.steuerIdHinterlegt).toBe(true);
    const sichtbar = JSON.stringify([detail, await listeEigentuemer(viewer), await db.auditLog.findMany()]);
    expect(sichtbar).not.toContain("345 678");
    expect(sichtbar).not.toContain("steuerIdVerschluesselt");
    expect(JSON.stringify(await db.auditLog.findMany())).not.toContain("DE89"); // IBAN nie im AuditLog
  });

  it("Notiz liest nur ADMIN über die Web-Sitzung: nicht Bearbeiter, Betrachter, Keys, REST, MCP, Suche (Paket „sicher“)", async () => {
    const { vater } = await bestand();
    await aendereEigentuemer(admin, vater.id, vater.version, { name: "Vater", anschrift: "Altweg 1", notiz: "GEHEIMNOTIZ Erbschaft" });
    expect((await holeEigentuemer(admin, vater.id)).notiz).toBe("GEHEIMNOTIZ Erbschaft");
    for (const a of [editor, viewer, adminKey]) {
      const text = JSON.stringify([await holeEigentuemer(a, vater.id), await listeEigentuemer(a)]);
      expect(text).not.toContain("GEHEIMNOTIZ");
    }
    expect(JSON.stringify(await suche(admin, { q: "GEHEIMNOTIZ" }))).not.toContain(vater.id);
  });

  it("Paket „nacharbeit3“: Person oder Gesellschaft – Vorgabe leer, setzen, ungültig, Vermieter der Einheit und Betreiber liefern es mit", async () => {
    const { w1, objekt, vater } = await bestand();
    expect(vater.personenart).toBeNull();
    await legeVermieterangabenAn(admin, { name: "Hausverwaltung Muster", anschrift: "Am Tor 1", personenart: "PERSON" });
    expect((await vermieterDerEinheit(db, w1.id)).vermieter).toMatchObject([{ name: "Hausverwaltung Muster", personenart: "PERSON" }]);
    const neu = await aendereEigentuemer(admin, vater.id, vater.version, { name: "Vater", anschrift: "Altweg 1", personenart: "GESELLSCHAFT" });
    expect(neu.personenart).toBe("GESELLSCHAFT");
    await expect(aendereEigentuemer(admin, vater.id, neu.version, { name: "Vater", anschrift: "Altweg 1", personenart: "VEREIN" })).rejects.toThrow(/markierten Felder/);
    await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: vater.id, anteil: "100" }]);
    expect((await vermieterDerEinheit(db, w1.id)).vermieter).toMatchObject([{ name: "Vater", personenart: "GESELLSCHAFT" }]);
    expect((await holeEigentuemer(viewer, vater.id)).personenart).toBe("GESELLSCHAFT");
    expect((await aendereEigentuemer(admin, vater.id, neu.version, { name: "Vater", anschrift: "Altweg 1", personenart: "" })).personenart).toBeNull();
  });

  it("ändern: leeres Feld behält die Steuer-ID, entfernen löscht sie; baseVersion", async () => {
    const { vater } = await bestand();
    await aendereEigentuemer(admin, vater.id, 1, { name: "Vater Senior", anschrift: "Altweg 1" });
    expect(await holeEigentuemerSteuerId(admin, vater.id)).toBe(STEUER_ID);
    await expect(aendereEigentuemer(admin, vater.id, 1, { name: "X", anschrift: "Y" })).rejects.toThrow(KonfliktFehler);
    await aendereEigentuemer(admin, vater.id, 2, { name: "Vater Senior", anschrift: "Altweg 1", steuerIdEntfernen: "ja" });
    expect(await holeEigentuemerSteuerId(admin, vater.id)).toBeNull();
    const log = await db.auditLog.findMany({ where: { objektArt: "Eigentuemer", objektId: vater.id }, orderBy: { zeitpunkt: "asc" } });
    expect(log.map((l) => (l.details as { steuerId: string }).steuerId)).toEqual(["hinterlegt", "unverändert", "entfernt"]);
  });

  it("nur ADMIN über die Web-Sitzung legt an, ändert und löscht – Keys und Bearbeiter nicht", async () => {
    const { vater } = await bestand();
    for (const a of [editor, viewer, adminKey]) {
      await expect(legeEigentuemerAn(a, { name: "X", anschrift: "Y" })).rejects.toThrow(VerbotenFehler);
      await expect(aendereEigentuemer(a, vater.id, 1, { name: "X", anschrift: "Y" })).rejects.toThrow(VerbotenFehler);
      await expect(loescheEigentuemer(a, vater.id)).rejects.toThrow(VerbotenFehler);
    }
    expect((await listeEigentuemer(adminKey)).length).toBe(3);
  });

  it("Löschen nur ohne Anteile", async () => {
    const { objekt, vater, ich } = await bestand();
    await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: vater.id, anteil: "100" }]);
    await expect(loescheEigentuemer(admin, vater.id)).rejects.toThrow(/noch an einem Ort eingetragen/);
    await loescheEigentuemer(admin, ich.id);
    expect(await db.eigentuemer.count()).toBe(2);
  });
});

describe.skipIf(!hatTestDatenbank)("Eigentumsanteile (Datenbank)", () => {
  mitLeererDatenbank();

  it("Summenregel: genau 100 %, Rundungsfall 33,33/33,33/33,34 geht, 99,99 nicht", async () => {
    const { objekt, vater, ich, frau } = await bestand();
    const fehler = await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [
      { eigentuemerId: vater.id, anteil: "33,33" },
      { eigentuemerId: ich.id, anteil: "33,33" },
      { eigentuemerId: frau.id, anteil: "33,33" },
    ]).catch((e) => e);
    expect(fehler).toBeInstanceOf(RegelFehler);
    expect(String(fehler.message)).toContain("99,99\u00a0%");
    const r = await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [
      { eigentuemerId: vater.id, anteil: "33,33" },
      { eigentuemerId: ich.id, anteil: "33,33" },
      { eigentuemerId: frau.id, anteil: "33,34" },
    ]);
    expect(r.wirksam.map((a) => a.basispunkte)).toEqual([3334, 3333, 3333]);
    // doppelter Eigentümer
    await expect(
      setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, r.stand, [
        { eigentuemerId: ich.id, anteil: "50" },
        { eigentuemerId: ich.id, anteil: "50" },
      ]),
    ).rejects.toThrow(RegelFehler);
  });

  it("Stand: wer veraltet speichert, bekommt 409", async () => {
    const { objekt, vater, ich } = await bestand();
    const erst = await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: vater.id, anteil: "100" }]);
    await expect(setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: ich.id, anteil: "100" }])).rejects.toThrow(KonfliktFehler);
    await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, erst.stand, [{ eigentuemerId: ich.id, anteil: "100" }]);
  });

  it("Erben und Überschreiben: Anteile an der Einheit ersetzen die des Objekts; zurücksetzen", async () => {
    const { objekt, w1, w2, vater, ich, frau } = await bestand();
    await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: vater.id, anteil: "100" }]);
    let e1 = await holeEigentumAmOrt(viewer, { wohnungId: w1.id });
    expect(e1).toMatchObject({ herkunft: "objekt", eigene: [], wirksam: [{ name: "Vater", basispunkte: 10000 }] });
    e1 = await setzeEigentumsanteile(admin, { wohnungId: w1.id }, e1.stand, [
      { eigentuemerId: ich.id, anteil: "50" },
      { eigentuemerId: frau.id, anteil: "50" },
    ]);
    expect(e1.herkunft).toBe("einheit");
    expect(e1.wirksam.map((a) => a.name)).toEqual(["Frau", "Ich"]);
    expect(e1.objekt?.map((a) => a.name)).toEqual(["Vater"]);
    expect((await eigentumDerEinheit(db, w2.id)).anteile.map((a) => a.eigentuemer.name)).toEqual(["Vater"]);

    // Filter-Orte: Vater am Objekt und an WE 2, nicht an WE 1; Ich nur an WE 1
    const ortVater = await orteDesEigentuemers(db, vater.id);
    expect([...ortVater.wohnungIds]).toEqual([w2.id]);
    expect([...ortVater.objektEintraegeIds]).toEqual([objekt.id]);
    const ortIch = await orteDesEigentuemers(db, ich.id);
    expect([...ortIch.wohnungIds]).toEqual([w1.id]);
    expect([...ortIch.wohnobjektIds]).toEqual([objekt.id]);
    expect(ortIch.objektEintraegeIds.size).toBe(0);

    // auf Objekt zurücksetzen
    e1 = await setzeEigentumsanteile(admin, { wohnungId: w1.id }, e1.stand, []);
    expect(e1.herkunft).toBe("objekt");
    expect(await db.eigentumsanteil.count({ where: { wohnungId: w1.id } })).toBe(0);
  });

  it("Vermieter für Dokumente: Eigentümer, sonst Betreiber, sonst keine", async () => {
    const { objekt, w1, ich } = await bestand();
    expect((await vermieterDerEinheit(db, w1.id)).quelle).toBe("keine");
    await legeVermieterangabenAn(admin, { name: "Betreiberin", anschrift: "Amt 1" });
    expect(await vermieterDerEinheit(db, w1.id)).toMatchObject({ quelle: "betreiber", vermieter: [{ name: "Betreiberin" }] });
    await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: ich.id, anteil: "100" }]);
    expect(await vermieterDerEinheit(db, w1.id)).toMatchObject({ quelle: "eigentuemer", vermieter: [{ name: "Ich" }] });
  });

  it("Rechte: lesen ab VIEWER, setzen nur ADMIN über die Web-Sitzung (Key und Bearbeiter abgelehnt, kein AuditLog)", async () => {
    const { objekt, ich } = await bestand();
    const vorher = await db.auditLog.count();
    for (const a of [editor, viewer, adminKey]) {
      await expect(setzeEigentumsanteile(a, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: ich.id, anteil: "100" }])).rejects.toThrow(VerbotenFehler);
    }
    expect(await db.auditLog.count()).toBe(vorher);
    expect((await holeEigentumAmOrt(adminKey, { wohnobjektId: objekt.id })).herkunft).toBe("keine");
  });

  it("Löschen eines Wohnobjekts nimmt seine Anteile mit", async () => {
    const { objekt, w1, w2, vater } = await bestand();
    await setzeEigentumsanteile(admin, { wohnobjektId: objekt.id }, "", [{ eigentuemerId: vater.id, anteil: "100" }]);
    await db.wohnung.deleteMany({ where: { id: { in: [w1.id, w2.id] } } });
    await db.wohnobjekt.delete({ where: { id: objekt.id } });
    expect(await db.eigentumsanteil.count()).toBe(0);
  });
});
