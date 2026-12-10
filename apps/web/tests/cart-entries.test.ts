import { describe, expect, it } from "vitest";
import { buildCartEntries } from "@/lib/cart-entries";
import type { CatalogRecord } from "@/lib/catalog-record";

const keyboard: CatalogRecord = {
  id: "keyboard",
  name: "Compact keyboard",
  shortDescription: "Wireless.",
  category: "electronics",
  unitNetMinor: 7900,
  convertedFrom: null,
};

describe("buildCartEntries", () => {
  it("formats a priced line", () => {
    const entries = buildCartEntries(
      [{ productId: "keyboard", quantity: 2 }],
      [keyboard],
      "GBP",
    );
    expect(entries).toEqual([
      {
        id: "keyboard",
        name: "Compact keyboard",
        quantity: 2,
        amount: "£158.00",
        art: expect.objectContaining({ art: "/desk-supply/keyboard.svg" }),
      },
    ]);
  });

  it("marks a missing product unavailable", () => {
    const entries = buildCartEntries(
      [{ productId: "gone", quantity: 1 }],
      [keyboard],
      "EUR",
    );
    expect(entries).toEqual([
      {
        id: "gone",
        name: "This product is unavailable.",
        quantity: 1,
        amount: null,
        art: expect.objectContaining({ artBackground: "#f4f7fb" }),
      },
    ]);
  });
});
