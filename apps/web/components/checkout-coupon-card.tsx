"use client";

import { CHECKOUT_FIELD_CLASS } from "@/lib/checkout";
import type { ShopCustomer } from "@/lib/order-record";

export function CheckoutCouponCard(props: {
  shopper: ShopCustomer | null;
  couponDraft: string;
  couponMessage: string | null;
  applied: string[];
  onDraftChange: (value: string) => void;
  onApply: () => void;
  onRemove: (code: string) => void;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-[10px] border border-[#dce3ec] bg-white p-5">
      <h2 className="text-[19px] font-bold leading-6.5">Discount coupon</h2>
      <form
        autoComplete="off"
        className="flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          props.onApply();
        }}
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.25">
          <label htmlFor="coupon" className="text-[13px] font-semibold leading-5">
            Coupon code
          </label>
          <input
            id="coupon"
            autoComplete="off"
            disabled={!props.shopper}
            value={props.couponDraft}
            aria-invalid={props.couponMessage ? true : undefined}
            onChange={(event) => props.onDraftChange(event.target.value)}
            placeholder="FURN10"
            className={`${CHECKOUT_FIELD_CLASS} disabled:cursor-not-allowed disabled:bg-[#f4f7fb] disabled:text-[#526173] ${props.couponMessage ? "border-[#b73a4a]" : "border-[#dce3ec] hover:border-[#b7c3d1] disabled:hover:border-[#dce3ec]"}`}
          />
        </div>
        <button
          type="submit"
          disabled={!props.shopper}
          className="w-full cursor-pointer rounded-[7px] border border-[#dce3ec] bg-white px-3.5 py-2.25 text-[13px] font-semibold leading-5 text-[#192432] transition hover:bg-[#f4f7fb] active:bg-[#eaf4ff] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white sm:w-auto"
        >
          Apply
        </button>
      </form>
      {props.couponMessage ? (
        <p className="text-[13px] font-semibold leading-5 text-[#9e2134]">
          {props.couponMessage}
        </p>
      ) : null}
      {props.applied.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {props.applied.map((code, index) => {
            const coupon = props.shopper?.coupons.find((item) => item.code === code);
            return (
              <li
                key={code}
                className="flex items-center justify-between gap-3 rounded-[7px] bg-[#f4f7fb] px-3 py-2"
              >
                <p className="min-w-0 text-[13px] font-semibold leading-5 wrap-break-word text-[#24643d]">
                  {index + 1}. {code}
                  {coupon
                    ? ` · ${coupon.discountPercentage}% off ${coupon.category ?? "every item"}`
                    : ""}
                </p>
                <button
                  type="button"
                  onClick={() => props.onRemove(code)}
                  className="cursor-pointer rounded-[5px] px-1 text-xs font-semibold text-[#005db8] transition hover:text-[#b73a4a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#005db8]"
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-xs leading-4.5 text-[#526173]">
          Add one or more coupons. Each one applies to the amount left after the
          previous coupon.
        </p>
      )}
    </section>
  );
}
