import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckoutScreen } from '@/components/checkout-screen';
import { Icon } from '@/components/icon';
import { AppShell } from '@/components/site-header';

export const metadata: Metadata = {
  title: 'Checkout',
  description:
    'Enter your details and review the total before placing your order.',
};

export default function CheckoutPage() {
  return (
    <AppShell active={null} showCart={false}>
      <section className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-8 sm:py-7 xl:px-14">
        <Link
          href="/"
          className="flex w-fit items-center gap-2 rounded-[7px] text-[13px] font-semibold leading-5 text-[#005db8] transition hover:text-[#004e9a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
        >
          <Icon name="back" alt="" />
          Back to shop
        </Link>
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] font-bold leading-9 text-[#192432] sm:text-4xl sm:leading-10.75">
            Checkout
          </h1>
          <p className="text-[15px] leading-5.5 text-[#526173]">
            Enter your details and review the total before placing your order.
          </p>
        </div>
        <CheckoutScreen />
      </section>
    </AppShell>
  );
}
