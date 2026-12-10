import { CheckoutScreen } from "@/components/checkout-screen";
import { AppShell } from "@/components/site-header";

export default function CheckoutPage() {
  return (
    <AppShell active={null} showCart={false}>
      <CheckoutScreen />
    </AppShell>
  );
}
