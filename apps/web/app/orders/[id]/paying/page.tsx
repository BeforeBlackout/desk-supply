import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { PaymentProcessingScreen } from '@/components/payment-processing-screen';
import { OrderReadError } from '@/components/order-read-error';
import { formatPrice } from '@/lib/catalog';
import { loadOrder } from '@/lib/orders-api';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Payment #${id}`,
    description: `Recording payment for order ${id}.`,
  };
}

export default function PayingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ outcome?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <p className="px-6 py-16 text-center text-sm text-[#526173]">
          Recording payment…
        </p>
      }
    >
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
  if (outcome !== 'success' && outcome !== 'failure') redirect(`/orders/${id}`);
  const result = await loadOrder(id, true);
  if (!result.ok) {
    if (result.kind === 'not_found') notFound();
    // Retry on the detail route so a read cannot restart this route's automatic payment.
    return (
      <main>
        <OrderReadError message={result.message} retryHref={`/orders/${id}?fresh=1`} />
      </main>
    );
  }
  if (!result.value.actions.includes('pay') || Date.parse(result.value.expiresAt) <= Date.now()) redirect(`/orders/${id}`);
  return (
    <PaymentProcessingScreen
      key={`${id}:${outcome}`}
      orderId={result.value.id}
      outcome={outcome}
      expiresAt={result.value.expiresAt}
      amountLabel={formatPrice(
        result.value.totalPayableMinor / 100,
        result.value.currency,
      )}
    />
  );
}
