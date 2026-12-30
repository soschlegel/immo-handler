import { abmelden } from "@/app/(auth)/abmelden";
import { Rahmen } from "@/components/rahmen/rahmen";
import { VorgangSucheAnbieter } from "@/components/ui/vorgang-suche";
import { ladeVorgaengeAktion } from "./dokumente/vorgang-aktionen";
import { DokumentSucheAnbieter } from "@/components/ui/dokument-suche";
import { ansichtVon } from "@/lib/ansicht/bereiche";
import { akteurFuerSeite } from "@/server/access/akteur";
import { ROLLEN_BEZEICHNUNG, wirksameRolle } from "@/server/access/regeln";
import { zaehleEingang } from "@/server/dienste/eingang";
import { aktualisiereMeineErinnerungenVorgemerkt, zaehleMeineErinnerungen } from "@/server/dienste/erinnerungen";
import { VERSION } from "@/version";
import { sucheDokumenteAktion, verknuepftesDokumentAktion } from "./dokumente/auswahl-aktion";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const akteur = await akteurFuerSeite();
  const nutzer = {
    name: akteur.nutzer.name,
    email: akteur.nutzer.email,
    rollenBezeichnung: ROLLEN_BEZEICHNUNG[wirksameRolle(akteur)],
  };
  // Paket „nachzug“: Merker „Hinweise neu bestimmen“ aus der Sitzungsabfrage – ohne Merker keine weitere Abfrage
  const glocke = async () => {
    if (akteur.art === "sitzung") await aktualisiereMeineErinnerungenVorgemerkt(akteur);
    return zaehleMeineErinnerungen(akteur);
  };
  const [eingang, ungelesen] = await Promise.all([zaehleEingang(akteur), glocke()]);
  return (
    <Rahmen persoenlich={{ ansicht: ansichtVon(akteur), zuschnittVorschlagen: akteur.nutzer.zuschnittVorschlagen ?? true }} nutzer={nutzer} abmelden={abmelden} version={VERSION} eingang={eingang} ungelesen={ungelesen}>
      <DokumentSucheAnbieter suche={sucheDokumenteAktion} verknuepftes={verknuepftesDokumentAktion}>
        <VorgangSucheAnbieter lade={ladeVorgaengeAktion}>{children}</VorgangSucheAnbieter>
      </DokumentSucheAnbieter>
    </Rahmen>
  );
}
