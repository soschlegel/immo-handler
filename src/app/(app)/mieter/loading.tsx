import { LadeSkelett } from "@/components/ui/lade-skelett";

// Nur bei Seiten ohne notFound()/redirect() im Seiteninhalt: Mit loading.tsx beginnt die Antwort sofort (Streaming),
// danach ließe sich kein 404-Status und keine Server-Weiterleitung mehr senden.
export default function Laden() {
  return <LadeSkelett />;
}
