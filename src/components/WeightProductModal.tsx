'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X, Scale, AlertCircle, Check, Trash2 } from 'lucide-react';
import { StorefrontProduct } from '@/types/storefront';
import { resolveProductImage } from '@/lib/api';
import { calculateWeightFromMoney, formatWeightGrams } from '@/lib/weight';

interface WeightProductModalProps {
  product: StorefrontProduct | null;
  currentQuantityKg: number;
  onClose: () => void;
  onConfirm: (product: StorefrontProduct, quantityKg: number) => void;
  onRemove: (productId: string) => void;
}

const DEFAULT_MONEY_PRESETS = [25, 50, 100, 150, 200];

export function WeightProductModal({
  product,
  currentQuantityKg,
  onClose,
  onConfirm,
  onRemove,
}: WeightProductModalProps) {
  const [amountInput, setAmountInput] = useState('');

  const availableKg = Number(
    product?.availableStock ?? product?.availableQuantity ?? 0
  );
  const pricePerKg = Number(product?.retailPrice ?? 0);
  const minAmountEgp = Math.max(0, Number(product?.minWeightOrderAmount ?? 0));
  const maxAllowedEgp = Number((availableKg * pricePerKg).toFixed(2));

  useEffect(() => {
    if (!product) return;
    if (currentQuantityKg > 0 && pricePerKg > 0) {
      const existingAmount = Number((currentQuantityKg * pricePerKg).toFixed(2));
      setAmountInput(String(existingAmount));
    } else {
      const suggested = Math.max(minAmountEgp > 0 ? minAmountEgp : 50, minAmountEgp);
      const capped = maxAllowedEgp > 0 ? Math.min(suggested, maxAllowedEgp) : suggested;
      setAmountInput(String(Number(capped.toFixed(2))));
    }
  }, [product, currentQuantityKg, pricePerKg, minAmountEgp, maxAllowedEgp]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  const parsedAmount = Number(amountInput);
  const calc = useMemo(
    () =>
      calculateWeightFromMoney(
        Number.isFinite(parsedAmount) ? parsedAmount : 0,
        pricePerKg
      ),
    [parsedAmount, pricePerKg]
  );

  const minWeightInfo = useMemo(
    () => calculateWeightFromMoney(minAmountEgp, pricePerKg),
    [minAmountEgp, pricePerKg]
  );

  const presets = useMemo(() => {
    const raw =
      minAmountEgp > 0
        ? Array.from(new Set([minAmountEgp, ...DEFAULT_MONEY_PRESETS])).sort(
            (a, b) => a - b
          )
        : DEFAULT_MONEY_PRESETS;
    return raw.filter(
      (amt) =>
        (minAmountEgp <= 0 || amt >= minAmountEgp) &&
        (maxAllowedEgp <= 0 || amt <= maxAllowedEgp + 0.01)
    );
  }, [minAmountEgp, maxAllowedEgp]);

  if (!product) return null;

  const isInvalidAmount = !Number.isFinite(parsedAmount) || parsedAmount <= 0;
  const isBelowMinimum =
    minAmountEgp > 0 && Number.isFinite(parsedAmount) && parsedAmount + 0.01 < minAmountEgp;
  const isAboveStock =
    Number.isFinite(parsedAmount) &&
    (calc.weightKg > availableKg + 0.0005 ||
      (maxAllowedEgp > 0 && parsedAmount > maxAllowedEgp + 0.05));
  const isTooSmallWeight = !isInvalidAmount && calc.weightGrams < 5;

  const validationError = isInvalidAmount
    ? 'يرجى إدخال المبلغ المطلوب بالجنيه'
    : isBelowMinimum
    ? `الحد الأدنى للشراء لهذا الصنف هو ${minAmountEgp.toFixed(2)} ج.م`
    : isAboveStock
    ? `الكمية تتجاوز المتاح بالمخزون (${formatWeightGrams(availableKg)} • بحد أقصى ${maxAllowedEgp.toFixed(2)} ج.م)`
    : isTooSmallWeight
    ? 'أقل وزن يمكن إضافته هو 5 جم'
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validationError || calc.weightKg <= 0) return;
    onConfirm(product, calc.weightKg);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="weight-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-brand-surface text-brand-white rounded-3xl border border-brand-border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-brand-border flex items-center justify-between gap-2 bg-brand-black/60">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl brand-cta-gradient flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="weight-modal-title" className="text-sm font-black">
                تحديد الكمية بالمبلغ
              </h2>
              <p className="text-[11px] text-brand-muted font-semibold">
                أدخل المبلغ بالجنيه وسنحسب لك الوزن بالجرام تلقائياً
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-full bg-brand-surface border border-brand-border text-brand-muted hover:text-brand-white flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {/* Product Summary */}
          <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-brand-black border border-brand-border">
            <img
              src={resolveProductImage(product)}
              alt={product.name}
              className="w-14 h-14 rounded-xl bg-white object-contain p-1 border border-brand-border shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-0.5">
              <h3 className="text-xs sm:text-sm font-extrabold line-clamp-2">
                {product.name}
              </h3>
              <p className="text-xs font-black text-brand-highlight">
                {(pricePerKg / 4).toFixed(2)}{' '}
                <span className="text-[11px] text-brand-highlight">ج.م / 250 جم</span>{' '}
                <span className="text-[10px] font-semibold text-brand-muted">
                  ({pricePerKg.toFixed(2)} ج.م / كجم)
                </span>
              </p>
              <p className="text-[10px] text-brand-muted font-semibold">
                المتاح حالياً: {formatWeightGrams(availableKg)}
              </p>
            </div>
          </div>

          {minAmountEgp > 0 && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center justify-between">
              <span>الحد الأدنى للشراء: {minAmountEgp.toFixed(2)} ج.م</span>
              <span className="font-mono text-[11px] text-amber-800">
                ≈ {minWeightInfo.formattedGrams}
              </span>
            </div>
          )}

          {/* Amount Input */}
          <div className="space-y-2">
            <label
              htmlFor="weight-money-input"
              className="block text-xs font-extrabold text-brand-white"
            >
              المبلغ المطلوب (ج.م)
            </label>
            <div className="relative">
              <input
                id="weight-money-input"
                type="number"
                inputMode="decimal"
                step="any"
                min={minAmountEgp > 0 ? minAmountEgp : 1}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                autoFocus
                placeholder="مثال: 50"
                className="w-full min-h-[50px] px-4 pl-14 rounded-2xl border-2 border-brand-border focus:border-brand-primary bg-brand-black focus:bg-brand-surface text-xl font-black text-brand-white outline-none transition-colors"
              />
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-black text-brand-highlight pointer-events-none">
                ج.م
              </span>
            </div>

            {presets.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {presets.map((amt) => {
                  const selected = Math.abs(parsedAmount - amt) < 0.01;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmountInput(String(amt))}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors ${
                        selected
                          ? 'brand-cta-gradient border-brand-primary'
                          : 'bg-brand-black border-brand-border text-brand-white hover:border-brand-primary'
                      }`}
                    >
                      {amt} ج.م
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live Calculated Grams Display */}
          <div className="rounded-2xl brand-card-surface p-3.5 flex items-center justify-between gap-3">
            <div>
              <span className="block text-[11px] font-bold text-brand-muted">
                الوزن المحسوب بالميزان
              </span>
              <strong className="text-lg sm:text-xl font-black text-brand-highlight">
                {calc.weightGrams > 0 ? `${calc.weightGrams} جم` : '0 جم'}
              </strong>
              {calc.weightKg >= 1 && (
                <span className="block text-[11px] font-bold text-brand-highlight">
                  ({Number(calc.weightKg.toFixed(3))} كجم)
                </span>
              )}
            </div>
            <div className="text-left">
              <span className="block text-[11px] font-bold text-brand-muted">
                السعر
              </span>
              <strong className="text-base font-black text-brand-white">
                {calc.amountEgp.toFixed(2)} ج.م
              </strong>
            </div>
          </div>

          {validationError && (
            <div
              role="alert"
              className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{validationError}</span>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            {currentQuantityKg > 0 && (
              <button
                type="button"
                onClick={() => {
                  onRemove(product.id);
                  onClose();
                }}
                aria-label="إزالة الصنف من السلة"
                className="min-h-[48px] px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-extrabold inline-flex items-center gap-1"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>إزالة</span>
              </button>
            )}
            <button
              type="submit"
              disabled={Boolean(validationError) || calc.weightKg <= 0}
              className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl brand-cta-gradient font-black text-sm disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>
                {currentQuantityKg > 0 ? 'تحديث الكمية' : 'إضافة للسلة'}
                {!validationError && calc.weightGrams > 0
                  ? ` (${formatWeightGrams(calc.weightKg)})`
                  : ''}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
