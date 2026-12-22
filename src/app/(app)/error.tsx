"use client";

import { FehlerSeite } from "@/components/ui/fehler-seite";

export default function Fehler({ error, retry }: { error: unknown; retry: () => void }) {
  return <FehlerSeite fehler={error} erneut={retry} />;
}
