import { EinheitLeiste } from "@/components/rahmen/einheit-leiste";

export default async function Layout({ children, params }: LayoutProps<"/wohnungen/[id]">) {
  return (
    <>
      <EinheitLeiste seite="wohnungen" id={(await params).id} />
      {children}
    </>
  );
}
