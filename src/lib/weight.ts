/**
 * Shared weight calculation & formatting utilities for products sold by weight (كجم / جرام / ميزان).
 */

export function isWeighedProduct(
  product?: { weightUnit?: string | null } | null
): boolean {
  if (!product) return false;
  const unit = (product.weightUnit || '').trim();
  return (
    /^(كجم|كيلو|كيلوجرام|جرام|جم|وزن|ميزان|kg|g|gram|kilogram)$/i.test(unit) ||
    /(كجم|كيلو|جرام|وزن|ميزان|\bkg\b)/i.test(unit)
  );
}

export function formatWeightGrams(quantityKg: number): string {
  const cleanKg = Math.max(0, Number(quantityKg) || 0);
  const grams = Math.round(cleanKg * 1000);
  if (grams <= 0) return '0 جم';
  if (grams < 1000) {
    return `${grams} جم`;
  }
  const kgDisplay = Number(cleanKg.toFixed(2));
  return `${kgDisplay} كجم (${grams} جم)`;
}

export function calculateWeightFromMoney(
  amountEgp: number,
  pricePerKg: number
): {
  amountEgp: number;
  weightKg: number;
  weightGrams: number;
  formattedGrams: string;
} {
  const cleanAmount = Math.max(0, Number(amountEgp) || 0);
  const cleanPrice = Math.max(0, Number(pricePerKg) || 0);
  if (cleanPrice <= 0 || cleanAmount <= 0) {
    return {
      amountEgp: 0,
      weightKg: 0,
      weightGrams: 0,
      formattedGrams: '0 جم',
    };
  }
  const weightKg = Number((cleanAmount / cleanPrice).toFixed(3));
  const weightGrams = Math.round(weightKg * 1000);
  return {
    amountEgp: Number(cleanAmount.toFixed(2)),
    weightKg,
    weightGrams,
    formattedGrams: formatWeightGrams(weightKg),
  };
}

export function formatOrderItemQty(
  quantity: number,
  weightUnit?: string | null
): string {
  const num = Number(quantity) || 0;
  if (isWeighedProduct({ weightUnit }) || Math.abs(num - Math.round(num)) > 0.0001) {
    return formatWeightGrams(num);
  }
  return `× ${num}`;
}
