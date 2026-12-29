// Reiter „Geld“ des Mietverhältnisses (Paket „mietreiter“): Mietkonto, Mahnungen, Abrechnungen und Mietanpassung, daneben Miete (Stufen),
// Kaution und das Konto des Mieters für Guthaben und Rückzahlung.

import { KautionBereich } from "@/components/kaution/kaution-bereich";
import { MahnBereich } from "@/components/kaution/mahn-bereich";
import { MietanpassungBereich } from "@/components/mieterhoehung/mietanpassung-bereich";
import { MietkontoBereich } from "@/components/mietkonto/mietkonto-bereich";
import { MietstufenKarte } from "@/components/mietkonto/mietstufen-karte";
import { Abschnitt } from "@/components/ui/abschnitt";
import { MieterBankKarte } from "@/components/wohnungsgeber/mieter-bank-karte";
import { holeKaution } from "@/server/dienste/kaution";
import { holeMahnStand } from "@/server/dienste/mahnwesen";
import { holeMailStand } from "@/server/dienste/mail-listen";
import { holeMieterBank } from "@/server/dienste/mieter-bank";
import { listeMieterhoehungen } from "@/server/dienste/mieterhoehungen";
import { holeMietanpassung } from "@/server/dienste/mietanpassung";
import { holeUnterschriftWahl } from "@/server/dienste/unterschrift-einsetzen";
import { anschriftHinweis } from "./anschrift";
import type { MvAngaben } from "./mietverhaeltnis";
import { Abrechnungen } from "./reiter-weitere";

export async function ReiterGeld(a: MvAngaben) {
  const { akteur, mv, rechte, mensch, heute, mietkonto } = a;
  const bearbeiten = rechte.schreiben && mensch;
  const [kaution, mahnStand, mietanpassung, mieterhoehungen, mieterBank, unterschrift] = await Promise.all([
    holeKaution(akteur, mv.id),
    holeMahnStand(akteur, mv.id),
    holeMietanpassung(akteur, mv.id),
    listeMieterhoehungen(akteur, mv.id),
    bearbeiten ? holeMieterBank(akteur, mv.id) : undefined,
    bearbeiten ? holeUnterschriftWahl(akteur, { wohnungId: mv.wohnung.id }) : null,
  ]);
  const mail = await holeMailStand(akteur, [kaution.angaben?.abrechnungDokumentId, ...mahnStand.verlauf.map((m) => m.dokumentId), ...mieterhoehungen.map((m) => m.dokumentId)]);
  return (
    <div className="detail">
      {/* Am Handy zuerst Konto und Mahnungen, wie auf der Übersicht. */}
      <div className="spalten-karte max-lg:order-2">
        <Abschnitt id="miete">
          <MietstufenKarte mietverhaeltnisId={mv.id} beginn={mv.beginn} ende={mv.ende} stufen={mv.mietstufen} schreiben={rechte.schreiben} loeschen={rechte.unterangabeLoeschen} />
        </Abschnitt>
        <Abschnitt id="kaution">
          <KautionBereich mail={mail} k={kaution} abrechenbar={mv.ende !== null} heute={heute} schreiben={rechte.schreiben} loeschen={rechte.unterangabeLoeschen} mensch={mensch} />
        </Abschnitt>
        {mieterBank !== undefined && (
          <Abschnitt id="bankverbindung">
            <MieterBankKarte mietverhaeltnisId={mv.id} bank={mieterBank} />
          </Abschnitt>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <Abschnitt id="mietkonto">
          <MietkontoBereich daten={mietkonto} wohnungId={mv.wohnung.id} schreiben={rechte.schreiben} loeschen={rechte.unterangabeLoeschen} mensch={mensch} />
        </Abschnitt>
        <Abschnitt id="mahnungen" className="empty:hidden">
          <MahnBereich stand={mahnStand} mietverhaeltnisId={mv.id} heute={heute} schreiben={rechte.schreiben} mensch={mensch} anschriftHinweis={anschriftHinweis(mv, heute)} mail={mail} unterschrift={unterschrift} />
        </Abschnitt>
        <Abrechnungen {...a} />
        {mietkonto.konto && (
          <Abschnitt id="mietanpassung">
            <MietanpassungBereich stand={mietanpassung} schreiben={mieterhoehungen} heute={heute} bearbeiten={bearbeiten} mail={mail} />
          </Abschnitt>
        )}
      </div>
    </div>
  );
}
