"use client";

import Image from "next/image";
import { artFor, formatPrice, type CurrencyCode } from "@/lib/catalog";
import type { CatalogRecord } from "@/lib/catalog-record";

export function ProductCard(props: {
  product: CatalogRecord;
  currency: CurrencyCode;
  priority?: boolean;
  onAdd: (productId: string, name: string) => void;
}) {
  const { product, currency } = props;
  const art = artFor(product.id);

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-[11px] border border-[#dce3ec] bg-white transition duration-200 hover:-translate-y-0.5 hover:border-[#c5d0dc] hover:shadow-[0_8px_24px_rgba(20,34,55,0.08)]">
      <div
        className="flex h-34.75 items-center justify-center"
        style={{ backgroundColor: art.artBackground }}
      >
        {art.art ? (
          <Image
            src={art.art}
            alt=""
            width={art.artWidth ?? 220}
            height={art.artHeight ?? 120}
            unoptimized
            loading={props.priority ? "eager" : "lazy"}
            className="transition duration-200 group-hover:scale-105"
          />
        ) : null}
      </div>
      <div className="flex flex-col gap-1.25 px-3.75 py-3">
        <p className="text-[11px] font-medium leading-4.5 text-[#526173]">
          {product.category}
        </p>
        <h3 className="text-base font-semibold leading-5.75 text-[#192432]">
          {product.name}
        </h3>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-bold leading-5.75 text-[#192432]">
              {formatPrice(product.unitNetMinor / 100, currency)}
            </p>
            {!product.convertedFrom ? null : (
              <p className="text-[11px] leading-4.5 text-[#526173]">
                Converted from {product.convertedFrom}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => props.onAdd(product.id, product.name)}
            className="cursor-pointer rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-[#192432] transition hover:border-[#005db8] hover:bg-[#eaf4ff] hover:text-[#005db8] active:bg-[#d7ebff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
          >
            ＋ Add
          </button>
        </div>
      </div>
    </article>
  );
}
