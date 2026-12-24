'use client';

import React, { useMemo, useState } from 'react';
import {
  BadgePercent,
  BookOpen,
  CheckSquare,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Square,
  Trash2,
} from 'lucide-react';

interface ProductOption {
  id: string;
  name: string;
  barcode: string;
  category: string;
  retailPrice: number;
  isAvailableOnline: boolean;
}

interface OfferRow {
  id: string;
  productId: string;
  productName: string;
  barcode: string;
  regularPrice: number;
  title: string;
  discountType: 'PERCENT' | 'FIXED_PRICE';
  discountPercent: number | null;
  offerPrice: number | null;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

interface Props {
  products: ProductOption[];
  offers: OfferRow[];
  onReloadOffers: () => Promise<void>;
  onNotice: (type: 'ok' | 'err', text: string) => void;
  onOpenMagazine: () => void;
}

const inputCls =
  'w-full bg-brand-black border border-brand-border focus:border-brand-primary rounded-xl px-3 py-2 text-xs text-brand-white outline-none';

function getFutureDateTimeInput(daysFromNow: number): string {
  const d = new Date(Date.now() + daysFromNow * 86400000);
  d.setHours(23, 59, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function OffersAdminSection({
  products,
  offers,
  onReloadOffers,
  onNotice,
  onOpenMagazine,
}: Props) {
  // Product selection & filter
  const [prodSearch, setProdSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [selectedProdIds, setSelectedProdIds] = useState<string[]>([]);

  // Offer config
  const [title, setTitle] = useState('عرض اليوم 🔥');
  const [discountType, setDiscountType] = useState<'PERCENT' | 'FIXED_PRICE'>('PERCENT');
  const [discountPercent, setDiscountPercent] = useState('15');
  const [offerPrice, setOfferPrice] = useState('');
  const [endsAt, setEndsAt] = useState(() => getFutureDateTimeInput(7));
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [saving, setSaving] = useState(false);

  // Offers list filter & bulk actions
  const [offerSearch, setOfferSearch] = useState('');
  const [offerStatusFilter, setOfferStatusFilter] = useState<'ALL' | 'ACTIVE' | 'PAUSED' | 'EXPIRED'>('ALL');
  const [selectedOfferIds, setSelectedOfferIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const categories = useMemo(() => {
    const catSet = new Set<string>();
    products.forEach((p) => {
      if (p.category?.trim()) catSet.add(p.category.trim());
    });
    return Array.from(catSet).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [products]);

  const prodById = useMemo(() => {
    const map = new Map<string, ProductOption>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (onlineOnly && !p.isAvailableOnline) return false;
      if (categoryFilter !== 'ALL' && (p.category || '').trim() !== categoryFilter) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, prodSearch, categoryFilter, onlineOnly]);

  const renderedProducts = useMemo(() => filteredProducts.slice(0, 120), [filteredProducts]);

  const selectedProdIdSet = useMemo(() => new Set(selectedProdIds), [selectedProdIds]);

  const selectedProducts = useMemo(
    () =>
      selectedProdIds
        .map((id) => prodById.get(id))
        .filter((p): p is ProductOption => Boolean(p)),
    [selectedProdIds, prodById]
  );

  const preview = useMemo(() => {
    if (selectedProducts.length === 0) return null;
    const rows = selectedProducts.map((p) => {
      let nextPrice: number | null = null;
      let skipped = false;
      if (discountType === 'PERCENT') {
        const pct = Number(discountPercent);
        if (Number.isFinite(pct) && pct > 0 && pct < 100) {
          nextPrice = Number((p.retailPrice * (1 - pct / 100)).toFixed(2));
        }
      } else {
        const val = Number(offerPrice);
        if (Number.isFinite(val) && val > 0) {
          if (val >= p.retailPrice) skipped = true;
          else nextPrice = Number(val.toFixed(2));
        }
      }
      return { product: p, nextPrice, skipped };
    });
    return {
      rows,
      eligibleCount: rows.filter((r) => !r.skipped && r.nextPrice !== null).length,
      skippedCount: rows.filter((r) => r.skipped).length,
    };
  }, [selectedProducts, discountType, discountPercent, offerPrice]);

  const toggleProduct = (id: string) => {
    setSelectedProdIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    const merged = new Set(selectedProdIds);
    filteredProducts.forEach((p) => merged.add(p.id));
    setSelectedProdIds(Array.from(merged));
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedProdIds.length === 0) {
      onNotice('err', 'يرجى تحديد صنف واحد على الأقل لتطبيق العرض');
      return;
    }
    if (!endsAt || Number.isNaN(new Date(endsAt).getTime())) {
      onNotice('err', 'يرجى تحديد تاريخ انتهاء صالح للعرض');
      return;
    }
    if (discountType === 'PERCENT') {
      const pct = Number(discountPercent);
      if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) {
        onNotice('err', 'نسبة الخصم يجب أن تكون بين 1% و 99%');
        return;
      }
    } else {
      const val = Number(offerPrice);
      if (!Number.isFinite(val) || val <= 0) {
        onNotice('err', 'سعر العرض يجب أن يكون أكبر من صفر');
        return;
      }
      if (selectedProducts.every((p) => val >= p.retailPrice)) {
        onNotice('err', 'سعر العرض يجب أن يكون أقل من السعر الأصلي للأصناف المحددة');
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productIds: selectedProdIds,
          title: title.trim() || 'عرض خاص',
          discountType,
          discountPercent: discountType === 'PERCENT' ? Number(discountPercent) : undefined,
          offerPrice: discountType === 'FIXED_PRICE' ? Number(offerPrice) : undefined,
          endsAt: new Date(endsAt).toISOString(),
          replaceExisting,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotice('err', json.message || 'تعذر نشر العرض');
        return;
      }
      onNotice('ok', json.message || `تم نشر العرض على ${selectedProdIds.length} صنف بنجاح`);
      setSelectedProdIds([]);
      await onReloadOffers();
    } catch {
      onNotice('err', 'حدث خطأ أثناء نشر العرض');
    } finally {
      setSaving(false);
    }
  };

  const visibleOffers = useMemo(() => {
    const now = Date.now();
    const q = offerSearch.trim().toLowerCase();
    return offers.filter((o) => {
      const expired = new Date(o.endsAt).getTime() < now;
      if (offerStatusFilter === 'ACTIVE' && (!o.isActive || expired)) return false;
      if (offerStatusFilter === 'PAUSED' && o.isActive) return false;
      if (offerStatusFilter === 'EXPIRED' && !expired) return false;
      if (q) {
        return (
          o.productName.toLowerCase().includes(q) ||
          o.title.toLowerCase().includes(q) ||
          o.barcode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [offers, offerSearch, offerStatusFilter]);

  const handleBulkStatus = async (isActive: boolean) => {
    if (selectedOfferIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await fetch('/api/admin/offers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedOfferIds, isActive }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotice('err', json.message || 'تعذر تحديث حالة العروض');
        return;
      }
      onNotice('ok', json.message || (isActive ? 'تم تفعيل العروض المحددة' : 'تم إيقاف العروض المحددة'));
      setSelectedOfferIds([]);
      await onReloadOffers();
    } catch {
      onNotice('err', 'تعذر تحديث حالة العروض المحددة');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedOfferIds.length === 0) return;
    if (!window.confirm(`هل تريد حذف ${selectedOfferIds.length} عرض محدد؟`)) return;
    setBulkBusy(true);
    try {
      const res = await fetch(
        `/api/admin/offers?ids=${encodeURIComponent(selectedOfferIds.join(','))}`,
        { method: 'DELETE' }
      );
      const json = await res.json();
      if (!res.ok) {
        onNotice('err', json.message || 'تعذر حذف العروض المحددة');
        return;
      }
      onNotice('ok', json.message || 'تم حذف العروض المحددة');
      setSelectedOfferIds([]);
      await onReloadOffers();
    } catch {
      onNotice('err', 'تعذر حذف العروض المحددة');
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handlePublish}
        className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-3">
          <div>
            <h2 className="text-sm font-black flex items-center gap-1.5">
              <BadgePercent className="w-4 h-4 text-brand-primary" />
              تطبيق عرض على صنف واحد أو عدة أصناف (نسبة % أو سعر موحّد)
            </h2>
            <p className="text-[11px] text-brand-muted mt-0.5">
              حدّد المنتجات بالبحث أو القسم ثم طبّق خصماً بنسبة ثابتة أو سعراً واحداً بضغطة زر
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenMagazine}
            className="px-3.5 py-1.5 rounded-xl bg-brand-black border border-brand-primary text-brand-highlight hover:bg-orange-50 text-xs font-black inline-flex items-center gap-1.5 transition"
          >
            <BookOpen className="w-3.5 h-3.5" />
            توليد مجلة فيسبوك من العروض
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Multi-select product picker */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="relative sm:col-span-2">
                <Search className="w-3.5 h-3.5 text-brand-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder="ابحث بالاسم أو الباركود..."
                  className={`${inputCls} pr-8`}
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className={inputCls}
                aria-label="تصفية حسب القسم"
              >
                <option value="ALL">كل الأقسام ({products.length})</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-brand-black border border-brand-border rounded-xl px-2.5 py-1.5 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  disabled={filteredProducts.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-primary/15 border border-brand-primary text-brand-tangerine font-extrabold disabled:opacity-40"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  تحديد الكل المعروض ({filteredProducts.length})
                </button>
                {selectedProdIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedProdIds([])}
                    className="px-2 py-1 rounded-lg bg-brand-surface border border-brand-border text-brand-muted font-bold"
                  >
                    إلغاء التحديد
                  </button>
                )}
                <label className="inline-flex items-center gap-1 text-[10px] font-bold text-brand-muted cursor-pointer mr-1">
                  <input
                    type="checkbox"
                    checked={onlineOnly}
                    onChange={(e) => setOnlineOnly(e.target.checked)}
                  />
                  أونلاين فقط
                </label>
              </div>
              <span className="font-black text-emerald-700">
                المحدد: {selectedProdIds.length} صنف
              </span>
            </div>

            <div className="max-h-56 overflow-y-auto border border-brand-border rounded-xl bg-brand-black divide-y divide-brand-border/60">
              {renderedProducts.length === 0 ? (
                <div className="py-6 text-center text-xs text-brand-muted">
                  لا توجد أصناف مطابقة للبحث
                </div>
              ) : (
                renderedProducts.map((p) => {
                  const isSel = selectedProdIdSet.has(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleProduct(p.id)}
                      className={`w-full text-right px-3 py-2 text-xs flex items-center justify-between gap-2 transition ${
                        isSel
                          ? 'bg-orange-50 text-brand-white border-r-4 border-brand-primary'
                          : 'hover:bg-brand-surface text-brand-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isSel ? (
                          <CheckSquare className="w-4 h-4 text-brand-primary shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-brand-muted shrink-0" />
                        )}
                        <div className="truncate">
                          <span className="font-bold">{p.name}</span>
                          <span className="text-[10px] text-brand-muted mr-1.5">
                            ({p.category || 'عام'})
                          </span>
                        </div>
                      </div>
                      <span className="font-mono font-black text-brand-tangerine shrink-0">
                        {p.retailPrice.toFixed(2)} ج.م
                      </span>
                    </button>
                  );
                })
              )}
              {filteredProducts.length > renderedProducts.length && (
                <div className="py-1.5 px-2 text-center text-[10px] text-brand-muted bg-brand-surface">
                  يُعرض أول {renderedProducts.length} صنف — زر «تحديد الكل المعروض» يحدد جميع ({filteredProducts.length}) صنف
                </div>
              )}
            </div>
          </div>

          {/* Pricing, presets & preview */}
          <div className="space-y-3">
            <label className="space-y-1 text-xs block">
              <span className="font-bold text-brand-muted">عنوان شارة العرض</span>
              <input
                className={inputCls}
                placeholder="مثال: خصم 15% أو عرض الويك إند 🔥"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDiscountType('PERCENT')}
                className={`py-2 px-3 rounded-xl text-xs font-black border transition ${
                  discountType === 'PERCENT'
                    ? 'bg-brand-primary/15 border-brand-primary text-brand-tangerine'
                    : 'bg-brand-black border-brand-border text-brand-muted'
                }`}
              >
                خصم بنسبة ثابتة (%)
              </button>
              <button
                type="button"
                onClick={() => setDiscountType('FIXED_PRICE')}
                className={`py-2 px-3 rounded-xl text-xs font-black border transition ${
                  discountType === 'FIXED_PRICE'
                    ? 'bg-brand-primary/15 border-brand-primary text-brand-tangerine'
                    : 'bg-brand-black border-brand-border text-brand-muted'
                }`}
              >
                سعر عرض موحّد (ج.م)
              </button>
            </div>

            {discountType === 'PERCENT' ? (
              <div className="space-y-2">
                <input
                  type="number"
                  min="1"
                  max="99"
                  step="0.5"
                  required
                  placeholder="أدخل نسبة الخصم %"
                  className={inputCls}
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                />
                <div className="flex flex-wrap gap-1.5">
                  {[5, 10, 15, 20, 25, 30].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setDiscountPercent(String(pct))}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        Number(discountPercent) === pct
                          ? 'bg-brand-primary text-white border-brand-primary'
                          : 'bg-brand-black border-brand-border text-brand-muted hover:border-brand-primary'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <input
                type="number"
                min="0.5"
                step="0.5"
                required
                placeholder="السعر الموحّد لكل الأصناف المحددة (ج.م)"
                className={inputCls}
                value={offerPrice}
                onChange={(e) => setOfferPrice(e.target.value)}
              />
            )}

            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    [1, 'اليوم فقط'],
                    [3, '3 أيام'],
                    [7, 'أسبوع'],
                    [30, 'شهر'],
                  ] as const
                ).map(([days, label]) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setEndsAt(getFutureDateTimeInput(days))}
                    className="px-2.5 py-1 rounded-lg bg-brand-black border border-brand-border hover:border-brand-primary text-[11px] font-bold text-brand-muted"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="space-y-1 text-xs block">
                <span className="font-bold text-brand-muted">تاريخ انتهاء العرض</span>
                <input
                  type="datetime-local"
                  required
                  className={inputCls}
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                />
              </label>
            </div>

            {preview && (
              <div className="rounded-xl bg-brand-black border border-brand-border p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-brand-white">
                    معاينة التطبيق ({selectedProducts.length} صنف)
                  </span>
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                      سيُطبَّق: {preview.eligibleCount}
                    </span>
                    {preview.skippedCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">
                        سيُتخطى: {preview.skippedCount}
                      </span>
                    )}
                  </div>
                </div>
                <div className="max-h-24 overflow-y-auto divide-y divide-brand-border/50">
                  {preview.rows.slice(0, 10).map((r) => (
                    <div
                      key={r.product.id}
                      className="py-1 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="truncate">{r.product.name}</span>
                      <span className="font-mono shrink-0">
                        <span className="line-through text-brand-muted ml-1.5">
                          {r.product.retailPrice.toFixed(2)}
                        </span>
                        {r.skipped ? (
                          <span className="text-amber-700 font-bold">سيتخطى</span>
                        ) : r.nextPrice !== null ? (
                          <span className="text-emerald-700 font-black">
                            {r.nextPrice.toFixed(2)} ج.م
                          </span>
                        ) : (
                          '—'
                        )}
                      </span>
                    </div>
                  ))}
                  {preview.rows.length > 10 && (
                    <div className="pt-1 text-center text-[10px] text-brand-muted">
                      + {preview.rows.length - 10} صنف إضافي
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-[11px] font-bold text-brand-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                />
                استبدال العروض النشطة السابقة لنفس الأصناف
              </label>

              <button
                type="submit"
                disabled={saving || selectedProdIds.length === 0}
                className="px-4 py-2 rounded-xl brand-cta-gradient text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                {selectedProdIds.length > 1
                  ? `نشر العرض على ${selectedProdIds.length} صنف الآن`
                  : 'نشر العرض الآن'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Existing Offers List with Bulk Actions */}
      <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['ALL', `الكل (${offers.length})`],
                ['ACTIVE', 'نشط'],
                ['PAUSED', 'موقوف'],
                ['EXPIRED', 'منتهي'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setOfferStatusFilter(k)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  offerStatusFilter === k
                    ? 'bg-brand-primary/15 border-brand-primary text-brand-tangerine'
                    : 'bg-brand-black border-brand-border text-brand-muted'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 flex-1 sm:flex-initial">
            <input
              type="search"
              value={offerSearch}
              onChange={(e) => setOfferSearch(e.target.value)}
              placeholder="بحث في العروض الحالية..."
              className={`${inputCls} sm:w-56`}
            />
            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-brand-muted whitespace-nowrap cursor-pointer">
              <input
                type="checkbox"
                checked={
                  visibleOffers.length > 0 &&
                  visibleOffers.every((o) => selectedOfferIds.includes(o.id))
                }
                onChange={(e) => {
                  if (e.target.checked) {
                    const merged = new Set(selectedOfferIds);
                    visibleOffers.forEach((o) => merged.add(o.id));
                    setSelectedOfferIds(Array.from(merged));
                  } else {
                    const visSet = new Set(visibleOffers.map((o) => o.id));
                    setSelectedOfferIds((prev) => prev.filter((id) => !visSet.has(id)));
                  }
                }}
              />
              تحديد الكل
            </label>
          </div>
        </div>

        {selectedOfferIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-orange-50 border border-brand-primary/50 rounded-xl px-3 py-2 text-xs">
            <span className="font-black text-brand-white">
              المحدد: <span className="text-brand-tangerine">{selectedOfferIds.length}</span> عرض
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkStatus(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-bold disabled:opacity-40"
              >
                <PlayCircle className="w-3.5 h-3.5" /> تفعيل المحدد
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkStatus(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold disabled:opacity-40"
              >
                <PauseCircle className="w-3.5 h-3.5" /> إيقاف المحدد
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkDelete()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" /> حذف المحدد
              </button>
              <button
                type="button"
                onClick={() => setSelectedOfferIds([])}
                className="px-2.5 py-1 rounded-lg bg-brand-black border border-brand-border text-brand-muted font-bold"
              >
                إلغاء
              </button>
            </div>
          </div>
        )}

        {visibleOffers.length === 0 ? (
          <div className="py-6 text-center text-xs text-brand-muted">
            لا توجد عروض مطابقة للفلتر الحالي
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleOffers.map((o) => {
              const expired = new Date(o.endsAt) < new Date();
              const isChecked = selectedOfferIds.includes(o.id);
              return (
                <div
                  key={o.id}
                  className={`bg-brand-black border rounded-2xl p-3.5 flex items-center justify-between gap-3 transition ${
                    isChecked ? 'border-brand-primary bg-orange-50/40' : 'border-brand-border'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      className="mt-1 shrink-0"
                      checked={isChecked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedOfferIds((prev) =>
                            prev.includes(o.id) ? prev : [...prev, o.id]
                          );
                        } else {
                          setSelectedOfferIds((prev) => prev.filter((id) => id !== o.id));
                        }
                      }}
                    />
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-black truncate">{o.productName}</p>
                      <p className="text-[11px] text-brand-tangerine font-bold">
                        {o.title} •{' '}
                        {o.discountType === 'PERCENT'
                          ? `خصم ${o.discountPercent}%`
                          : `سعر العرض ${o.offerPrice} ج.م (بدلاً من ${o.regularPrice})`}
                      </p>
                      <p className="text-[10px] text-brand-muted">
                        ينتهي: {new Date(o.endsAt).toLocaleString('ar-EG')} {expired ? '(منتهي)' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/admin/offers', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ id: o.id, isActive: !o.isActive }),
                        });
                        await onReloadOffers();
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${
                        o.isActive
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-brand-surface border-brand-border text-brand-muted'
                      }`}
                    >
                      {o.isActive ? 'نشط' : 'موقوف'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/admin/offers?id=${encodeURIComponent(o.id)}`, {
                          method: 'DELETE',
                        });
                        onNotice('ok', 'تم حذف العرض');
                        setSelectedOfferIds((prev) => prev.filter((id) => id !== o.id));
                        await onReloadOffers();
                      }}
                      className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
