'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Gift, Loader2, Minus, PauseCircle, PlayCircle, Plus, Search, Trash2 } from 'lucide-react';
import type { StorefrontBundleOffer } from '@/lib/bundles';

interface AdminProdOption {
  id: string;
  name: string;
  barcode: string;
  retailPrice: number;
}

interface Props {
  products: AdminProdOption[];
  onNotice?: (type: 'ok' | 'err', text: string) => void;
}

const inputCls =
  'w-full px-3 py-2 rounded-xl bg-brand-black border border-brand-border text-brand-white text-xs outline-none focus:border-brand-primary';

function defaultEndDate(days = 7) {
  const d = new Date(Date.now() + days * 86400000);
  d.setHours(23, 59, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function BundleOffersAdminSection({ products, onNotice }: Props) {
  const [bundles, setBundles] = useState<StorefrontBundleOffer[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [bundlePrice, setBundlePrice] = useState('');
  const [endsAt, setEndsAt] = useState(() => defaultEndDate(7));
  const [prodSearch, setProdSearch] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [qty, setQty] = useState('1');
  const [draftItems, setDraftItems] = useState<
    Array<{ productId: string; productName: string; retailPrice: number; quantity: number }>
  >([]);

  const loadBundles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/bundles', { cache: 'no-store' });
      const json = await res.json();
      if (res.ok && Array.isArray(json.data)) {
        setBundles(json.data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBundles();
  }, [loadBundles]);

  const prodById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const filteredProds = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    const list = q
      ? products.filter(
          (p) => p.name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q)
        )
      : products;
    return list.slice(0, 40);
  }, [products, prodSearch]);

  const regularTotal = useMemo(
    () => Number(draftItems.reduce((s, it) => s + it.retailPrice * it.quantity, 0).toFixed(2)),
    [draftItems]
  );

  const addItem = () => {
    const prod = selectedProdId ? prodById.get(selectedProdId) : null;
    if (!prod) return;
    const cleanQty = Math.max(0.1, Number(qty) || 1);
    setDraftItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === prod.id);
      if (idx >= 0) {
        return prev.map((it, k) =>
          k === idx ? { ...it, quantity: Number((it.quantity + cleanQty).toFixed(3)) } : it
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          productName: prod.name,
          retailPrice: prod.retailPrice,
          quantity: cleanQty,
        },
      ];
    });
    setQty('1');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || draftItems.length === 0 || !(Number(bundlePrice) > 0)) {
      onNotice?.('err', 'يرجى إدخال اسم العرض وإضافة صنف واحد على الأقل وسعر إجمالي صالح');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/bundles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          bundlePrice: Number(bundlePrice),
          endsAt: new Date(endsAt).toISOString(),
          items: draftItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotice?.('err', json.message || 'تعذر إنشاء العرض المجمّع');
        return;
      }
      onNotice?.('ok', 'تم إنشاء العرض المجمّع وتفعيله على المتجر والكاشير');
      setTitle('');
      setBundlePrice('');
      setDraftItems([]);
      await loadBundles();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-black flex items-center gap-2 text-brand-white">
            <Gift className="w-4 h-4 text-brand-primary" />
            العروض الترويجية المجمّعة / الباكدجات ({bundles.length})
          </h2>
          <p className="text-[11px] text-brand-muted">
            مثال: 5 قطع بسعر موحد أو تجميعة عدة أصناف — تُطبَّق تلقائياً في السلة وفي الكاشير.
          </p>
        </div>
      </div>

      <form onSubmit={handleCreate} className="space-y-3 rounded-xl bg-brand-black border border-brand-border p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <input
            required
            className={inputCls}
            placeholder="اسم العرض (مثال: باكدج 5 عصير بـ 50 ج.م)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            required
            type="number"
            min="0.5"
            step="0.5"
            className={inputCls}
            placeholder="السعر الإجمالي للعرض (ج.م)"
            value={bundlePrice}
            onChange={(e) => setBundlePrice(e.target.value)}
          />
          <input
            required
            type="datetime-local"
            className={inputCls}
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
          <div className="relative md:col-span-3">
            <Search className="w-3.5 h-3.5 text-brand-muted absolute right-2.5 top-2.5" />
            <input
              className={`${inputCls} pr-8`}
              placeholder="بحث صنف..."
              value={prodSearch}
              onChange={(e) => setProdSearch(e.target.value)}
            />
          </div>
          <select
            className={`${inputCls} md:col-span-5`}
            value={selectedProdId}
            onChange={(e) => setSelectedProdId(e.target.value)}
          >
            <option value="">-- اختر صنفاً لإضافته للعرض --</option>
            {filteredProds.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.retailPrice.toFixed(2)} ج.م)
              </option>
            ))}
          </select>
          <input
            type="number"
            min="0.1"
            step="any"
            className={`${inputCls} md:col-span-2`}
            placeholder="الكمية"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
          <button
            type="button"
            onClick={addItem}
            className="md:col-span-2 py-2 rounded-xl bg-brand-surface border border-brand-primary text-brand-highlight text-xs font-black"
          >
            + إضافة صنف
          </button>
        </div>

        {draftItems.length > 0 && (
          <div className="space-y-1.5">
            {draftItems.map((it) => (
              <div
                key={it.productId}
                className="flex items-center justify-between gap-2 rounded-lg bg-brand-surface border border-brand-border px-2.5 py-1.5 text-xs"
              >
                <span className="font-bold truncate">
                  {it.productName} — {(it.retailPrice * it.quantity).toFixed(2)} ج.م
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftItems((prev) =>
                        prev.map((x) =>
                          x.productId === it.productId
                            ? { ...x, quantity: Math.max(1, x.quantity - 1) }
                            : x
                        )
                      )
                    }
                    className="p-1 rounded bg-brand-black border border-brand-border"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-7 text-center font-mono font-black">{it.quantity}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftItems((prev) =>
                        prev.map((x) =>
                          x.productId === it.productId ? { ...x, quantity: x.quantity + 1 } : x
                        )
                      )
                    }
                    className="p-1 rounded bg-brand-black border border-brand-border"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftItems((prev) => prev.filter((x) => x.productId !== it.productId))
                    }
                    className="p-1 rounded bg-rose-50 text-rose-700 border border-rose-200"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
            <div className="text-[11px] font-bold text-brand-muted">
              مجموع السعر العادي: <span className="text-brand-white">{regularTotal.toFixed(2)} ج.م</span>
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-xl brand-cta-gradient text-xs font-black inline-flex items-center gap-1.5"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          إنشاء وتفعيل العرض المجمّع
        </button>
      </form>

      {loading ? (
        <div className="text-xs text-brand-muted py-2">جاري تحميل العروض المجمّعة...</div>
      ) : (
        <div className="space-y-2">
          {bundles.map((b) => (
            <div
              key={b.id}
              className="rounded-xl bg-brand-black border border-brand-border p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="space-y-1 min-w-0">
                <div className="font-black text-brand-white flex items-center gap-2 flex-wrap">
                  <span>{b.title}</span>
                  <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full text-[10px]">
                    {b.bundlePrice.toFixed(2)} ج.م
                  </span>
                </div>
                <div className="flex flex-wrap gap-1 text-[10px] text-brand-muted">
                  {b.items.map((it) => (
                    <span
                      key={it.productId}
                      className="px-1.5 py-0.5 rounded bg-brand-surface border border-brand-border"
                    >
                      {it.quantity}× {it.productName || 'صنف'}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/admin/bundles', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ id: b.id, isActive: !b.isActive }),
                    });
                    await loadBundles();
                  }}
                  className="p-1.5 rounded-lg bg-brand-surface border border-brand-border text-amber-700"
                  title={b.isActive ? 'إيقاف' : 'تفعيل'}
                >
                  {b.isActive ? <PauseCircle className="w-4 h-4" /> : <PlayCircle className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/admin/bundles?id=${encodeURIComponent(b.id)}`, {
                      method: 'DELETE',
                    });
                    await loadBundles();
                  }}
                  className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700"
                  title="حذف"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
