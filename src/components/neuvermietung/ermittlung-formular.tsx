"use client";

import { aendereAngebotAktion } from "@/app/(app)/neuvermietungen/aktionen";
import { FormularSeite, type FormularSeiteKopf } from "@/components/formular/formular-seite";
import type { ReactNode } from "react";
import type { ErmittlungsEingabe } from "@/lib/neuvermietung/nebenkosten-ermittlung";
import { ErmittlungAnsicht, type BisherigeWerte } from "./ermittlung-ansicht";

/** Ermittlung mit Übernahme ins Angebot; gespeichert wird erst mit dem Klick. */
export function ErmittlungFormular({ id, version, eingabe, bisher, vorspann, ...kopf }: FormularSeiteKopf & { id: string; version: number; eingabe: ErmittlungsEingabe; bisher: BisherigeWerte; vorspann: ReactNode }) {
  return (
    <FormularSeite
      {...kopf}
      aktion={aendereAngebotAktion}
      felder={[]}
      versteckt={{ id, baseVersion: String(version) }}
      vorspann={vorspann}
      absenden="Übernehmen"
      zusatz={(fehler) => <ErmittlungAnsicht eingabe={eingabe} bisher={bisher} felder fehler={fehler} />}
    />
  );
}
