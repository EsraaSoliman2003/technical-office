import { checkDecimal, cleanDecimal } from "@/lib/numbers";

const hundred = BigInt(100);
const thousand = BigInt(1000);

function scaledInteger(text: string, decimals: number): bigint | null {
  if (checkDecimal(text, decimals) !== "ok") return null;
  const [whole, fraction = ""] = cleanDecimal(text).split(".");
  return BigInt(whole + fraction.padEnd(decimals, "0"));
}

/** Integer cents keep the preview's half-up rounding the same as the API on each material line. */
export function materialCents(quantity: string, unitPrice: string, legacyValue?: number | null): bigint | null {
  if (!quantity && !unitPrice && legacyValue != null) {
    return scaledInteger(legacyValue.toFixed(2), 2);
  }
  const quantityInThousandths = scaledInteger(quantity, 3);
  const priceInCents = scaledInteger(unitPrice, 2);
  if (quantityInThousandths === null || priceInCents === null) return null;
  return (quantityInThousandths * priceInCents + thousand / BigInt(2)) / thousand;
}

export function netPaymentCents(amount: string, materials: bigint): bigint | null {
  const amountInCents = scaledInteger(amount, 2);
  return amountInCents === null ? null : amountInCents - materials;
}

export function amountFromCents(cents: bigint | null): number | null {
  return cents === null ? null : Number(cents) / Number(hundred);
}
