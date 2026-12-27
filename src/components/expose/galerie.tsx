"use client";

/* eslint-disable @next/next/no-img-element -- Vorschaubilder über die Datei-Route mit Rechteprüfung, ohne Bildoptimierung. */
import { ArrowLeft, ArrowRight, ImagePlus, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { beschrifteFotoAktion, entferneExposeDateiFormAktion, ladeExposeDateiHochAktion, ordneExposeAktion } from "@/app/(app)/wohnungen/expose-aktionen";
import { FormularDialog, LoeschenDialog } from "@/components/formular/formular-dialog";
import { Button } from "@/components/ui/button";
import { DateiVerweis } from "@/components/ui/datei-verweis";
import { Meldung } from "@/components/ui/meldung";
import { cn } from "@/lib/cn";
import { MAX_FOTOS, verschiebe } from "@/lib/expose";

export interface GalerieFoto {
  id: string;
  titel: string;
  version: number;
  titelbild: boolean;
}

/** Datei-Auswahl: am Handy Kamera oder Galerie (kein `capture`, damit beides angeboten wird), mehrere auf einmal. */
export function DateiKnopf({
  beschriftung,
  accept,
  mehrere,
  deaktiviert,
  onDateien,
}: {
  beschriftung: string;
  accept: string;
  mehrere?: boolean;
  deaktiviert?: boolean;
  onDateien: (d: File[]) => void;
}) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={cn(
        "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-rand bg-flaeche px-3 text-sm font-medium shadow-karte hover:bg-flaeche-2 [&_svg]:size-4",
        deaktiviert && "pointer-events-none opacity-50",
      )}
    >
      <ImagePlus aria-hidden />
      {beschriftung}
      <input
        id={id}
        type="file"
        accept={accept}
        multiple={mehrere}
        className="sr-only"
        disabled={deaktiviert}
        onChange={(e) => {
          const dateien = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (dateien.length) onDateien(dateien);
        }}
      />
    </label>
  );
}

/** Lädt Dateien nacheinander hoch und meldet Fortschritt und Fehler. */
export function useHochladen(wohnungId: string, kategorie: "FOTO" | "GRUNDRISS") {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  async function hochladen(dateien: File[]) {
    const fehlerListe: string[] = [];
    for (const [n, datei] of dateien.entries()) {
      setStatus(`Lade ${n + 1} von ${dateien.length} hoch …`);
      const fd = new FormData();
      fd.set("wohnungId", wohnungId);
      fd.set("kategorie", kategorie);
      fd.set("datei", datei);
      const r = await ladeExposeDateiHochAktion(fd).catch(() => ({ ok: false as const, meldung: "Keine Verbindung." }));
      if (!r.ok) fehlerListe.push(`${datei.name}: ${r.meldung}`);
    }
    setStatus(null);
    setFehler(fehlerListe.length ? fehlerListe.join(" · ") : null);
    router.refresh();
  }
  return { status, fehler, setFehler, hochladen };
}

/** Fotos der Einheit: hochladen, Reihenfolge, Titelbild, Bildunterschrift, entfernen. */
export function Galerie({
  wohnungId,
  version,
  fotos,
  schreiben,
  loeschen,
}: {
  wohnungId: string;
  version: number;
  fotos: GalerieFoto[];
  schreiben: boolean;
  loeschen: boolean;
}) {
  const router = useRouter();
  const [laeuft, starte] = useTransition();
  const { status, fehler, setFehler, hochladen } = useHochladen(wohnungId, "FOTO");
  const ids = fotos.map((f) => f.id);

  function ausfuehren(f: () => Promise<{ ok: true } | { ok: false; meldung: string }>) {
    starte(async () => {
      const r = await f().catch(() => ({ ok: false as const, meldung: "Keine Verbindung." }));
      setFehler(r.ok ? null : r.meldung);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {schreiben && (
        <div className="flex flex-wrap items-center gap-2">
          <DateiKnopf
            beschriftung="Fotos hinzufügen"
            accept="image/jpeg,image/png,image/webp"
            mehrere
            deaktiviert={!!status || fotos.length >= MAX_FOTOS}
            onDateien={hochladen}
          />
          <span className="text-xs text-gedaempft">
            {fotos.length} von höchstens {MAX_FOTOS} · JPEG, PNG oder WebP; am Handy aus Kamera oder Galerie
          </span>
        </div>
      )}
      {status && <Meldung ton="hinweis">{status}</Meldung>}
      {fehler && <Meldung>{fehler}</Meldung>}
      {fotos.length === 0 ? (
        <p className="text-sm text-gedaempft">Noch keine Fotos. Das erste Foto wird zum Titelbild.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {fotos.map((f, i) => (
            <li key={f.id} className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-rand bg-flaeche p-2">
              <div className="relative">
                {/* Kachel verkleinert, das Original beim Antippen. */}
                <DateiVerweis art="schlicht" href={`/api/dokumente/${f.id}/datei`} className="block">
                  <img
                    src={`/api/dokumente/${f.id}/datei?klein=1`}
                    alt={f.titel}
                    loading="lazy"
                    className="aspect-[4/3] w-full rounded-md bg-flaeche-2 object-cover"
                  />
                </DateiVerweis>
                {f.titelbild && (
                  <span className="absolute top-1.5 left-1.5 rounded-md bg-akzent px-1.5 py-0.5 text-xs font-medium text-akzent-text">Titelbild</span>
                )}
              </div>
              <p className="truncate text-sm" title={f.titel}>
                {f.titel}
              </p>
              {schreiben && (
                <div className="flex flex-wrap items-center gap-0.5">
                  <Button
                    variante="geist"
                    groesse="icon"
                    aria-label={`${f.titel} nach vorn`}
                    title="Nach vorn"
                    disabled={laeuft || i === 0}
                    onClick={() => ausfuehren(() => ordneExposeAktion(wohnungId, version, { fotoReihenfolge: verschiebe(ids, f.id, -1) }))}
                  >
                    <ArrowLeft aria-hidden />
                  </Button>
                  <Button
                    variante="geist"
                    groesse="icon"
                    aria-label={`${f.titel} nach hinten`}
                    title="Nach hinten"
                    disabled={laeuft || i === fotos.length - 1}
                    onClick={() => ausfuehren(() => ordneExposeAktion(wohnungId, version, { fotoReihenfolge: verschiebe(ids, f.id, 1) }))}
                  >
                    <ArrowRight aria-hidden />
                  </Button>
                  <Button
                    variante="geist"
                    groesse="icon"
                    aria-label={`${f.titel} als Titelbild`}
                    title="Als Titelbild"
                    aria-pressed={f.titelbild}
                    disabled={laeuft || f.titelbild}
                    onClick={() => ausfuehren(() => ordneExposeAktion(wohnungId, version, { titelbildId: f.id }))}
                  >
                    <Star aria-hidden className={cn(f.titelbild && "fill-current text-akzent")} />
                  </Button>
                  <FormularDialog
                    knopf="Bildunterschrift ändern"
                    nurIcon
                    knopfVariante="geist"
                    icon="stift"
                    titel="Bildunterschrift"
                    aktion={beschrifteFotoAktion}
                    felder={[{ name: "titel", beschriftung: "Bildunterschrift", pflicht: true, breit: true }]}
                    werte={{ titel: f.titel }}
                    versteckt={{ id: f.id, baseVersion: String(f.version) }}
                  />
                  {loeschen && (
                    <LoeschenDialog
                      knopf={`${f.titel} löschen`}
                      nurIcon
                      was="Foto"
                      aktion={entferneExposeDateiFormAktion}
                      versteckt={{ wohnungId, id: f.id }}
                      text={`„${f.titel}“ wird mit der Datei gelöscht. Das lässt sich nicht rückgängig machen.`}
                    />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
