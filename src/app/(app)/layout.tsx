import { Rahmen } from "@/components/rahmen/rahmen";
import { akteurFuerSeite } from "@/server/access/akteur";
import { ROLLEN_BEZEICHNUNG, wirksameRolle } from "@/server/access/regeln";
import { zaehleEingang } from "@/server/dienste/eingang";
import { zaehleMeineErinnerungen } from "@/server/dienste/erinnerungen";
import { VERSION } from "@/version";
import { abmelden } from "./aktionen";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const akteur = await akteurFuerSeite();
  const nutzer = {
    name: akteur.nutzer.name,
    email: akteur.nutzer.email,
    rollenBezeichnung: ROLLEN_BEZEICHNUNG[wirksameRolle(akteur)],
  };
  const [eingang, ungelesen] = await Promise.all([zaehleEingang(akteur), zaehleMeineErinnerungen(akteur)]);
  return (
    <Rahmen nutzer={nutzer} abmelden={abmelden} version={VERSION} eingang={eingang} ungelesen={ungelesen}>
      {children}
    </Rahmen>
  );
}
