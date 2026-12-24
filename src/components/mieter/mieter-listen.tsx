// Listen des Mieter-Bereichs (nur Anzeige). Dateien kommen ausschließlich über /api/mein/…

import { Download, ExternalLink, FileImage, FileText, Mail, MapPin, Phone, Smartphone } from "lucide-react";
import Link from "next/link";
import { ergebnisText, STATUS } from "@/components/abrechnungen/felder";
import { groesseText, KATEGORIE_BEZEICHNUNG } from "@/components/dokumente/felder";
import { Abzeichen } from "@/components/ui/abzeichen";
import { KopfZelle, Tabelle, TabellenKopf, TabellenRumpf, Zeile, Zelle } from "@/components/ui/tabelle";
import { imBrowserAnzeigbar } from "@/lib/dateitypen";
import { formatiereDatum } from "@/lib/datum";
import { ART_BEZEICHNUNG, type VertragsdokumentArt } from "@/lib/mietvertrag/unterschrift";
import { kontaktAnzeigeName, KONTAKT_ROLLE_BEZEICHNUNG, type KontaktRolle } from "@/lib/kontakt-rolle";

export interface MeinDokument {
  id: string;
  titel: string;
  kategorie: string;
  datum: Date | null;
  dateiname: string;
  mimeTyp: string;
  groesse: number;
  wohnobjektId: string | null;
  abrechnung: { id: string; jahr: number } | null;
  /** Paket „vertrag“ */
  vertragsunterschrift?: { art: VertragsdokumentArt; unterschriebenAm: Date } | null;
  mietvertragsentwuerfe?: { id: string }[];
}

/** Paket „vertrag“: „Mietvertrag (unterschrieben) · unterschrieben am …“ bzw. Art und Datum; sonst die Kategorie. */
function artText(d: MeinDokument): string {
  const u = d.vertragsunterschrift;
  if (u) return `${ART_BEZEICHNUNG[u.art]} · unterschrieben am ${formatiereDatum(u.unterschriebenAm)}`;
  if (d.mietvertragsentwuerfe && d.mietvertragsentwuerfe.length > 0) return "Mietvertrag (Fassung ohne Unterschrift)";
  return KATEGORIE_BEZEICHNUNG[d.kategorie];
}

export function dateiPfad(id: string): string {
  return `/api/mein/dokumente/${id}/datei`;
}

function herkunft(d: MeinDokument): string {
  if (d.abrechnung) return `Nebenkostenabrechnung ${d.abrechnung.jahr}`;
  if (d.wohnobjektId) return "für alle Mieter des Hauses";
  return "Ihr Mietverhältnis";
}

export function MeineDokumente({ dokumente }: { dokumente: MeinDokument[] }) {
  if (dokumente.length === 0) {
    return <p className="py-6 text-sm text-gedaempft">Es sind noch keine Dokumente für Sie freigegeben.</p>;
  }
  return (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          <KopfZelle>Dokument</KopfZelle>
          <KopfZelle className="hidden sm:table-cell">Datum</KopfZelle>
          <KopfZelle rechts>
            <span className="sr-only">Öffnen</span>
          </KopfZelle>
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {dokumente.map((d) => {
          const Icon = d.mimeTyp.startsWith("image/") ? FileImage : FileText;
          const ansehen = imBrowserAnzeigbar(d.mimeTyp);
          return (
            <Zeile key={d.id}>
              <Zelle className="max-w-0 min-w-48 sm:max-w-none">
                <div className="flex items-start gap-2.5">
                  <Icon className="mt-0.5 size-4 shrink-0 text-gedaempft" aria-hidden />
                  <div className="min-w-0">
                    {/* Am Handy umbrechen statt abschneiden: Titel und Datum sollen ganz lesbar sein. */}
                    <span className="block font-medium break-words sm:truncate">{d.titel}</span>
                    <span className="block text-xs text-gedaempft sm:truncate">
                      {artText(d)} · {herkunft(d)} · {groesseText(d.groesse)}
                      <span className="sm:hidden">{d.datum ? ` · ${formatiereDatum(d.datum)}` : ""}</span>
                    </span>
                  </div>
                </div>
              </Zelle>
              <Zelle className="hidden text-gedaempft tabular-nums sm:table-cell">{formatiereDatum(d.datum) || "–"}</Zelle>
              <Zelle rechts className="w-px whitespace-nowrap">
                {ansehen && (
                  <a
                    href={dateiPfad(d.id)}
                    target="_blank"
                    rel="noopener"
                    aria-label={`${d.titel} ansehen`}
                    className="inline-flex rounded-md p-1.5 text-gedaempft hover:bg-flaeche-2 hover:text-text"
                  >
                    <ExternalLink className="size-4" aria-hidden />
                  </a>
                )}
                <a
                  href={`${dateiPfad(d.id)}?download=1`}
                  aria-label={`${d.titel} herunterladen`}
                  className="inline-flex rounded-md p-1.5 text-gedaempft hover:bg-flaeche-2 hover:text-text"
                >
                  <Download className="size-4" aria-hidden />
                </a>
              </Zelle>
            </Zeile>
          );
        })}
      </TabellenRumpf>
    </Tabelle>
  );
}

export function MeineAbrechnungen({
  mietverhaeltnisId,
  abrechnungen,
}: {
  mietverhaeltnisId: string;
  abrechnungen: { id: string; jahr: number; zeitraumVon: Date; zeitraumBis: Date; status: string; ergebnisCent: number | null }[];
}) {
  if (abrechnungen.length === 0) {
    return <p className="py-6 text-sm text-gedaempft">Es liegen noch keine Nebenkostenabrechnungen vor.</p>;
  }
  return (
    <Tabelle karten>
      <TabellenKopf>
        <tr>
          <KopfZelle>Abrechnung</KopfZelle>
          <KopfZelle className="hidden sm:table-cell">Zeitraum</KopfZelle>
          <KopfZelle rechts>Ergebnis</KopfZelle>
        </tr>
      </TabellenKopf>
      <TabellenRumpf>
        {abrechnungen.map((a) => (
          <Zeile key={a.id}>
            <Zelle>
              <Link
                href={`/mein/${mietverhaeltnisId}/abrechnungen/${a.id}`}
                className="font-medium underline-offset-4 hover:text-akzent hover:underline"
              >
                Nebenkosten {a.jahr}
              </Link>
              {a.status === "ERLEDIGT" && (
                <Abzeichen ton={STATUS.ERLEDIGT.ton} className="ml-2">
                  {STATUS.ERLEDIGT.text}
                </Abzeichen>
              )}
            </Zelle>
            <Zelle className="hidden text-gedaempft tabular-nums sm:table-cell">
              {formatiereDatum(a.zeitraumVon)} – {formatiereDatum(a.zeitraumBis)}
            </Zelle>
            <Zelle rechts className="tabular-nums">
              {ergebnisText(a.ergebnisCent) || "–"}
            </Zelle>
          </Zeile>
        ))}
      </TabellenRumpf>
    </Tabelle>
  );
}

const LINK = "flex min-w-0 items-center gap-1.5 text-gedaempft hover:text-akzent";

export function MeineKontakte({
  kontakte,
}: {
  kontakte: {
    id: string;
    rolle: string;
    bezeichnung: string | null;
    name: string;
    firma: string | null;
    email: string | null;
    telefon: string | null;
    mobil: string | null;
    anschrift: string | null;
  }[];
}) {
  if (kontakte.length === 0) {
    return <p className="py-6 text-sm text-gedaempft">Es sind noch keine Ansprechpartner für Sie freigegeben.</p>;
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {kontakte.map((k) => (
        <li key={k.id} className="rounded-xl border border-rand bg-flaeche p-4 text-sm">
          <p className="text-xs font-medium tracking-wide text-gedaempft uppercase">
            {KONTAKT_ROLLE_BEZEICHNUNG[k.rolle as KontaktRolle] ?? k.rolle}
          </p>
          <p className="mt-1 font-medium break-words">
            {kontaktAnzeigeName(k)}
            {k.bezeichnung && <span className="font-normal text-gedaempft"> · {k.bezeichnung}</span>}
          </p>
          {k.name && k.firma && <p className="text-gedaempft">{k.firma}</p>}
          {k.email && (
            <a href={`mailto:${k.email}`} className={`mt-1 ${LINK} break-all`}>
              <Mail className="size-3.5 shrink-0" aria-hidden />
              {k.email}
            </a>
          )}
          {k.telefon && (
            <a href={`tel:${k.telefon.replace(/[^\d+]/g, "")}`} className={`mt-0.5 ${LINK}`}>
              <Phone className="size-3.5 shrink-0" aria-hidden />
              {k.telefon}
            </a>
          )}
          {k.mobil && (
            <a href={`tel:${k.mobil.replace(/[^\d+]/g, "")}`} className={`mt-0.5 ${LINK}`}>
              <Smartphone className="size-3.5 shrink-0" aria-hidden />
              {k.mobil}
            </a>
          )}
          {k.anschrift && (
            <p className="mt-0.5 flex items-start gap-1.5 whitespace-pre-line text-gedaempft">
              <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {k.anschrift}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
