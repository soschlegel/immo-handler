import { EinheitLeiste } from "@/components/rahmen/einheit-leiste";

export default async function Layout({ children, params }: LayoutProps<"/mietverhaeltnisse/[id]">) {
  return (
    <>
      <EinheitLeiste seite="mietverhaeltnisse" id={(await params).id} />
      {children}
    </>
  );
}
