import { EinheitLeiste } from "@/components/rahmen/einheit-leiste";

export default async function Layout({ children, params }: LayoutProps<"/aufhebungsvertraege/[id]">) {
  return (
    <>
      <EinheitLeiste seite="aufhebungsvertraege" id={(await params).id} />
      {children}
    </>
  );
}
