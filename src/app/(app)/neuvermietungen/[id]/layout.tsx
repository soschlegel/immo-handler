import { EinheitLeiste } from "@/components/rahmen/einheit-leiste";

export default async function Layout({ children, params }: LayoutProps<"/neuvermietungen/[id]">) {
  return (
    <>
      <EinheitLeiste seite="neuvermietungen" id={(await params).id} />
      {children}
    </>
  );
}
