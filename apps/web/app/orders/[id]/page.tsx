import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { OrderDetail } from '@/components/order-detail';
import { OrderReadError } from '@/components/order-read-error';
import { AppShell } from '@/components/site-header';
import { loadOrder } from '@/lib/orders-api';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Order #${id}`,
    description: `Desk Supply order ${id}.`,
  };
}

export default function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; fresh?: string }>;
}) {
  return (
    <AppShell active={null}>
      <Suspense
        fallback={
          <p className="px-4 py-8 text-sm text-[#526173] sm:px-8">
            Loading order…
          </p>
        }
      >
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
  searchParams: Promise<{ notice?: string; fresh?: string }>;
}) {
  const { id } = await params;
  const { notice, fresh } = await searchParams;
  const result = await loadOrder(id, Boolean(notice) || fresh === '1');
  if (!result.ok) {
    if (result.kind === 'not_found') notFound();
    return <OrderReadError message={result.message} />;
  }
  return <OrderDetail key={id} order={result.value} notice={notice} />;
}
