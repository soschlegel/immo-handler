import { EinheitLeiste } from "@/components/rahmen/einheit-leiste";

export default async function Layout({ children, params }: LayoutProps<"/interessenten/[id]">) {
  return (
    <>
      <EinheitLeiste seite="interessenten" id={(await params).id} />
      {children}
    </>
  );
}
