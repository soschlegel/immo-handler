import {
  BookOpen,
  Building2,
  Calculator,
  ClipboardCheck,
  Contact,
  DoorOpen,
  FileSignature,
  FileText,
  Landmark,
  Mail,
  Receipt,
  UserRound,
  UserRoundSearch,
  type LucideIcon,
} from "lucide-react";

/** Symbol je Quelle der Suche (`QUELLEN` in src/server/suche/quellen.ts). */
export const QUELLEN_SYMBOLE: Record<string, LucideIcon> = {
  dokumente: FileText,
  emails: Mail,
  mieter: UserRound,
  interessenten: UserRoundSearch,
  kontakte: Contact,
  wohnobjekte: Building2,
  wohnungen: DoorOpen,
  hausverwaltungen: Landmark,
  abrechnungen: Calculator,
  buchungen: Receipt,
  aufgaben: ClipboardCheck,
  vertraege: FileSignature,
  wissen: BookOpen,
};
