"use client";

import Image from "next/image";
import type { CartEntry } from "@/lib/cart-entries";

const controlClass =
  "flex size-6 cursor-pointer items-center justify-center rounded-[5px] border border-[#dce3ec] bg-[#f4f7fb] transition hover:border-[#005db8] hover:bg-[#eaf4ff] active:bg-[#d7ebff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]";

export function CartLineRow(props: {
  entry: CartEntry;
  pricing: boolean;
  onIncrement: (productId: string) => void;
  onDecrement: (productId: string) => void;
  onRemove: (productId: string) => void;
}) {
  const { id, name, quantity, amount, art } = props.entry;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <div
          className="flex h-15.5 w-17.5 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: art.artBackground }}
        >
          {art.art ? (
            <Image
              src={art.thumb ?? art.art}
              alt=""
              width={art.thumbWidth ?? art.artWidth ?? 50}
              height={art.thumbHeight ?? art.artHeight ?? 27}
              unoptimized
            />
          ) : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.25">
          <p className="text-sm font-semibold leading-5.25 text-[#192432]">{name}</p>
          <div className="flex items-center gap-2 text-xs font-medium leading-4.5 text-[#005db8]">
            <button
              type="button"
              className={controlClass}
              aria-label={`Decrease ${name} quantity`}
              onClick={() => props.onDecrement(id)}
            >
              −
            </button>
            <span className="min-w-4 text-center tabular-nums">{quantity}</span>
            <button
              type="button"
              className={controlClass}
              aria-label={`Increase ${name} quantity`}
              onClick={() => props.onIncrement(id)}
            >
              +
            </button>
            <button
              type="button"
              className="cursor-pointer rounded-[5px] px-1 transition hover:text-[#b73a4a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
              onClick={() => props.onRemove(id)}
            >
              Remove
            </button>
          </div>
        </div>
        {props.pricing ? (
          <PriceSpinner />
        ) : amount == null ? (
          <p className="shrink-0 text-xs text-[#526173]">Price unavailable</p>
        ) : (
          <p className="shrink-0 text-sm font-semibold leading-5.25 text-[#192432]">
            {amount}
          </p>
        )}
      </div>
      <div className="h-px bg-[#dce3ec]" />
    </div>
  );
}

function PriceSpinner() {
  return (
    <output className="inline-flex h-5.75 shrink-0 items-center" aria-label="Updating price">
      <span className="size-3 animate-spin rounded-full border-2 border-[#005db8] border-t-transparent" />
    </output>
  );
}

export { PriceSpinner };
