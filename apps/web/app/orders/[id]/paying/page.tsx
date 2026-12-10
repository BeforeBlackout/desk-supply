import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { PaymentProcessingScreen } from "@/components/payment-processing-screen";
import { formatPrice } from "@/lib/catalog";
import { loadOrder } from "@/lib/orders-api";

export default function PayingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ outcome?: string }>;
}) {
  return (
    <Suspense fallback={<p className="px-6 py-16 text-center text-sm text-[#526173]">Recording payment…</p>}>
      <PayingLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PayingLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ outcome?: string }>;
}) {
  const { id } = await params;
  const { outcome } = await searchParams;
  if (outcome !== "success" && outcome !== "failure") redirect(`/orders/${id}`);
  const result = await loadOrder(id);
  if (!result.ok) notFound();
  if (!result.value.actions.includes("pay")) redirect(`/orders/${id}`);
  return (
    <PaymentProcessingScreen
      orderId={result.value.id}
      outcome={outcome}
      amountLabel={formatPrice(result.value.totalPayableMinor / 100, result.value.currency)}
    />
  );
}
