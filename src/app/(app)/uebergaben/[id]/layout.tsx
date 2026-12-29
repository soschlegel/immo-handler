import { EinheitLeiste } from "@/components/rahmen/einheit-leiste";

export default async function Layout({ children, params }: LayoutProps<"/uebergaben/[id]">) {
  return (
    <>
      <EinheitLeiste seite="uebergaben" id={(await params).id} />
      {children}
    </>
  );
}
