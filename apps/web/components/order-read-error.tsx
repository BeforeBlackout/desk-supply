'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

export function OrderReadError({ message, retryHref }: {
  message: string;
  retryHref?: string;
}) {
  const router = useRouter();
  const [retrying, startTransition] = useTransition();

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-col items-start gap-3 px-4 py-8 sm:px-8 xl:px-14">
      <h1 className="text-[28px] font-bold leading-9">Order unavailable</h1>
      <p role="alert" className="text-sm text-[#9e2134]">{message}</p>
      <div className="flex items-center gap-4 text-[13px] font-semibold text-[#005db8]">
        <button
          type="button"
          disabled={retrying}
          onClick={() => startTransition(() => {
            if (retryHref) router.replace(retryHref);
            else router.refresh();
          })}
          className="cursor-pointer rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 hover:bg-[#f4f7fb] disabled:opacity-50"
        >
          {retrying ? 'Retrying…' : 'Retry order read'}
        </button>
        <Link href="/orders">Back to orders</Link>
      </div>
    </section>
  );
}
