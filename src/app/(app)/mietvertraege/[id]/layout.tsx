import { EinheitLeiste } from "@/components/rahmen/einheit-leiste";

export default async function Layout({ children, params }: LayoutProps<"/mietvertraege/[id]">) {
  return (
    <>
      <EinheitLeiste seite="mietvertraege" id={(await params).id} />
      {children}
    </>
  );
}
