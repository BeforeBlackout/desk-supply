import { ProductCatalog } from "@/components/product-catalog";
import { AppShell } from "@/components/site-header";

export default function Home() {
  return (
    <AppShell active="shop">
      <ProductCatalog />
    </AppShell>
  );
}
