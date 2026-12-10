'use client';

import React, { memo, useMemo, useState } from 'react';
import Image from 'next/image';
import { Plus, Minus, Flame, Scale, Trash2 } from 'lucide-react';
import { StorefrontProduct } from '@/types/storefront';
import { isDirectOptimizedImageUrl, resolveProductImageCandidates } from '@/lib/api';
import { formatWeightGrams, isWeighedProduct } from '@/lib/weight';

interface ProductCardProps {
  product: StorefrontProduct;
  quantityInCart: number;
  onAdd: (product: StorefrontProduct) => void;
  onUpdateQuantity: (productId: string, quantity: number) => void;
}

function ProductCardInner({
  product,
  quantityInCart,
  onAdd,
  onUpdateQuantity,
}: ProductCardProps) {
  const [candidateIdx, setCandidateIdx] = useState(0);

  const imageCandidates = useMemo(
    () => resolveProductImageCandidates(product),
    [product]
  );
  const displayImageUrl =
    imageCandidates[Math.min(candidateIdx, imageCandidates.length - 1)];

  const availableStock = Number(
    product.availableStock ?? product.availableQuantity ?? 0
  );
  const minAlert = Number(product.minStockAlert ?? 5);
  const isOutOfStock = !product.inStock || availableStock <= 0;
  const weighed = isWeighedProduct(product);
  const minWeightAmt = Number(product.minWeightOrderAmount ?? 0);
  const isLowStock = !isOutOfStock && availableStock <= minAlert;
  const reachedMaxStock = quantityInCart >= availableStock;

  const hasDiscount = Boolean(
    product.isOffer &&
      product.originalPrice &&
      product.originalPrice > product.retailPrice
  );
  const displayPrice = weighed ? product.retailPrice / 4 : product.retailPrice;
  const displayOriginalPrice =
    hasDiscount && product.originalPrice
      ? weighed
        ? product.originalPrice / 4
        : product.originalPrice
      : null;

  return (
    <article
      className={`group relative rounded-2xl border bg-brand-surface transition-all duration-200 flex flex-col overflow-hidden select-none ${
        quantityInCart > 0
          ? 'border-brand-primary shadow-md ring-1 ring-brand-primary/20'
          : 'border-brand-border shadow-sm hover:shadow-md'
      } ${isOutOfStock ? 'opacity-75' : 'hover:-translate-y-0.5'}`}
    >
      {/* Product Image Container (R2 Pure-White Studio Packshot) */}
      <div className="relative aspect-square w-full bg-white border-b border-brand-border/60 overflow-hidden">
        <Image
          src={displayImageUrl}
          alt={product.name}
          fill
          sizes="(max-width: 640px) 184px, 214px"
          quality={75}
          loading="lazy"
          unoptimized={isDirectOptimizedImageUrl(displayImageUrl)}
          onError={() => {
            if (candidateIdx < imageCandidates.length - 1) {
              setCandidateIdx((prev) => prev + 1);
            }
          }}
          className={`object-contain p-1.5 transition-transform duration-300 ${
            isOutOfStock ? 'grayscale contrast-75' : 'group-hover:scale-105'
          }`}
        />

        {/* Offer / Discount Badge */}
        {hasDiscount && (
          <span className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black brand-cta-gradient">
            <Flame className="w-3 h-3 fill-current" aria-hidden="true" />
            {product.offerBadge || `خصم ${product.discountPercent}%`}
          </span>
        )}

        {/* Stock Badge ("متوفر" / "متبقي X ...") */}
        {!isOutOfStock && (
          <span
            className={`absolute bottom-2.5 right-2.5 z-10 px-2 py-0.5 rounded-md text-[10px] font-extrabold border backdrop-blur-xs shadow-2xs ${
              isLowStock
                ? 'bg-amber-50/95 text-amber-800 border-amber-300'
                : 'bg-emerald-50/95 text-emerald-700 border-emerald-200'
            }`}
          >
            {isLowStock
              ? weighed
                ? `متبقي ${formatWeightGrams(availableStock)} فقط`
                : `متبقي ${availableStock} قطع فقط`
              : 'متوفر'}
          </span>
        )}

        {/* Out of Stock Overlay */}
        {isOutOfStock && (
          <div className="absolute inset-0 z-20 bg-white/75 backdrop-blur-[1.5px] flex items-center justify-center p-2">
            <span className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-extrabold border border-slate-800 shadow-md">
              نفذت الكمية
            </span>
          </div>
        )}

        {/* Quick Action: Circular Brand "+" Button / Stepper for Piece Products */}
        {!isOutOfStock && !weighed && (
          <div className="absolute bottom-2 left-2 z-10">
            {quantityInCart === 0 ? (
              <button
                type="button"
                onClick={() => onAdd(product)}
                aria-label={`أضف ${product.name} للسلة`}
                className="w-9 h-9 rounded-full active:scale-90 ring-2 ring-white shadow-md brand-cta-gradient flex items-center justify-center transition-all duration-150 hover:scale-105"
              >
                <Plus className="w-5 h-5 stroke-[2.75]" aria-hidden="true" />
              </button>
            ) : (
              <div
                key="stepper-pill"
                className="animate-spring-pop flex items-center gap-1 rounded-full p-1 ring-2 ring-white shadow-md brand-cta-gradient"
              >
                <button
                  type="button"
                  onClick={() => onUpdateQuantity(product.id, quantityInCart - 1)}
                  aria-label={`تقليل كمية ${product.name}`}
                  className="w-7 h-7 rounded-full bg-white text-brand-primary shadow-xs active:scale-90 flex items-center justify-center transition-transform"
                >
                  <Minus className="w-3.5 h-3.5 stroke-[2.75]" aria-hidden="true" />
                </button>
                <span
                  className="min-w-[20px] text-center font-black text-xs text-brand-on-primary"
                  aria-live="polite"
                >
                  {quantityInCart}
                </span>
                <button
                  type="button"
                  onClick={() => onAdd(product)}
                  disabled={reachedMaxStock}
                  aria-label={`زيادة كمية ${product.name}`}
                  className="w-7 h-7 rounded-full bg-white text-brand-primary shadow-xs disabled:opacity-40 active:scale-90 flex items-center justify-center transition-transform"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.75]" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Product Info Body (unit badge hidden as requested) */}
      <div className="p-3 flex-1 flex flex-col justify-between gap-2 bg-brand-surface">
        <div>
          <h3 className="font-extrabold text-brand-white text-xs sm:text-sm leading-snug line-clamp-2">
            {product.name}
          </h3>
        </div>

        <div className="space-y-2">
          {/* Price Row in EGP (with strikethrough if promotional offer is active) */}
          <div className="pt-1 border-t border-brand-border/70 flex items-baseline justify-between gap-1">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <div className="flex items-baseline gap-0.5">
                <span className="text-base sm:text-lg font-black text-brand-highlight">
                  {displayPrice.toFixed(2)}
                </span>
                <span className="text-[11px] font-extrabold text-brand-highlight">
                  {weighed ? 'ج.م / 250 جم' : 'ج.م'}
                </span>
              </div>

              {displayOriginalPrice !== null && (
                <span className="text-[11px] font-semibold line-through text-brand-muted">
                  {displayOriginalPrice.toFixed(2)}
                </span>
              )}
            </div>

            {weighed && minWeightAmt > 0 && (
              <span className="text-[10px] font-bold text-brand-highlight shrink-0">
                حد أدنى {minWeightAmt} ج.م
              </span>
            )}
          </div>

          {/* Clear labeled CTA button for products sold by weight */}
          {!isOutOfStock && weighed && (
            quantityInCart === 0 ? (
              <button
                type="button"
                onClick={() => onAdd(product)}
                aria-label={`حدد الوزن لـ ${product.name}`}
                className="w-full py-2 px-3 rounded-xl brand-cta-gradient text-xs font-black inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform shadow-sm"
              >
                <Scale className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>حدد الوزن</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onAdd(product)}
                  aria-label={`تعديل وزن ${product.name}`}
                  className="flex-1 py-2 px-2.5 rounded-xl brand-cta-gradient text-[11px] font-black inline-flex items-center justify-center gap-1 active:scale-[0.98] transition-transform shadow-sm truncate"
                >
                  <Scale className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{formatWeightGrams(quantityInCart)} • تعديل</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateQuantity(product.id, 0)}
                  aria-label={`إزالة ${product.name} من السلة`}
                  className="w-8 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )
          )}
        </div>
      </div>
    </article>
  );
}

export const ProductCard = memo(ProductCardInner);
