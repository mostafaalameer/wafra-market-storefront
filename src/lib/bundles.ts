export interface StorefrontBundleItem {
  id?: string;
  productId: string;
  quantity: number;
  productName?: string;
  barcode?: string;
  retailPrice?: number;
  imageUrl?: string | null;
}

export interface StorefrontBundleOffer {
  id: string;
  title: string;
  description?: string | null;
  bundlePrice: number;
  regularTotal?: number;
  savingsAmount?: number;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  items: StorefrontBundleItem[];
}

export interface AppliedBundleMatch {
  bundleId: string;
  title: string;
  bundlePrice: number;
  regularBundlePrice: number;
  setsMatched: number;
  savingsPerSet: number;
  totalSavings: number;
}

export interface NearBundleHint {
  bundleId: string;
  title: string;
  bundlePrice: number;
  missingSummary: string;
  missingCount: number;
}

export interface BundleEvaluationResult {
  originalSubtotal: number;
  totalBundleDiscount: number;
  discountedSubtotal: number;
  appliedBundles: AppliedBundleMatch[];
  productDiscountMap: Record<string, number>;
  nearHints: NearBundleHint[];
}

function roundMoney(v: number): number {
  return Number((Number(v) || 0).toFixed(2));
}

function roundQty(v: number): number {
  return Number((Number(v) || 0).toFixed(3));
}

/**
 * Pure bundle/combo offer evaluator shared across Storefront CartDrawer UI and /api/public/orders.
 * Supports single-product packs (e.g. 5× juice) and multi-product combos (e.g. 1× oil + 2× pasta).
 */
export function evaluateStorefrontBundles(
  lines: Array<{ productId: string; quantity: number; unitPrice: number }>,
  bundles: StorefrontBundleOffer[],
  now = new Date()
): BundleEvaluationResult {
  let originalSubtotal = 0;
  const qtyByProduct = new Map<string, number>();
  const valByProduct = new Map<string, number>();

  for (const line of lines) {
    const qty = roundQty(line.quantity);
    const price = Number(line.unitPrice) || 0;
    if (!(qty > 0) || !(price >= 0)) continue;
    originalSubtotal += qty * price;
    qtyByProduct.set(line.productId, roundQty((qtyByProduct.get(line.productId) || 0) + qty));
    valByProduct.set(line.productId, (valByProduct.get(line.productId) || 0) + qty * price);
  }
  originalSubtotal = roundMoney(originalSubtotal);

  const unitPriceByProduct = new Map<string, number>();
  for (const [productId, totalQty] of Array.from(qtyByProduct.entries())) {
    const totalVal = valByProduct.get(productId) || 0;
    unitPriceByProduct.set(productId, totalQty > 0 ? totalVal / totalQty : 0);
  }

  const nowMs = now.getTime();
  const candidates: Array<{
    bundle: StorefrontBundleOffer;
    regularTotal: number;
    savingsPerSet: number;
  }> = [];
  const nearHints: NearBundleHint[] = [];

  for (const bundle of bundles || []) {
    if (!bundle || !bundle.isActive || !Array.isArray(bundle.items) || bundle.items.length === 0) {
      continue;
    }
    const startMs = Date.parse(bundle.startsAt);
    const endMs = Date.parse(bundle.endsAt);
    if (isNaN(startMs) || isNaN(endMs) || nowMs < startMs || nowMs >= endMs) continue;
    const bundlePrice = roundMoney(bundle.bundlePrice);
    if (!(bundlePrice > 0)) continue;

    let allPresent = true;
    let regularTotal = 0;
    let hasAnyInCart = false;
    let missingCount = 0;
    const missingParts: string[] = [];

    for (const item of bundle.items) {
      const reqQty = roundQty(item.quantity);
      const avail = qtyByProduct.get(item.productId) || 0;
      if (avail > 0) hasAnyInCart = true;
      const itemPrice = unitPriceByProduct.get(item.productId) ?? Number(item.retailPrice || 0);
      regularTotal += reqQty * itemPrice;

      if (!(reqQty > 0) || avail + 1e-6 < reqQty) {
        allPresent = false;
        const missing = roundQty(Math.max(0, reqQty - avail));
        missingCount += missing;
        missingParts.push(`${missing}× ${item.productName || 'صنف'}`);
      }
    }

    regularTotal = roundMoney(regularTotal);
    const savingsPerSet = roundMoney(regularTotal - bundlePrice);
    if (allPresent && savingsPerSet > 0) {
      candidates.push({ bundle, regularTotal, savingsPerSet });
    } else if (hasAnyInCart && !allPresent && missingParts.length > 0 && missingParts.length <= 2) {
      nearHints.push({
        bundleId: bundle.id,
        title: bundle.title,
        bundlePrice,
        missingSummary: missingParts.join(' + '),
        missingCount: roundQty(missingCount),
      });
    }
  }

  candidates.sort((a, b) => b.savingsPerSet - a.savingsPerSet);

  const remainingQty = new Map<string, number>(qtyByProduct);
  const appliedBundles: AppliedBundleMatch[] = [];
  const productDiscountMap: Record<string, number> = {};
  let totalBundleDiscount = 0;

  for (const { bundle, regularTotal, savingsPerSet } of candidates) {
    let setsMatched = Infinity;
    for (const item of bundle.items) {
      const reqQty = roundQty(item.quantity);
      const rem = remainingQty.get(item.productId) || 0;
      const sets = Math.floor((rem + 1e-6) / reqQty);
      if (sets < setsMatched) setsMatched = sets;
    }
    if (!Number.isFinite(setsMatched) || setsMatched <= 0) continue;

    const totalSavings = roundMoney(savingsPerSet * setsMatched);
    appliedBundles.push({
      bundleId: bundle.id,
      title: bundle.title,
      bundlePrice: roundMoney(bundle.bundlePrice),
      regularBundlePrice: regularTotal,
      setsMatched,
      savingsPerSet,
      totalSavings,
    });
    totalBundleDiscount = roundMoney(totalBundleDiscount + totalSavings);

    let allocated = 0;
    for (let i = 0; i < bundle.items.length; i++) {
      const item = bundle.items[i];
      const reqQty = roundQty(item.quantity);
      const usedQty = roundQty(reqQty * setsMatched);
      remainingQty.set(
        item.productId,
        Math.max(0, roundQty((remainingQty.get(item.productId) || 0) - usedQty))
      );

      const itemShareVal = reqQty * (unitPriceByProduct.get(item.productId) || 0);
      const share =
        i === bundle.items.length - 1
          ? roundMoney(totalSavings - allocated)
          : regularTotal > 0
            ? roundMoney((itemShareVal / regularTotal) * totalSavings)
            : 0;
      allocated = roundMoney(allocated + share);
      productDiscountMap[item.productId] = roundMoney(
        (productDiscountMap[item.productId] || 0) + share
      );
    }
  }

  return {
    originalSubtotal,
    totalBundleDiscount,
    discountedSubtotal: Math.max(0, roundMoney(originalSubtotal - totalBundleDiscount)),
    appliedBundles,
    productDiscountMap,
    nearHints: appliedBundles.length > 0 ? [] : nearHints.slice(0, 2),
  };
}
