"use client";

import Image from "next/image";
import { artFor, formatPrice, type CurrencyCode } from "@/lib/catalog";
import { formatDiscount, type CheckoutSummaryLine } from "@/lib/checkout";
import { vatLabel, type ShopCustomer, type ShopQuote } from "@/lib/order-record";

export function CheckoutSummary(props: {
  linesCount: number;
  count: number;
  summaryPending: boolean;
  summaryLines: CheckoutSummaryLine[];
  summaryCurrency: CurrencyCode;
  summaryUpdating: boolean;
  subtotal: string;
  quote: ShopQuote | null;
  quoteMessage: string | null;
  catalogError: string | null;
  pricing: boolean;
  canPlace: boolean;
  placing: boolean;
  placeMessage: string | null;
  emailMessage: string | null;
  shopper: ShopCustomer | null;
  onRetryPricing: () => void;
  onPlaceOrder: () => void;
}) {
  return (
    <aside className="flex w-full shrink-0 flex-col gap-3.75 rounded-[10px] border border-[#dce3ec] bg-white p-5 sm:p-5.5 lg:w-105">
      <h2 className="text-[21px] font-bold leading-7">Order summary</h2>
      <div className="relative flex flex-col gap-3.75">
        {props.linesCount === 0 ? (
          <p className="text-sm leading-5.25 text-[#526173]">Your cart is empty.</p>
        ) : props.summaryPending ? (
          <p className="text-sm leading-5.25 text-[#526173]">
            {props.catalogError ??
              (props.pricing
                ? "Loading products."
                : "These products are unavailable.")}
          </p>
        ) : (
          props.summaryLines.map((line) => {
            const art = artFor(line.productId);
            return (
              <div key={line.productId} className="flex items-center gap-2.5">
                <div
                  className="flex h-10.5 w-12.5 items-center justify-center rounded-lg"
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
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-5.25">
                    {line.name ?? "This product is unavailable."}
                  </p>
                  <p className="text-xs leading-4.5 text-[#526173]">
                    Qty {line.quantity}
                  </p>
                </div>
                {line.amountMinor != null ? (
                  <p className="shrink-0 text-sm font-semibold leading-5.25">
                    {formatPrice(line.amountMinor / 100, props.summaryCurrency)}
                  </p>
                ) : null}
              </div>
            );
          })
        )}
        <div className="h-px bg-[#dce3ec]" />
        <div className="flex flex-col gap-3.75">
          <SummaryLine label="Subtotal" value={props.subtotal} />
          <SummaryLine
            label="Discount"
            value={formatDiscount(
              (props.quote?.discountTotalMinor ?? 0) / 100,
              props.summaryCurrency,
            )}
          />
          {props.quote ? (
            <>
              <SummaryLine
                label={vatLabel(
                  props.quote.deliveryCountry,
                  props.quote.vatRatePercent,
                )}
                value={formatPrice(
                  props.quote.vatTotalMinor / 100,
                  props.summaryCurrency,
                )}
              />
              <div className="h-px bg-[#dce3ec]" />
              <div className="flex items-center justify-between">
                <p className="text-[17px] font-semibold leading-6">Total payable</p>
                <p className="text-2xl font-bold leading-7.75">
                  {formatPrice(
                    props.quote.totalPayableMinor / 100,
                    props.summaryCurrency,
                  )}
                </p>
              </div>
            </>
          ) : (
            <p className="text-xs leading-4.5 text-[#526173]">
              {props.quoteMessage ??
                "VAT and the total payable appear when the email matches one customer."}
            </p>
          )}
        </div>
        {props.summaryUpdating ? (
          <output
            className="absolute inset-0 z-10 flex items-center justify-center bg-white/80"
            aria-label="Calculating new total"
          >
            <span className="size-5 animate-spin rounded-full border-2 border-[#005db8] border-t-transparent" />
          </output>
        ) : null}
      </div>
      {props.catalogError ? (
        <button
          type="button"
          className="w-fit text-[13px] font-semibold text-[#005db8]"
          onClick={props.onRetryPricing}
        >
          Retry prices
        </button>
      ) : null}
      <button
        type="button"
        disabled={!props.canPlace}
        onClick={props.onPlaceOrder}
        className={
          props.canPlace
            ? "flex w-full cursor-pointer items-center justify-center rounded-[7px] bg-[#005db8] px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-white transition hover:bg-[#004e9a] active:bg-[#004480] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
            : "flex w-full cursor-not-allowed items-center justify-center rounded-[7px] bg-[#e8edf3] px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-[#526173]"
        }
      >
        {props.placing ? "Placing order…" : "Place order"}
      </button>
      <p
        className={`text-xs leading-4.5 ${props.placeMessage || props.quoteMessage ? "text-[#9e2134]" : "text-[#526173]"}`}
      >
        {props.count === 0
          ? "Add a product before placing your order."
          : props.placeMessage
            ? props.placeMessage
            : props.quoteMessage
              ? props.quoteMessage
              : props.emailMessage
                ? props.emailMessage
                : props.shopper
                  ? "You’ll have 10 minutes to complete payment after placing your order."
                  : "Enter an email that matches one customer to place your order."}
      </p>
    </aside>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm leading-5.25">
      <p className="text-[#526173]">{label}</p>
      <p className="font-medium text-[#192432]">{value}</p>
    </div>
  );
}
