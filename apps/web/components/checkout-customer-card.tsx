"use client";

import { CHECKOUT_FIELD_CLASS } from "@/lib/checkout";
import { countryName, type ShopCustomer } from "@/lib/order-record";

export function CheckoutCustomerCard(props: {
  email: string;
  emailMessage: string | null;
  lookingUp: boolean;
  shopper: ShopCustomer | null;
  onEmailChange: (value: string) => void;
  onEmailBlur: () => void;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-[10px] border border-[#dce3ec] bg-white p-5">
      <h2 className="text-[19px] font-bold leading-6.5">Customer details</h2>
      <div className="flex flex-col gap-1.25">
        <label htmlFor="email" className="text-[13px] font-semibold leading-5">
          Email address
        </label>
        <div className="relative">
          <input
            id="email"
            type="email"
            autoComplete="off"
            value={props.email}
            aria-invalid={props.emailMessage ? true : undefined}
            aria-busy={props.lookingUp || undefined}
            onChange={(event) => props.onEmailChange(event.target.value)}
            onBlur={props.onEmailBlur}
            placeholder="name@domain.com"
            className={`${CHECKOUT_FIELD_CLASS} pr-10 ${props.emailMessage ? "border-[#b73a4a]" : "border-[#dce3ec] hover:border-[#b7c3d1]"}`}
          />
          {props.lookingUp ? (
            <output
              className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2"
              aria-label="Looking up customer"
            >
              <span className="block size-4 animate-spin rounded-full border-2 border-[#005db8] border-t-transparent" />
            </output>
          ) : null}
        </div>
        <p
          className={`text-xs leading-4.5 ${props.emailMessage ? "text-[#9e2134]" : "text-[#526173]"}`}
        >
          {props.emailMessage ??
            (props.lookingUp
              ? "Looking up customer…"
              : props.shopper
                ? props.shopper.name
                : "Enter the email address for this order.")}
        </p>
      </div>
      {props.shopper ? (
        <div className="flex flex-col gap-1.25">
          <p className="text-[13px] font-semibold leading-5">Delivery country</p>
          <p className="text-sm leading-5.25 text-[#192432]">
            {countryName[props.shopper.deliveryCountry]}
          </p>
        </div>
      ) : null}
    </section>
  );
}
