import { formatPrice, type CurrencyCode } from "@/lib/catalog";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function emailError(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "Enter an email address.";
  if (!emailPattern.test(trimmed)) return "Enter an email address like name@domain.com.";
  return null;
}

export function formatDiscount(amount: number, currency: CurrencyCode) {
  if (amount === 0) return formatPrice(0, currency);
  return `−${formatPrice(amount, currency)}`;
}
