// Karte „E-Mail-Versand“ am Wohnobjekt (Paket „mailversand“): der Standard-Versandweg, der beim Senden vorbelegt ist, und warum er
// vielleicht nicht gilt.

import { setzeObjektVersandwegAktion } from "@/app/(app)/eigentuemer/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { Meldung } from "@/components/ui/meldung";
import type { Akteur } from "@/server/access/regeln";
import { holeObjektVersandweg } from "@/server/dienste/versandwege";

export async function ObjektVersandwegKarte({ akteur, wohnobjektId }: { akteur: Akteur; wohnobjektId: string }) {
  const v = await holeObjektVersandweg(akteur, wohnobjektId);
  // Wer nichts setzen darf und nichts hinterlegt sieht, braucht die Karte nicht.
  if (!v.darfSetzen && !v.standard && !v.hinweis) return null;
  const s = v.standard;
  const optionen = v.optionen.map((w) => ({ wert: w.id, text: `${w.bezeichnung} – ${w.adresse}`, gruppe: w.eigentuemer.name }));
  // Die bisherige Wahl bleibt stehen, auch wenn die Person sie selbst nicht nutzen kann: Speichern löscht sie nicht still.
  if (s?.gilt && !optionen.some((o) => o.wert === s.id)) optionen.push({ wert: s.id, text: `${s.bezeichnung} (bisheriger Standard)`, gruppe: s.eigentuemer });
  const aenderbar = v.darfSetzen && (optionen.length > 0 || s !== null || v.version > 0);
  return (
    <Karte className="self-start" data-testid="objekt-versandweg">
      <KarteKopf
        titel="E-Mail-Versand"
        beschreibung={s?.gilt ? undefined : "Kein Standard: Der Versandweg wird beim Senden gewählt."}
        aktionen={
          aenderbar && (
            <FormularDialog
              knopf={s?.gilt ? "Ändern" : "Standard festlegen"}
              icon="stift"
              titel="Standard-Versandweg"
              beschreibung="Beim Senden zu diesem Objekt vorbelegt und dort änderbar. Zur Wahl stehen Versandwege der Eigentümer dieses Objekts, die Sie nutzen können. Bei Einheiten anderer Eigentümer greift der Standard nicht."
              aktion={setzeObjektVersandwegAktion}
              felder={[{ name: "versandwegId", beschriftung: "Versandweg", typ: "auswahl", leer: "Kein Standard", optionen, breit: true }]}
              werte={{ versandwegId: s?.gilt ? s.id : "" }}
              versteckt={{ wohnobjektId, baseVersion: String(v.version) }}
            />
          )
        }
      />
      {(s?.gilt || v.hinweis) && (
        <KarteInhalt className="flex flex-col gap-3 text-sm">
          {s?.gilt && (
            <p className="min-w-0 break-words">
              <span className="font-medium">{s.bezeichnung}</span>
              <span className="block text-gedaempft">
                {s.adresse} · {s.eigentuemer}
              </span>
            </p>
          )}
          {v.nichtUeberall && s && <p className="text-gedaempft">Greift nicht bei Einheiten, die {s.eigentuemer} nicht gehören.</p>}
          {v.hinweis && <Meldung ton="hinweis">{v.hinweis}</Meldung>}
        </KarteInhalt>
      )}
    </Karte>
  );
}
