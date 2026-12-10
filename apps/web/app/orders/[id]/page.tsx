import { Suspense } from "react";
import { notFound } from "next/navigation";
import { OrderDetail } from "@/components/order-detail";
import { AppShell } from "@/components/site-header";
import { loadOrder } from "@/lib/orders-api";

export default function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  return (
    <AppShell active={null}>
      <Suspense fallback={<p className="px-4 py-8 text-sm text-[#526173] sm:px-8">Loading order…</p>}>
        <OrderLoader params={params} searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

async function OrderLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { id } = await params;
  const { notice } = await searchParams;
  const result = await loadOrder(id);
  if (!result.ok) notFound();
  return <OrderDetail order={result.value} notice={notice} />;
}
