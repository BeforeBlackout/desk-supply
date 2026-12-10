import type { Metadata } from 'next';
import Link from 'next/link';
import { OrdersScreen } from '@/components/orders-screen';
import { AppShell } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'Orders',
  description:
    'View previous orders, track payments, and manage available actions.',
};

export default function OrdersPage() {
  return (
    <AppShell active="orders">
      <section className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-5 px-4 py-6 sm:px-8 xl:px-14 xl:py-7.25">
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-0.75">
            <h1 className="text-[28px] font-bold leading-9 sm:text-4xl sm:leading-10.75">
              Orders
            </h1>
            <p className="text-[15px] leading-5.5 text-[#526173]">
              View previous orders, track payments, and manage available
              actions.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-[#192432] transition hover:border-[#c5d0dc] hover:bg-[#f4f7fb] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
          >
            Browse products
          </Link>
        </div>
        <OrdersScreen />
      </section>
    </AppShell>
  );
}
