"use client";

/* eslint-disable @next/next/no-img-element -- Vorschau über die Datei-Route mit Rechteprüfung, ohne Bildoptimierung. */
import { Check, FileDown, FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { entferneExposeDateiFormAktion, erzeugeExposeAktion, ordneExposeAktion } from "@/app/(app)/wohnungen/expose-aktionen";
import { LoeschenDialog } from "@/components/formular/formular-dialog";
import { Button } from "@/components/ui/button";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { Meldung } from "@/components/ui/meldung";
import { DateiKnopf, useHochladen } from "./galerie";

export interface GrundrissEintrag {
  id: string;
  titel: string;
  mimeTyp: string;
  gewaehlt: boolean;
}

/** Grundrisse: Vorschau (Bild direkt, PDF zum Öffnen), Auswahl fürs Exposé, hochladen, entfernen. */
export function Grundrisse({
  wohnungId,
  version,
  grundrisse,
  schreiben,
  loeschen,
}: {
  wohnungId: string;
  version: number;
  grundrisse: GrundrissEintrag[];
  schreiben: boolean;
  loeschen: boolean;
}) {
  const router = useRouter();
  const [laeuft, starte] = useTransition();
  const { status, fehler, setFehler, hochladen } = useHochladen(wohnungId, "GRUNDRISS");
  const gewaehlt = grundrisse.find((g) => g.gewaehlt);

  return (
    <div className="flex flex-col gap-3">
      {schreiben && (
        <div className="flex flex-wrap items-center gap-2">
          <DateiKnopf beschriftung="Grundriss hochladen" accept="image/jpeg,image/png,image/webp,application/pdf" deaktiviert={!!status} onDateien={hochladen} />
          <span className="text-xs text-gedaempft">Bild (JPEG, PNG, WebP) oder PDF</span>
        </div>
      )}
      {status && <Meldung ton="hinweis">{status}</Meldung>}
      {fehler && <Meldung>{fehler}</Meldung>}
      {gewaehlt && gewaehlt.mimeTyp === "application/pdf" && (
        <Meldung ton="hinweis">
          Der gewählte Grundriss ist ein PDF. Ins Exposé kommen nur Grundrisse als Bild – bitte den Grundriss als Bild (z. B. Foto oder
          Bildschirmfoto als PNG) hochladen.
        </Meldung>
      )}
      {grundrisse.length === 0 ? (
        <p className="text-sm text-gedaempft">Noch kein Grundriss.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {grundrisse.map((g) => (
            <li key={g.id} className="flex min-w-0 flex-col gap-2 rounded-lg border border-rand p-2">
              {g.mimeTyp.startsWith("image/") ? (
                <DateiVerweis art="schlicht" href={`/api/dokumente/${g.id}/datei`} className="block">
                  <img src={`/api/dokumente/${g.id}/datei`} alt={g.titel} loading="lazy" className="max-h-72 w-full rounded-md bg-white object-contain" />
                </DateiVerweis>
              ) : (
                <DateiVerweis
                  art="schlicht"
                  href={`/api/dokumente/${g.id}/datei`}
                  className="flex h-28 items-center justify-center gap-2 rounded-md bg-flaeche-2 text-sm font-medium text-akzent hover:underline"
                >
                  <FileText className="size-5" aria-hidden /> PDF öffnen
                </DateiVerweis>
              )}
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-sm" title={g.titel}>
                  {g.titel}
                </p>
                <div className="flex shrink-0 items-center gap-1">
                  {g.gewaehlt ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-erfolg">
                      <Check className="size-3.5" aria-hidden /> fürs Exposé
                    </span>
                  ) : (
                    schreiben && (
                      <Button
                        variante="sekundaer"
                        groesse="klein"
                        disabled={laeuft}
                        onClick={() =>
                          starte(async () => {
                            const r = await ordneExposeAktion(wohnungId, version, { grundrissId: g.id });
                            setFehler(r.ok ? null : r.meldung);
                            router.refresh();
                          })
                        }
                      >
                        Fürs Exposé
                      </Button>
                    )
                  )}
                  {loeschen && (
                    <LoeschenDialog
                      knopf={`${g.titel} löschen`}
                      nurIcon
                      was="Grundriss"
                      aktion={entferneExposeDateiFormAktion}
                      versteckt={{ wohnungId, id: g.id }}
                      text={`„${g.titel}“ wird mit der Datei gelöscht. Das lässt sich nicht rückgängig machen.`}
                    />
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** „Exposé erzeugen“: Hinweis auf fehlende Pflichtangaben (kein Verbot), PDF erzeugen und herunterladen. */
export function ExposeErzeugen({ wohnungId, fehlend }: { wohnungId: string; fehlend: string[] }) {
  const router = useRouter();
  const [laeuft, starte] = useTransition();
  const [fehler, setFehler] = useState<string | null>(null);
  const [bestaetigt, setBestaetigt] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      {fehlend.length > 0 && (
        <div role="alert" className="rounded-lg border border-warnung/40 bg-warnung-weich px-3.5 py-3 text-sm">
          <p className="font-semibold">Pflichtangaben aus dem Energieausweis fehlen</p>
          <p className="mt-1 text-gedaempft">
            In Immobilienanzeigen müssen die Angaben aus einem vorliegenden Energieausweis stehen (§ 87 GEG). Es fehlt:
          </p>
          <ul className="mt-1 list-disc pl-5">
            {fehlend.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <label className="mt-2 flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-akzent" checked={bestaetigt} onChange={(e) => setBestaetigt(e.target.checked)} />
            Trotzdem erzeugen (z. B. als Entwurf)
          </label>
        </div>
      )}
      {fehler && <Meldung>{fehler}</Meldung>}
      <div>
        <Button
          disabled={laeuft || (fehlend.length > 0 && !bestaetigt)}
          onClick={() =>
            starte(async () => {
              const r = await erzeugeExposeAktion(wohnungId).catch(() => ({ ok: false as const, meldung: "Keine Verbindung." }));
              if (!r.ok || !r.wert) {
                setFehler(r.ok ? "Das hat nicht geklappt." : r.meldung);
                return;
              }
              setFehler(null);
              // Herunterladen über einen Link (die Datei-Route antwortet mit „attachment“); die Seite bleibt.
              const link = document.createElement("a");
              link.href = `/api/dokumente/${r.wert.dokumentId}/datei?download`;
              link.download = "";
              link.click();
              router.refresh();
            })
          }
        >
          <FileDown aria-hidden />
          {laeuft ? "Exposé wird erzeugt …" : "Exposé erzeugen (PDF)"}
        </Button>
      </div>
    </div>
  );
}
