"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { fuehreKontakteZusammenAktion } from "@/app/(app)/kontakte/aktionen";
import { START } from "@/components/formular/typen";
import { Button, buttonKlassen } from "@/components/ui/button";
import { Meldung } from "@/components/ui/meldung";

/** Bestätigt die Vorschau; beide Versionen gehen mit, damit nur zusammengeführt wird, was sie zeigte. */
export function ZusammenfuehrenKnopf({ id, version, andereId, andereVersion }: { id: string; version: number; andereId: string; andereVersion: number }) {
  const [zustand, ausloesen, laeuft] = useActionState(fuehreKontakteZusammenAktion, START);
  return (
    <form action={(daten) => startTransition(() => ausloesen(daten))} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="baseVersion" value={version} />
      <input type="hidden" name="andereId" value={andereId} />
      <input type="hidden" name="andereVersion" value={andereVersion} />
      {zustand.status === "fehler" && <Meldung>{zustand.meldung}</Meldung>}
      <div className="flex flex-wrap justify-end gap-3">
        <Link href={`/kontakte/${id}`} className={buttonKlassen("sekundaer")}>
          Abbrechen
        </Link>
        <Button type="submit" variante="primaer" disabled={laeuft}>
          {laeuft ? "Wird zusammengeführt …" : "Zusammenführen"}
        </Button>
      </div>
    </form>
  );
}
