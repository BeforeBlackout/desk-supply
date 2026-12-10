import Image from "next/image";

const icons = {
  bag: { src: "/desk-supply/bag.svg", width: 18, height: 18 },
  cart: { src: "/desk-supply/cart.svg", width: 18, height: 18 },
  search: { src: "/desk-supply/search.svg", width: 16, height: 16 },
  close: { src: "/desk-supply/close.svg", width: 18, height: 18 },
  back: { src: "/desk-supply/back.svg", width: 16, height: 16 },
  chevron: { src: "/desk-supply/chevron.svg", width: 16, height: 16 },
  clock: { src: "/desk-supply/clock.svg", width: 16, height: 16 },
  "clock-closed": { src: "/desk-supply/clock-closed.svg", width: 19, height: 19 },
  check: { src: "/desk-supply/check.svg", width: 19, height: 19 },
  email: { src: "/desk-supply/email.svg", width: 17, height: 17 },
  alert: { src: "/desk-supply/alert.svg", width: 19, height: 19 },
  refund: { src: "/desk-supply/refund.svg", width: 19, height: 19 },
  payment: { src: "/desk-supply/payment.svg", width: 18, height: 18 },
  "dot-muted": { src: "/desk-supply/dot-muted.svg", width: 6, height: 6 },
  "dot-amber": { src: "/desk-supply/dot-amber.svg", width: 6, height: 6 },
  "dot-green": { src: "/desk-supply/dot-green.svg", width: 6, height: 6 },
  "dot-red": { src: "/desk-supply/dot-red.svg", width: 6, height: 6 },
  "dot-blue": { src: "/desk-supply/dot-blue.svg", width: 6, height: 6 },
} as const;

export type IconName = keyof typeof icons;

export function Icon({ name, alt = "" }: { name: IconName; alt?: string }) {
  const icon = icons[name];
  return (
    <Image
      src={icon.src}
      alt={alt}
      width={icon.width}
      height={icon.height}
      unoptimized
      className="shrink-0"
      style={{ width: icon.width, height: icon.height }}
    />
  );
}
