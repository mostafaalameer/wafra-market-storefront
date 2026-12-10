'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BadgePercent,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Scale,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Upload,
  XCircle,
} from 'lucide-react';
import type { OnlineOrderStatus } from '@/types/storefront';
import {
  calculateWeightFromMoney,
  formatOrderItemQty,
  formatWeightGrams,
  isWeighedProduct,
} from '@/lib/weight';

type AdminTab = 'orders' | 'banners' | 'zones' | 'offers' | 'products' | 'settings';

interface AdminUser {
  id: string;
  username: string;
  name: string;
  role: string;
}

interface BannerItem {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  fallbackImageUrl?: string;
  gradient: string;
  accentColor: string;
  ctaLabel: string;
  targetCategory?: string;
  filterOffersOnly?: boolean;
  isActive?: boolean;
}

interface DeliveryZoneItem {
  id: string;
  name: string;
  fee: number;
  eta: string;
  isActive: boolean;
}

interface CategoryItem {
  id: string;
  name: string;
  label: string;
  emoji: string;
  isOffersChip?: boolean;
  isVisible?: boolean;
}

interface AdminSettings {
  storeName: string;
  tagline: string;
  isOpen: boolean;
  openingHours: string;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  minOrderAmount: number;
  deliveryEta: string;
  pickupEnabled: boolean;
  pickupEta: string;
  storePickupAddress: string;
  announcementEnabled: boolean;
  announcementText: string;
  whatsappNumber: string;
  supportPhone: string;
  logoUrl: string;
  themePrimary: string;
  themeSecondary: string;
  themeAccent: string;
  r2PublicBaseUrl: string;
  banners: BannerItem[];
  deliveryZones: DeliveryZoneItem[];
  featuredCategories: CategoryItem[];
  paymentMethods: { cash: boolean; wallet: boolean; card: boolean };
  footerText: string;
}

interface AdminProductItem {
  id: string;
  barcode: string;
  name: string;
  brand: string;
  category: string;
  weightUnit: string;
  isSoldByWeight?: boolean;
  minWeightOrderAmount?: number;
  description: string;
  retailPrice: number;
  isAvailableOnline: boolean;
  availableStock: number;
  imageUrl: string | null;
  imageSource: string;
  hasIndexedR2Image: boolean;
  r2Key: string | null;
}

interface AdminOfferItem {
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

interface StockShortageItem {
  productId: string;
  productName: string;
  barcode: string | null;
  requestedQty: number;
  availableQty: number;
}

interface AffectedPendingAlert {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string | null;
  outOfStockItems: StockShortageItem[];
}

interface AdminOrderItem {
  id: string;
  orderNumber: string;
  fulfillmentType?: 'DELIVERY' | 'PICKUP';
  orderStatus: OnlineOrderStatus;
  orderStatusLabel: string;
  stockDeducted?: boolean;
  hasStockShortage?: boolean;
  stockShortages?: StockShortageItem[];
  deliveryAddress: string | null;
  deliveryNotes: string | null;
  deliveryFee: number;
  assignedDriver: string | null;
  customerName: string;
  customerPhone: string | null;
  totalAmount: number;
  walletAmountUsed: number;
  discountFromPoints: number;
  cashDueOnDelivery: number;
  createdAt: string;
  items: Array<{
    id: string;
    productName: string;
    weightUnit?: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
}

const THEME_PRESETS = [
  { name: 'وفرة برتقالي', primary: '#F97316', secondary: '#FB923C', accent: '#FBBF24' },
  { name: 'أخضر طازج', primary: '#10B981', secondary: '#34D399', accent: '#A3E635' },
  { name: 'أزرق ملكي', primary: '#3B82F6', secondary: '#60A5FA', accent: '#38BDF8' },
  { name: 'أحمر عروض', primary: '#EF4444', secondary: '#F87171', accent: '#FBBF24' },
];

const NEXT_STATUS_MAP: Partial<
  Record<OnlineOrderStatus, { next: OnlineOrderStatus; label: string }>
> = {
  PENDING: { next: 'CONFIRMED', label: 'تأكيد الطلب' },
  CONFIRMED: { next: 'PREPARING', label: 'بدء التحضير' },
  PREPARING: { next: 'OUT_FOR_DELIVERY', label: 'خروج للتوصيل' },
  OUT_FOR_DELIVERY: { next: 'DELIVERED', label: 'تم التسليم' },
};

const PICKUP_NEXT_STATUS_MAP: Partial<
  Record<OnlineOrderStatus, { next: OnlineOrderStatus; label: string }>
> = {
  PENDING: { next: 'CONFIRMED', label: 'تأكيد الطلب' },
  CONFIRMED: { next: 'PREPARING', label: 'بدء التحضير' },
  PREPARING: { next: 'OUT_FOR_DELIVERY', label: 'جاهز للاستلام بالفرع' },
  OUT_FOR_DELIVERY: { next: 'DELIVERED', label: 'تم التسليم للعميل بالفرع' },
};

const inputCls =
  'w-full bg-brand-black border border-brand-border focus:border-brand-primary rounded-xl px-3 py-2 text-xs text-brand-white outline-none';

export default function StorefrontAdminControlCenter() {
  const [authChecking, setAuthChecking] = useState(true);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [loginUsername, setLoginUsername] = useState('admin');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Settings (shared across Banners, Zones/Categories, and Branding tabs)
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // Orders & Stats
  const [ordersFilter, setOrdersFilter] = useState('ACTIVE');
  const [ordersData, setOrdersData] = useState<{
    counts: Record<string, number>;
    stockShortageOrders?: AffectedPendingAlert[];
    stats: {
      todayOnlineOrders: number;
      todayOnlineRevenue: number;
      onlineProductsCount: number;
      activeOffersCount: number;
    };
    orders: AdminOrderItem[];
  } | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [driverDrafts, setDriverDrafts] = useState<Record<string, string>>({});

  // Products & R2 Media
  const [products, setProducts] = useState<AdminProductItem[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [productFilter, setProductFilter] = useState<'ALL' | 'ONLINE' | 'HIDDEN' | 'NO_IMG'>('ALL');
  const [r2Status, setR2Status] = useState<{
    s3Configured: boolean;
    publicBaseUrl: string | null;
    bucketName: string | null;
    indexedCount: number;
  } | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodDraft, setProdDraft] = useState<{
    name: string;
    category: string;
    weightUnit: string;
    isSoldByWeight: boolean;
    minWeightOrderAmount: string;
    retailPrice: string;
    description: string;
    imageUrl: string;
  }>({
    name: '',
    category: '',
    weightUnit: '',
    isSoldByWeight: false,
    minWeightOrderAmount: '0',
    retailPrice: '',
    description: '',
    imageUrl: '',
  });

  // Category Excel Import
  const [catImportOpen, setCatImportOpen] = useState(false);
  const [catImportFile, setCatImportFile] = useState<File | null>(null);
  const [catImportBusy, setCatImportBusy] = useState(false);
  const [showOnlyCatUpdates, setShowOnlyCatUpdates] = useState(false);
  const [catImportPreview, setCatImportPreview] = useState<{
    totalRows: number;
    updatedCount: number;
    unchangedCount: number;
    notFoundCount: number;
    emptyCategoryCount: number;
    rows: Array<{
      rowNumber: number;
      barcode: string;
      name: string;
      oldCategory: string;
      newCategory: string;
      status: 'UPDATE' | 'UNCHANGED' | 'NOT_FOUND' | 'EMPTY_CATEGORY';
    }>;
  } | null>(null);

  // Offers
  const [offers, setOffers] = useState<AdminOfferItem[]>([]);
  const [newOffer, setNewOffer] = useState({
    productId: '',
    title: 'عرض اليوم 🔥',
    discountType: 'PERCENT' as 'PERCENT' | 'FIXED_PRICE',
    discountPercent: '15',
    offerPrice: '',
    endsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
  });

  const flash = useCallback((type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  // 1. Check Admin Auth Session
  useEffect(() => {
    fetch('/api/admin/auth/me', { cache: 'no-store' })
      .then(async (res) => {
        if (res.ok) {
          const j = await res.json();
          setAdminUser(j.data);
        }
      })
      .finally(() => setAuthChecking(false));
  }, []);

  const loadSettings = useCallback(async () => {
    const res = await fetch('/api/admin/settings', { cache: 'no-store' });
    if (res.ok) {
      const j = await res.json();
      setSettings(j.data);
    }
  }, []);

  const loadOrders = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingOrders(true);
      try {
        const res = await fetch(
          `/api/admin/orders?status=${encodeURIComponent(ordersFilter)}`,
          { cache: 'no-store' }
        );
        if (res.ok) {
          const j = await res.json();
          setOrdersData(j.data);
        }
      } finally {
        if (!silent) setLoadingOrders(false);
      }
    },
    [ordersFilter]
  );

  const loadProductsAndR2 = useCallback(async (refreshR2 = false) => {
    const [pRes, mRes] = await Promise.all([
      fetch('/api/admin/products', { cache: 'no-store' }),
      fetch(`/api/admin/media${refreshR2 ? '?refresh=true' : ''}`, { cache: 'no-store' }),
    ]);
    if (pRes.ok) {
      const pj = await pRes.json();
      setProducts(pj.data || []);
    }
    if (mRes.ok) {
      const mj = await mRes.json();
      setR2Status(mj.data?.status || null);
    }
  }, []);

  const loadOffers = useCallback(async () => {
    const res = await fetch('/api/admin/offers', { cache: 'no-store' });
    if (res.ok) {
      const j = await res.json();
      setOffers(j.data || []);
    }
  }, []);

  useEffect(() => {
    if (!adminUser) return;
    void loadSettings();
    void loadOrders(false);
    void loadProductsAndR2(false);
    void loadOffers();
  }, [adminUser, loadSettings, loadOrders, loadProductsAndR2, loadOffers]);

  // Auto-poll live orders every 10s when on Orders tab
  useEffect(() => {
    if (!adminUser || activeTab !== 'orders') return;
    const t = window.setInterval(() => void loadOrders(true), 10000);
    return () => window.clearInterval(t);
  }, [adminUser, activeTab, loadOrders]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError('');
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUsername, password: loginPassword }),
      });
      const j = await res.json();
      if (!res.ok) {
        setLoginError(j.message || 'فشل تسجيل الدخول');
        return;
      }
      setAdminUser(j.data);
      setLoginPassword('');
    } catch {
      setLoginError('تعذر الاتصال بالخادم');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' });
    setAdminUser(null);
  };

  const saveSettings = async (patch?: Partial<AdminSettings>) => {
    if (!settings) return;
    const nextPayload = { ...settings, ...(patch || {}) };
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextPayload),
      });
      const j = await res.json();
      if (!res.ok) {
        flash('err', j.message || 'تعذر الحفظ');
        return;
      }
      setSettings(j.data);
      flash('ok', j.message || 'تم حفظ التعديلات ونشرها مباشرة على المتجر!');
    } finally {
      setSavingSettings(false);
    }
  };

  const uploadToR2 = async (
    folder: 'products' | 'banners' | 'branding',
    slug: string,
    file: File,
    extra?: { productId?: string; productName?: string }
  ): Promise<string | null> => {
    const fd = new FormData();
    fd.append('image', file);
    fd.append('folder', folder);
    fd.append('slug', slug);
    if (extra?.productId) fd.append('productId', extra.productId);
    if (extra?.productName) fd.append('productName', extra.productName);
    setUploadingKey(`${folder}:${slug}`);
    try {
      const res = await fetch('/api/admin/media', { method: 'POST', body: fd });
      const j = await res.json();
      if (!res.ok) {
        flash('err', j.message || 'فشل الرفع إلى Cloudflare R2');
        return null;
      }
      flash('ok', j.message || `تم الرفع إلى Cloudflare R2 بنجاح (${j.data.key})`);
      return j.data.url as string;
    } finally {
      setUploadingKey(null);
    }
  };

  const handleUpdateOrderStatus = async (
    order: AdminOrderItem,
    status: OnlineOrderStatus,
    note?: string
  ) => {
    if (status === 'CANCELLED' && order.orderStatus !== 'CANCELLED' && !note) {
      if (
        !window.confirm(
          order.stockDeducted === false
            ? `إلغاء الطلب ${order.orderNumber}؟ (لم يُخصم مخزون بعد؛ سيتم رد رصيد المحفظة والنقاط فقط.)`
            : `إلغاء الطلب ${order.orderNumber} وإرجاع المخزون والمحفظة؟`
        )
      ) {
        return;
      }
    }
    const res = await fetch('/api/admin/orders', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: order.id,
        status,
        note,
        assignedDriver:
          driverDrafts[order.id] !== undefined
            ? driverDrafts[order.id]
            : order.assignedDriver,
      }),
    });
    const j = await res.json();
    if (res.ok) {
      const affected: AffectedPendingAlert[] = j.data?.affectedPendingOrders || [];
      if (affected.length > 0) {
        flash(
          'err',
          `⚠️ تم تأكيد ${order.orderNumber} وخصم المخزون — تنبيه: ${affected.length} طلب معلق (${affected
            .map((a) => a.orderNumber)
            .join('، ')}) أصبح به أصناف غير متوفرة بالمخزون! يرجى إبلاغ العميل.`
        );
      } else {
        flash('ok', j.message || 'تم تحديث حالة الطلب');
      }
      await loadOrders(true);
    } else {
      flash('err', j.message || 'تعذر تحديث الحالة');
      await loadOrders(true);
    }
  };

  const handleToggleProductOnline = async (p: AdminProductItem) => {
    const res = await fetch('/api/admin/products', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: p.id, isAvailableOnline: !p.isAvailableOnline }),
    });
    if (res.ok) {
      setProducts((prev) =>
        prev.map((item) =>
          item.id === p.id
            ? { ...item, isAvailableOnline: !p.isAvailableOnline }
            : item
        )
      );
      flash('ok', p.isAvailableOnline ? 'تم إخفاء الصنف من الموقع' : 'تم إظهار الصنف على الموقع');
    }
  };

  const handleSaveProductEdit = async (id: string) => {
    const resolvedWeightUnit = prodDraft.isSoldByWeight
      ? isWeighedProduct({ weightUnit: prodDraft.weightUnit })
        ? prodDraft.weightUnit
        : 'كجم'
      : isWeighedProduct({ weightUnit: prodDraft.weightUnit })
      ? 'قطعة'
      : prodDraft.weightUnit || 'قطعة';

    const res = await fetch('/api/admin/products', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id,
        name: prodDraft.name,
        category: prodDraft.category,
        weightUnit: resolvedWeightUnit,
        minWeightOrderAmount: prodDraft.isSoldByWeight
          ? Math.max(0, Number(prodDraft.minWeightOrderAmount) || 0)
          : 0,
        retailPrice: Number(prodDraft.retailPrice),
        description: prodDraft.description,
        imageUrls: prodDraft.imageUrl,
      }),
    });
    const j = await res.json();
    if (res.ok) {
      setEditingProdId(null);
      flash('ok', j.message || 'تم حفظ تعديل المنتج');
      await loadProductsAndR2(false);
    } else {
      flash('err', j.message || 'تعذر حفظ المنتج');
    }
  };

  const handleDownloadCategoryExcel = async () => {
    try {
      const res = await fetch('/api/admin/products/import-categories', { cache: 'no-store' });
      if (!res.ok) {
        flash('err', 'تعذر تحميل ملف إكسيل الأقسام');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wafra-products-categories-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      flash('ok', 'تم تحميل ملف إكسيل الأقسام بنجاح');
    } catch {
      flash('err', 'حدث خطأ أثناء تحميل ملف إكسيل الأقسام');
    }
  };

  const handleCategoryExcelSelected = async (file: File) => {
    setCatImportFile(file);
    setCatImportBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/products/import-categories?dryRun=true', {
        method: 'POST',
        body: fd,
      });
      const j = await res.json();
      if (!res.ok) {
        flash('err', j.message || 'تعذر فحص ملف الإكسيل');
        setCatImportPreview(null);
        return;
      }
      setCatImportPreview(j.data);
      flash('ok', j.message || 'تم فحص ملف الإكسيل');
    } catch {
      flash('err', 'حدث خطأ أثناء فحص ملف الإكسيل');
    } finally {
      setCatImportBusy(false);
    }
  };

  const handleConfirmCategoryExcel = async () => {
    if (!catImportFile || !catImportPreview || catImportPreview.updatedCount === 0) return;
    setCatImportBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', catImportFile);
      const res = await fetch('/api/admin/products/import-categories', {
        method: 'POST',
        body: fd,
      });
      const j = await res.json();
      if (!res.ok) {
        flash('err', j.message || 'تعذر تحديث الأقسام من الملف');
        return;
      }
      flash('ok', j.message || `تم تحديث أقسام ${j.data?.updatedCount ?? 0} منتج بنجاح`);
      setCatImportOpen(false);
      setCatImportFile(null);
      setCatImportPreview(null);
      await loadProductsAndR2(false);
    } catch {
      flash('err', 'حدث خطأ أثناء تطبيق تحديث الأقسام');
    } finally {
      setCatImportBusy(false);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/offers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: newOffer.productId,
        title: newOffer.title,
        discountType: newOffer.discountType,
        discountPercent:
          newOffer.discountType === 'PERCENT' ? Number(newOffer.discountPercent) : undefined,
        offerPrice:
          newOffer.discountType === 'FIXED_PRICE' ? Number(newOffer.offerPrice) : undefined,
        endsAt: new Date(newOffer.endsAt).toISOString(),
      }),
    });
    const j = await res.json();
    if (res.ok) {
      flash('ok', j.message || 'تم نشر العرض بنجاح');
      setNewOffer((prev) => ({ ...prev, productId: '' }));
      await loadOffers();
    } else {
      flash('err', j.message || 'تعذر إنشاء العرض');
    }
  };

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productFilter === 'ONLINE' && !p.isAvailableOnline) return false;
      if (productFilter === 'HIDDEN' && p.isAvailableOnline) return false;
      if (productFilter === 'NO_IMG' && p.hasIndexedR2Image) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, productSearch, productFilter]);

  // --- Auth Loading / Login Gate ---
  if (authChecking) {
    return (
      <div className="min-h-screen bg-brand-black text-brand-white flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-brand-primary" />
      </div>
    );
  }

  if (!adminUser) {
    return (
      <div dir="rtl" className="min-h-screen bg-brand-black text-brand-white flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-brand-surface border border-brand-border rounded-3xl p-6 space-y-4 shadow-2xl"
        >
          <div className="text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-2xl brand-cta-gradient flex items-center justify-center">
              <Lock className="w-7 h-7" />
            </div>
            <h1 className="text-lg font-black">لوحة تحكم المتجر الإلكتروني</h1>
            <p className="text-xs text-brand-muted">
              سجّل الدخول بحساب مدير النظام (نفس حساب أدمن الكاشير)
            </p>
          </div>

          {loginError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-bold">
              {loginError}
            </div>
          )}

          <div className="space-y-3">
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-brand-muted">اسم المستخدم</span>
              <input
                type="text"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-bold text-brand-muted">كلمة المرور</span>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className={inputCls}
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={loginLoading}
            className="w-full py-3 rounded-xl brand-cta-gradient font-black text-sm flex items-center justify-center gap-2"
          >
            {loginLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            دخول إلى لوحة التحكم
          </button>

          <Link
            href="/"
            className="block text-center text-xs text-brand-muted hover:text-brand-white pt-1"
          >
            ← العودة إلى المتجر الإلكتروني
          </Link>
        </form>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-brand-black text-brand-white pb-16">
      {/* Top Sticky Admin Bar */}
      <header className="sticky top-0 z-30 bg-brand-surface/95 backdrop-blur border-b border-brand-border px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl brand-cta-gradient flex items-center justify-center">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-black leading-tight">
                مركز التحكم الكامل بالمتجر (Storefront CMS)
              </h1>
              <p className="text-[11px] text-brand-muted">
                مرحباً {adminUser.name} • جميع التعديلات تُحفظ مباشرة في قاعدة البيانات الحية
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {settings && (
              <button
                type="button"
                onClick={() => void saveSettings({ isOpen: !settings.isOpen })}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
                  settings.isOpen
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {settings.isOpen ? '● المتجر مفتوح' : '● المتجر مغلق'}
              </button>
            )}
            <Link
              href="/"
              target="_blank"
              className="px-3 py-1.5 rounded-xl bg-brand-black hover:bg-brand-border border border-brand-border text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-brand-primary" />
              معاينة الموقع
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              خروج
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-4 space-y-4">
        {/* Global Feedback Toast */}
        {notice && (
          <div
            role="status"
            className={`p-3 rounded-xl text-xs font-bold border ${
              notice.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            {
              id: 'orders' as AdminTab,
              label: `الطلبات (${ordersData?.counts?.ACTIVE ?? 0})`,
              icon: ShoppingBag,
            },
            { id: 'banners' as AdminTab, label: 'البنرات والعروض المرئية', icon: Sparkles },
            { id: 'zones' as AdminTab, label: 'الأقسام ومناطق التوصيل', icon: MapPin },
            { id: 'offers' as AdminTab, label: `العروض (${offers.length})`, icon: BadgePercent },
            { id: 'products' as AdminTab, label: `المنتجات وصور R2 (${products.length})`, icon: Package },
            { id: 'settings' as AdminTab, label: 'الهوية والمظهر والإعدادات', icon: Palette },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition ${
                  active
                    ? 'brand-cta-gradient border-brand-highlight'
                    : 'bg-brand-surface border-brand-border text-brand-muted hover:text-brand-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* ==================== TAB 1: LIVE ORDERS & KPIs ==================== */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: 'طلبات أونلاين اليوم', val: ordersData?.stats?.todayOnlineOrders ?? 0 },
                {
                  label: 'مبيعات أونلاين اليوم',
                  val: `${(ordersData?.stats?.todayOnlineRevenue ?? 0).toFixed(2)} ج.م`,
                },
                { label: 'الأصناف المعروضة أونلاين', val: ordersData?.stats?.onlineProductsCount ?? 0 },
                { label: 'العروض النشطة حالياً', val: ordersData?.stats?.activeOffersCount ?? 0 },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-brand-surface border border-brand-border rounded-2xl p-3.5"
                >
                  <p className="text-[11px] text-brand-muted font-bold">{stat.label}</p>
                  <p className="text-xl font-black text-brand-tangerine mt-1">{stat.val}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-brand-surface border border-brand-border rounded-2xl p-3">
              <div className="flex gap-1.5 overflow-x-auto">
                {[
                  ['ACTIVE', 'النشطة'],
                  ['PENDING', 'جديد'],
                  ['CONFIRMED', 'مؤكد'],
                  ['PREPARING', 'تحضير'],
                  ['OUT_FOR_DELIVERY', 'في الطريق'],
                  ['DELIVERED', 'مكتمل'],
                  ['CANCELLED', 'ملغي'],
                  ['ALL', 'الكل'],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setOrdersFilter(k)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                      ordersFilter === k
                        ? 'bg-brand-primary/20 border-brand-primary text-brand-tangerine'
                        : 'bg-brand-black border-brand-border text-brand-muted'
                    }`}
                  >
                    {lbl} ({ordersData?.counts?.[k] ?? 0})
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void loadOrders(false)}
                className="px-3 py-1.5 rounded-xl bg-brand-black border border-brand-border text-xs font-bold inline-flex items-center gap-1"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingOrders ? 'animate-spin' : ''}`} />
                تحديث
              </button>
            </div>

            {/* Automatic Empty-Stock Conflict Alert Banner */}
            {ordersData?.stockShortageOrders &&
              ordersData.stockShortageOrders.length > 0 && (
                <div className="rounded-2xl bg-rose-50 border-2 border-rose-400 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-rose-800 font-black text-xs sm:text-sm">
                    <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 animate-pulse" />
                    <span>
                      تنبيه مخزون: يوجد {ordersData.stockShortageOrders.length} طلب معلق يحتوي على أصناف نفذت من المخزون!
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {ordersData.stockShortageOrders.map((ao) => (
                      <div
                        key={ao.id}
                        className="flex flex-wrap items-center justify-between gap-2 bg-white border border-rose-200 rounded-xl px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-mono font-black text-brand-white">{ao.orderNumber}</span>
                          <span className="mr-2 text-rose-800 font-semibold">
                            {ao.customerName} {ao.customerPhone ? `(${ao.customerPhone})` : ''}
                          </span>
                          <p className="text-[11px] text-amber-800 font-semibold">
                            {ao.outOfStockItems
                              .map(
                                (it) =>
                                  `${it.productName}: مطلوب ${it.requestedQty} / متاح ${it.availableQty}`
                              )
                              .join(' • ')}
                          </p>
                        </div>
                        {ao.customerPhone && (
                          <a
                            href={`https://wa.me/2${ao.customerPhone.replace(/[^0-9]/g, '').replace(/^2/, '')}?text=${encodeURIComponent(
                              `مرحباً، نعتذر لك من وفرة ماركت — الصنف (${ao.outOfStockItems
                                .map((it) => it.productName)
                                .join('، ')}) في طلبك رقم ${ao.orderNumber} غير متوفر حالياً في المخزون.`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            إبلاغ العميل واتساب
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {!ordersData || ordersData.orders.length === 0 ? (
              <div className="bg-brand-surface border border-brand-border rounded-2xl p-10 text-center text-xs text-brand-muted">
                لا توجد طلبات أونلاين في هذا القسم حالياً.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {ordersData.orders.map((ord) => {
                  const isPickup = ord.fulfillmentType === 'PICKUP';
                  const nextAction = isPickup
                    ? PICKUP_NEXT_STATUS_MAP[ord.orderStatus]
                    : NEXT_STATUS_MAP[ord.orderStatus];
                  return (
                    <div
                      key={ord.id}
                      className={`bg-brand-surface border rounded-2xl p-4 space-y-3 ${
                        ord.hasStockShortage
                          ? 'border-rose-500 shadow-lg shadow-rose-500/15'
                          : 'border-brand-border'
                      }`}
                    >
                      <div className="flex items-center justify-between border-b border-brand-border pb-2 gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-black text-sm">{ord.orderNumber}</span>
                          {isPickup ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                              <Store className="w-2.5 h-2.5" />
                              استلام من الفرع
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200 inline-flex items-center gap-1">
                              <Truck className="w-2.5 h-2.5" />
                              توصيل
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold brand-soft-badge border">
                            {ord.orderStatusLabel}
                          </span>
                          {ord.hasStockShortage ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white animate-pulse">
                              ⚠️ نفذ من المخزون
                            </span>
                          ) : ord.stockDeducted === false && ord.orderStatus === 'PENDING' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 border border-amber-200 text-amber-800">
                              يُخصم عند التأكيد
                            </span>
                          ) : ord.stockDeducted ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 border border-emerald-200 text-emerald-700">
                              ✓ تم خصم المخزون
                            </span>
                          ) : null}
                        </div>
                        <span className="font-black text-brand-tangerine text-sm">
                          {ord.cashDueOnDelivery.toFixed(2)} ج.م
                        </span>
                      </div>

                      {ord.hasStockShortage &&
                        ord.stockShortages &&
                        ord.stockShortages.length > 0 && (
                          <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 space-y-1.5 text-[11px]">
                            <p className="font-extrabold text-rose-800">
                              ⚠️ أصناف نفذت من المخزون:
                            </p>
                            {ord.stockShortages.map((sh) => (
                              <p key={sh.productId} className="text-amber-800 font-semibold">
                                • {sh.productName} (مطلوب {sh.requestedQty} / متاح {sh.availableQty})
                              </p>
                            ))}
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {ord.customerPhone && (
                                <a
                                  href={`https://wa.me/2${ord.customerPhone.replace(/[^0-9]/g, '').replace(/^2/, '')}?text=${encodeURIComponent(
                                    `مرحباً، نعتذر لك من وفرة ماركت — الصنف (${ord.stockShortages
                                      .map((s) => s.productName)
                                      .join('، ')}) في طلبك رقم ${ord.orderNumber} غير متوفر حالياً في المخزون.`
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-extrabold inline-flex items-center gap-1"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  واتساب للعميل
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  void handleUpdateOrderStatus(
                                    ord,
                                    'CANCELLED',
                                    `نعتذر، نفذت الكمية من المخزون للأصناف: ${ord.stockShortages!
                                      .map((s) => s.productName)
                                      .join('، ')}`
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-extrabold"
                              >
                                إلغاء الطلب وإبلاغ العميل (نفاد المخزون)
                              </button>
                            </div>
                          </div>
                        )}

                      <div className="text-xs space-y-1 text-brand-muted">
                        <p className="text-brand-white font-bold">
                          {ord.customerName} {ord.customerPhone ? `• ${ord.customerPhone}` : ''}
                        </p>
                        {ord.deliveryAddress && <p>📍 {ord.deliveryAddress}</p>}
                        {ord.deliveryNotes && <p className="text-amber-800 font-semibold">📝 {ord.deliveryNotes}</p>}
                      </div>

                      <div className="bg-brand-black rounded-xl p-2.5 text-[11px] space-y-1 max-h-28 overflow-y-auto">
                        {ord.items.map((it) => (
                          <div key={it.id} className="flex justify-between">
                            <span>
                              {it.productName} {formatOrderItemQty(it.quantity, it.weightUnit)}
                            </span>
                            <span className="font-bold text-brand-tangerine">
                              {it.lineTotal.toFixed(2)} ج.م
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {!isPickup && (
                          <input
                            type="text"
                            placeholder="اسم المندوب..."
                            value={
                              driverDrafts[ord.id] !== undefined
                                ? driverDrafts[ord.id]
                                : ord.assignedDriver || ''
                            }
                            onChange={(e) =>
                              setDriverDrafts((prev) => ({ ...prev, [ord.id]: e.target.value }))
                            }
                            className="flex-1 min-w-[120px] bg-brand-black border border-brand-border rounded-xl px-2.5 py-1.5 text-xs text-brand-white"
                          />
                        )}
                        {nextAction && (
                          <button
                            type="button"
                            disabled={
                              ord.orderStatus === 'PENDING' && Boolean(ord.hasStockShortage)
                            }
                            onClick={() => void handleUpdateOrderStatus(ord, nextAction.next)}
                            className="px-3.5 py-1.5 rounded-xl brand-cta-gradient text-xs font-extrabold disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {ord.orderStatus === 'PENDING' && ord.hasStockShortage
                              ? 'غير متاح بالمخزون'
                              : nextAction.label}
                          </button>
                        )}
                        {ord.orderStatus !== 'CANCELLED' && ord.orderStatus !== 'DELIVERED' && (
                          <button
                            type="button"
                            onClick={() => void handleUpdateOrderStatus(ord, 'CANCELLED')}
                            className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold"
                          >
                            إلغاء
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 2: HERO BANNERS MANAGER ==================== */}
        {activeTab === 'banners' && settings && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-brand-surface border border-brand-border rounded-2xl p-4">
              <div>
                <h2 className="text-sm font-black">إدارة البنرات الإعلانية (Hero Carousel)</h2>
                <p className="text-xs text-brand-muted">
                  أضف أو عدّل أو رتب البنرات وارفع صور 16:9 مباشرة إلى Cloudflare R2
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSettings((prev) =>
                      prev
                        ? {
                            ...prev,
                            banners: [
                              ...prev.banners,
                              {
                                id: `banner-${Date.now()}`,
                                badge: 'عرض جديد 🔥',
                                title: 'عنوان العرض الجديد',
                                subtitle: 'وصف قصير للعرض أو القسم المميز',
                                ctaLabel: 'تسوق الآن',
                                gradient: 'from-brand-black via-brand-surface to-brand-orange/40',
                                accentColor: 'bg-brand-orange text-brand-white',
                                filterOffersOnly: true,
                                isActive: true,
                              },
                            ],
                          }
                        : prev
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-brand-black border border-brand-border text-xs font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-4 h-4 text-brand-primary" />
                  إضافة بانر
                </button>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void saveSettings()}
                  className="px-4 py-2 rounded-xl brand-cta-gradient text-xs font-black inline-flex items-center gap-1.5"
                >
                  {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  حفظ ونشر البنرات
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {settings.banners.map((banner, idx) => (
                <div
                  key={banner.id}
                  className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-brand-border pb-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-lg bg-brand-black text-xs font-black">
                        #{idx + 1}
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={banner.isActive !== false}
                          onChange={(e) => {
                            const next = [...settings.banners];
                            next[idx] = { ...banner, isActive: e.target.checked };
                            setSettings({ ...settings, banners: next });
                          }}
                        />
                        ظاهر على الموقع
                      </label>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...settings.banners];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          setSettings({ ...settings, banners: next });
                        }}
                        className="p-1.5 rounded-lg bg-brand-black border border-brand-border disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === settings.banners.length - 1}
                        onClick={() => {
                          const next = [...settings.banners];
                          [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                          setSettings({ ...settings, banners: next });
                        }}
                        className="p-1.5 rounded-lg bg-brand-black border border-brand-border disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = settings.banners.filter((_, i) => i !== idx);
                          setSettings({ ...settings, banners: next });
                        }}
                        className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="text-brand-muted font-bold">الشارة (Badge)</span>
                      <input
                        className={inputCls}
                        value={banner.badge}
                        onChange={(e) => {
                          const next = [...settings.banners];
                          next[idx] = { ...banner, badge: e.target.value };
                          setSettings({ ...settings, banners: next });
                        }}
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-brand-muted font-bold">العنوان الرئيسي</span>
                      <input
                        className={inputCls}
                        value={banner.title}
                        onChange={(e) => {
                          const next = [...settings.banners];
                          next[idx] = { ...banner, title: e.target.value };
                          setSettings({ ...settings, banners: next });
                        }}
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-brand-muted font-bold">نص الزر (CTA)</span>
                      <input
                        className={inputCls}
                        value={banner.ctaLabel}
                        onChange={(e) => {
                          const next = [...settings.banners];
                          next[idx] = { ...banner, ctaLabel: e.target.value };
                          setSettings({ ...settings, banners: next });
                        }}
                      />
                    </label>
                    <label className="space-y-1 text-xs md:col-span-2">
                      <span className="text-brand-muted font-bold">الوصف</span>
                      <input
                        className={inputCls}
                        value={banner.subtitle}
                        onChange={(e) => {
                          const next = [...settings.banners];
                          next[idx] = { ...banner, subtitle: e.target.value };
                          setSettings({ ...settings, banners: next });
                        }}
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="text-brand-muted font-bold">الإجراء عند النقر</span>
                      <select
                        className={inputCls}
                        value={
                          banner.filterOffersOnly
                            ? '__OFFERS__'
                            : banner.targetCategory || '__WALLET__'
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          const next = [...settings.banners];
                          if (val === '__OFFERS__') {
                            next[idx] = {
                              ...banner,
                              filterOffersOnly: true,
                              targetCategory: undefined,
                            };
                          } else if (val === '__WALLET__') {
                            next[idx] = {
                              ...banner,
                              filterOffersOnly: false,
                              targetCategory: undefined,
                            };
                          } else {
                            next[idx] = {
                              ...banner,
                              filterOffersOnly: false,
                              targetCategory: val,
                            };
                          }
                          setSettings({ ...settings, banners: next });
                        }}
                      >
                        <option value="__OFFERS__">عرض قسم التخفيضات</option>
                        <option value="__WALLET__">فتح محفظتي والنقاط</option>
                        {Array.from(new Set(products.map((p) => p.category))).map((cat) => (
                          <option key={cat} value={cat}>
                            فتح قسم: {cat}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {banner.imageUrl && (
                      <div className="w-16 h-10 rounded-lg bg-brand-black border border-brand-border overflow-hidden shrink-0">
                        <img
                          key={banner.imageUrl}
                          src={banner.imageUrl}
                          alt={banner.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <input
                      dir="ltr"
                      placeholder="رابط صورة البانر (أو ارفع مباشرة إلى R2)"
                      className={`${inputCls} flex-1 font-mono`}
                      value={banner.imageUrl || ''}
                      onChange={(e) => {
                        const next = [...settings.banners];
                        next[idx] = { ...banner, imageUrl: e.target.value };
                        setSettings({ ...settings, banners: next });
                      }}
                    />
                    <label className="px-3.5 py-2 rounded-xl bg-brand-primary/20 border border-brand-primary text-brand-tangerine text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5">
                      {uploadingKey === `banners:${banner.id}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      رفع صورة لـ R2
                      <input
                        type="file"
                        accept="image/webp,image/jpeg,image/png,image/avif"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          const url = await uploadToR2('banners', banner.id, file);
                          if (url) {
                            const next = [...settings.banners];
                            next[idx] = { ...banner, imageUrl: url };
                            setSettings({ ...settings, banners: next });
                            await saveSettings({ banners: next });
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== TAB 3: CATEGORIES & DELIVERY ZONES ==================== */}
        {activeTab === 'zones' && settings && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Delivery Zones */}
            <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-black flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-brand-primary" />
                    مناطق التوصيل والرسوم
                  </h2>
                  <p className="text-[11px] text-brand-muted">
                    حدد كل منطقة مع رسوم التوصيل والمدة المتوقعة لها (ترك الرسوم 0 يستخدم رسوم التوصيل الافتراضية للمتجر: {settings.deliveryFee} ج.م)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSettings({
                      ...settings,
                      deliveryZones: [
                        ...settings.deliveryZones,
                        {
                          id: `zone-${Date.now()}`,
                          name: 'منطقة جديدة',
                          fee: 10,
                          eta: '35 دقيقة',
                          isActive: true,
                        },
                      ],
                    })
                  }
                  className="px-2.5 py-1.5 rounded-xl bg-brand-black border border-brand-border text-xs font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5 text-brand-primary" />
                  إضافة منطقة
                </button>
              </div>

              <div className="space-y-2">
                {settings.deliveryZones.map((zone, idx) => (
                  <div
                    key={zone.id}
                    className="bg-brand-black border border-brand-border rounded-xl p-2.5 grid grid-cols-12 gap-2 items-center"
                  >
                    <input
                      className="col-span-5 bg-brand-surface border border-brand-border rounded-lg px-2 py-1.5 text-xs text-brand-white"
                      value={zone.name}
                      onChange={(e) => {
                        const next = [...settings.deliveryZones];
                        next[idx] = { ...zone, name: e.target.value };
                        setSettings({ ...settings, deliveryZones: next });
                      }}
                    />
                    <input
                      type="number"
                      min="0"
                      className="col-span-2 bg-brand-surface border border-brand-border rounded-lg px-2 py-1.5 text-xs text-brand-white"
                      value={zone.fee}
                      title="رسوم التوصيل (ج.م)"
                      onChange={(e) => {
                        const next = [...settings.deliveryZones];
                        next[idx] = { ...zone, fee: Number(e.target.value) || 0 };
                        setSettings({ ...settings, deliveryZones: next });
                      }}
                    />
                    <input
                      className="col-span-3 bg-brand-surface border border-brand-border rounded-lg px-2 py-1.5 text-xs text-brand-white"
                      value={zone.eta}
                      placeholder="30 دقيقة"
                      onChange={(e) => {
                        const next = [...settings.deliveryZones];
                        next[idx] = { ...zone, eta: e.target.value };
                        setSettings({ ...settings, deliveryZones: next });
                      }}
                    />
                    <div className="col-span-2 flex items-center justify-end gap-1">
                      <input
                        type="checkbox"
                        checked={zone.isActive}
                        title="تفعيل المنطقة"
                        onChange={(e) => {
                          const next = [...settings.deliveryZones];
                          next[idx] = { ...zone, isActive: e.target.checked };
                          setSettings({ ...settings, deliveryZones: next });
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSettings({
                            ...settings,
                            deliveryZones: settings.deliveryZones.filter((_, i) => i !== idx),
                          })
                        }
                        className="p-1 text-rose-600 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Category Chips */}
            <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-black flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-brand-primary" />
                    شريط الأقسام والأيقونات
                  </h2>
                  <p className="text-[11px] text-brand-muted">
                    رتّب الأقسام الظاهرة في الشريط العلوي وعدّل الإيموجي الخاص بكل قسم
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSettings({
                      ...settings,
                      featuredCategories: [
                        ...settings.featuredCategories,
                        {
                          id: `cat-${Date.now()}`,
                          name: 'قسم جديد',
                          label: '🛍️ قسم جديد',
                          emoji: '🛍️',
                          isVisible: true,
                        },
                      ],
                    })
                  }
                  className="px-2.5 py-1.5 rounded-xl bg-brand-black border border-brand-border text-xs font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5 text-brand-primary" />
                  إضافة قسم
                </button>
              </div>

              <div className="space-y-2 max-h-[380px] overflow-y-auto">
                {settings.featuredCategories.map((cat, idx) => (
                  <div
                    key={cat.id}
                    className="bg-brand-black border border-brand-border rounded-xl p-2 flex items-center gap-2"
                  >
                    <input
                      className="w-12 text-center bg-brand-surface border border-brand-border rounded-lg py-1 text-sm"
                      value={cat.emoji}
                      onChange={(e) => {
                        const next = [...settings.featuredCategories];
                        next[idx] = {
                          ...cat,
                          emoji: e.target.value,
                          label: `${e.target.value} ${cat.name}`,
                        };
                        setSettings({ ...settings, featuredCategories: next });
                      }}
                    />
                    <input
                      className="flex-1 bg-brand-surface border border-brand-border rounded-lg px-2 py-1 text-xs text-brand-white"
                      value={cat.name}
                      onChange={(e) => {
                        const next = [...settings.featuredCategories];
                        next[idx] = {
                          ...cat,
                          name: e.target.value,
                          label: `${cat.emoji} ${e.target.value}`,
                        };
                        setSettings({ ...settings, featuredCategories: next });
                      }}
                    />
                    <input
                      type="checkbox"
                      checked={cat.isVisible !== false}
                      title="إظهار القسم"
                      onChange={(e) => {
                        const next = [...settings.featuredCategories];
                        next[idx] = { ...cat, isVisible: e.target.checked };
                        setSettings({ ...settings, featuredCategories: next });
                      }}
                    />
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const next = [...settings.featuredCategories];
                        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                        setSettings({ ...settings, featuredCategories: next });
                      }}
                      className="p-1 text-brand-muted disabled:opacity-25"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          featuredCategories: settings.featuredCategories.filter(
                            (_, i) => i !== idx
                          ),
                        })
                      }
                      className="p-1 text-rose-600 hover:text-rose-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2 flex justify-end">
              <button
                type="button"
                disabled={savingSettings}
                onClick={() => void saveSettings()}
                className="px-5 py-2.5 rounded-xl brand-cta-gradient text-xs font-black inline-flex items-center gap-2"
              >
                {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                حفظ المناطق والأقسام على الموقع
              </button>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: LIVE OFFERS MANAGER ==================== */}
        {activeTab === 'offers' && (
          <div className="space-y-4">
            <form
              onSubmit={handleCreateOffer}
              className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-3"
            >
              <h2 className="text-sm font-black">إنشاء عرض تخفيض مباشر على المتجر</h2>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
                <select
                  required
                  value={newOffer.productId}
                  onChange={(e) => setNewOffer({ ...newOffer, productId: e.target.value })}
                  className={`${inputCls} md:col-span-2`}
                >
                  <option value="">-- اختر الصنف --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.retailPrice.toFixed(2)} ج.م)
                    </option>
                  ))}
                </select>
                <input
                  className={inputCls}
                  placeholder="عنوان الشارة (مثل: خصم 15%)"
                  value={newOffer.title}
                  onChange={(e) => setNewOffer({ ...newOffer, title: e.target.value })}
                />
                <div className="flex gap-1.5">
                  <select
                    className={`${inputCls} w-28`}
                    value={newOffer.discountType}
                    onChange={(e) =>
                      setNewOffer({
                        ...newOffer,
                        discountType: e.target.value as 'PERCENT' | 'FIXED_PRICE',
                      })
                    }
                  >
                    <option value="PERCENT">نسبة %</option>
                    <option value="FIXED_PRICE">سعر ثابت</option>
                  </select>
                  {newOffer.discountType === 'PERCENT' ? (
                    <input
                      type="number"
                      min="1"
                      max="99"
                      required
                      placeholder="%"
                      className={inputCls}
                      value={newOffer.discountPercent}
                      onChange={(e) =>
                        setNewOffer({ ...newOffer, discountPercent: e.target.value })
                      }
                    />
                  ) : (
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      required
                      placeholder="السعر"
                      className={inputCls}
                      value={newOffer.offerPrice}
                      onChange={(e) =>
                        setNewOffer({ ...newOffer, offerPrice: e.target.value })
                      }
                    />
                  )}
                </div>
                <input
                  type="datetime-local"
                  required
                  className={inputCls}
                  value={newOffer.endsAt}
                  onChange={(e) => setNewOffer({ ...newOffer, endsAt: e.target.value })}
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl brand-cta-gradient text-xs font-black inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                نشر العرض الآن
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {offers.map((o) => {
                const expired = new Date(o.endsAt) < new Date();
                return (
                  <div
                    key={o.id}
                    className="bg-brand-surface border border-brand-border rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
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
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch('/api/admin/offers', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ id: o.id, isActive: !o.isActive }),
                          });
                          await loadOffers();
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${
                          o.isActive
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-brand-black border-brand-border text-brand-muted'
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
                          flash('ok', 'تم حذف العرض');
                          await loadOffers();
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
          </div>
        )}

        {/* ==================== TAB 5: PRODUCTS & CLOUDFLARE R2 MEDIA ==================== */}
        {activeTab === 'products' && (
          <div className="space-y-4">
            <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="text-sm font-black">إدارة المنتجات على الموقع وصور Cloudflare R2</h2>
                <p className="text-xs text-brand-muted">
                  Bucket: <strong className="text-brand-white">{r2Status?.bucketName || 'alamir-media'}</strong> •{' '}
                  {r2Status?.s3Configured ? (
                    <span className="text-emerald-700 font-bold">
                      الرفع المباشر لـ R2 مفعّل ({r2Status.indexedCount} صورة مفهرسة)
                    </span>
                  ) : (
                    <span className="text-amber-700 font-bold">
                      أضف R2_ACCESS_KEY_ID و R2_SECRET_ACCESS_KEY في .env.local لتفعيل زر الرفع المباشر
                    </span>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownloadCategoryExcel()}
                  className="px-3.5 py-2 rounded-xl bg-brand-black border border-brand-border hover:border-cyan-600 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-700" />
                  تحميل إكسيل الأقسام (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => setCatImportOpen((v) => !v)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
                    catImportOpen
                      ? 'bg-cyan-50 border-cyan-500 text-cyan-800'
                      : 'bg-brand-black border-brand-border hover:border-cyan-600'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-cyan-700" />
                  تحديث الأقسام من إكسيل
                </button>
                <button
                  type="button"
                  onClick={() => void loadProductsAndR2(true)}
                  className="px-3.5 py-2 rounded-xl bg-brand-black border border-brand-border text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-brand-primary" />
                  تحديث الفهرس من R2
                </button>
              </div>
            </div>

            {catImportOpen && (
              <div className="bg-brand-surface border border-cyan-300 rounded-2xl p-4 space-y-3 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-cyan-800">
                      تحديث أقسام المنتجات من ملف إكسيل (.xlsx / .csv)
                    </h3>
                    <p className="text-[11px] text-brand-muted mt-0.5">
                      يدعم القالب الخاص بالمتجر أو قالب نظام الكاشير POS (يحدّث عمود القسم/الفئة فقط دون تعديل الأسعار أو المخزون أو الصور).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCatImportOpen(false);
                      setCatImportFile(null);
                      setCatImportPreview(null);
                    }}
                    className="px-3 py-1 rounded-xl bg-brand-black border border-brand-border text-xs font-bold text-brand-muted"
                  >
                    إغلاق
                  </button>
                </div>

                <label className="flex flex-col items-center justify-center gap-1.5 border-2 border-dashed border-brand-border hover:border-cyan-600 rounded-xl p-4 cursor-pointer bg-brand-black/60 text-center">
                  <Upload className="w-5 h-5 text-cyan-700" />
                  <span className="text-xs font-bold">
                    {catImportFile
                      ? `الملف المحدد: ${catImportFile.name}`
                      : 'اضغط لاختيار ملف إكسيل (.xlsx أو .csv)'}
                  </span>
                  <span className="text-[10px] text-brand-muted">
                    الأعمدة المطلوبة: (الباركود أو اسم الصنف) + (القسم / التصنيف / الفئة)
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleCategoryExcelSelected(f);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>

                {catImportBusy && (
                  <div className="flex items-center justify-center gap-2 py-3 text-xs text-cyan-700 font-bold">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    جاري معالجة ملف الإكسيل...
                  </div>
                )}

                {catImportPreview && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
                          سيتم تحديثه: {catImportPreview.updatedCount}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-brand-black border border-brand-border text-brand-muted font-bold">
                          بدون تغيير: {catImportPreview.unchangedCount}
                        </span>
                        {catImportPreview.notFoundCount > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                            غير موجود: {catImportPreview.notFoundCount}
                          </span>
                        )}
                        {catImportPreview.emptyCategoryCount > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-bold">
                            قسم فارغ: {catImportPreview.emptyCategoryCount}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowOnlyCatUpdates((v) => !v)}
                        className="px-2.5 py-1 rounded-lg bg-brand-black border border-brand-border text-[11px] font-bold"
                      >
                        {showOnlyCatUpdates ? 'عرض كل الصفوف' : 'عرض الصفوف المعدّلة فقط'}
                      </button>
                    </div>

                    <div className="max-h-60 overflow-y-auto border border-brand-border rounded-xl">
                      <table className="w-full text-right text-xs border-collapse">
                        <thead className="bg-brand-black sticky top-0 text-brand-muted border-b border-brand-border">
                          <tr>
                            <th className="py-2 px-2">#</th>
                            <th className="py-2 px-2">الباركود</th>
                            <th className="py-2 px-2">اسم الصنف</th>
                            <th className="py-2 px-2">القسم الحالي</th>
                            <th className="py-2 px-2">القسم الجديد</th>
                            <th className="py-2 px-2">الحالة</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-border/60">
                          {catImportPreview.rows
                            .filter((r) => !showOnlyCatUpdates || r.status === 'UPDATE')
                            .map((r) => (
                              <tr
                                key={r.rowNumber}
                                className={
                                  r.status === 'UPDATE'
                                    ? 'bg-emerald-50/70'
                                    : r.status === 'NOT_FOUND'
                                    ? 'bg-rose-50/70 text-rose-700'
                                    : 'text-brand-muted'
                                }
                              >
                                <td className="py-1.5 px-2 font-mono">{r.rowNumber}</td>
                                <td className="py-1.5 px-2 font-mono">{r.barcode || '-'}</td>
                                <td className="py-1.5 px-2 font-bold text-brand-white">
                                  {r.name}
                                </td>
                                <td className="py-1.5 px-2">{r.oldCategory}</td>
                                <td className="py-1.5 px-2 font-bold text-cyan-700">
                                  {r.newCategory || '-'}
                                </td>
                                <td className="py-1.5 px-2 font-bold">
                                  {r.status === 'UPDATE'
                                    ? '✔ سيتم التحديث'
                                    : r.status === 'UNCHANGED'
                                    ? '— بدون تغيير'
                                    : r.status === 'NOT_FOUND'
                                    ? '✖ غير موجود'
                                    : '⚠ قسم فارغ'}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={catImportBusy || catImportPreview.updatedCount === 0}
                        onClick={() => void handleConfirmCategoryExcel()}
                        className="px-4 py-2 rounded-xl brand-cta-gradient text-xs font-black disabled:opacity-40"
                      >
                        تأكيد تحديث الأقسام ({catImportPreview.updatedCount})
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2 bg-brand-surface border border-brand-border rounded-2xl p-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-brand-muted" />
                <input
                  className={`${inputCls} pr-9`}
                  placeholder="بحث باسم الصنف أو الباركود أو القسم..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                />
              </div>
              <div className="flex gap-1">
                {(
                  [
                    ['ALL', 'الكل'],
                    ['ONLINE', 'ظاهر أونلاين'],
                    ['HIDDEN', 'مخفي'],
                    ['NO_IMG', 'بدون صورة R2'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setProductFilter(k)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                      productFilter === k
                        ? 'bg-brand-primary/20 border-brand-primary text-brand-tangerine'
                        : 'bg-brand-black border-brand-border text-brand-muted'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-bold text-brand-muted self-center mr-auto">
                عرض {filteredProducts.length} من أصل {products.length} منتج
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredProducts.map((p) => {
                const isEditing = editingProdId === p.id;
                const isUploading = uploadingKey === `products:${p.barcode}`;
                return (
                  <div
                    key={p.id}
                    className="bg-brand-surface border border-brand-border rounded-2xl p-3.5 space-y-2.5"
                  >
                    <div className="flex gap-3">
                      <div className="w-16 h-16 rounded-xl bg-white border border-brand-border overflow-hidden shrink-0 flex items-center justify-center">
                        {p.imageUrl ? (
                          <img
                            key={p.imageUrl}
                            src={p.imageUrl}
                            alt={p.name}
                            loading="lazy"
                            className="w-full h-full object-contain p-0.5"
                          />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-brand-muted opacity-40" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-xs font-extrabold line-clamp-2">{p.name}</p>
                        <p className="font-mono text-[10px] text-brand-muted">{p.barcode}</p>
                        <p className="text-xs font-black text-brand-tangerine">
                          {p.retailPrice.toFixed(2)}{' '}
                          {isWeighedProduct({ weightUnit: p.weightUnit })
                            ? 'ج.م / كجم'
                            : 'ج.م'}{' '}
                          • مخزون:{' '}
                          {isWeighedProduct({ weightUnit: p.weightUnit })
                            ? formatWeightGrams(p.availableStock)
                            : p.availableStock}
                        </p>
                        {isWeighedProduct({ weightUnit: p.weightUnit }) && (
                          <p className="text-[10px] font-bold text-cyan-800 inline-flex items-center gap-1">
                            <Scale className="w-3 h-3" />
                            <span>
                              يباع بالوزن
                              {Number(p.minWeightOrderAmount ?? 0) > 0
                                ? ` • حد أدنى ${Number(p.minWeightOrderAmount).toFixed(0)} ج.م`
                                : ''}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2 pt-1 border-t border-brand-border">
                        <input
                          className={inputCls}
                          value={prodDraft.name}
                          onChange={(e) => setProdDraft({ ...prodDraft, name: e.target.value })}
                          placeholder="اسم المنتج"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            className={inputCls}
                            value={prodDraft.category}
                            onChange={(e) =>
                              setProdDraft({ ...prodDraft, category: e.target.value })
                            }
                            placeholder="القسم"
                          />
                          <input
                            type="number"
                            step="0.5"
                            className={inputCls}
                            value={prodDraft.retailPrice}
                            onChange={(e) =>
                              setProdDraft({ ...prodDraft, retailPrice: e.target.value })
                            }
                            placeholder={prodDraft.isSoldByWeight ? 'سعر الكيلو' : 'السعر'}
                          />
                        </div>

                        <div className="p-2.5 rounded-xl bg-brand-black border border-brand-border space-y-2 text-[11px]">
                          <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={prodDraft.isSoldByWeight}
                              onChange={(e) =>
                                setProdDraft({
                                  ...prodDraft,
                                  isSoldByWeight: e.target.checked,
                                  weightUnit: e.target.checked ? 'كجم' : 'قطعة',
                                })
                              }
                            />
                            <span>
                              ⚖️ يُباع بالوزن (يطلب المبلغ بالجنيه ويحسب الجرامات تلقائياً)
                            </span>
                          </label>
                          {prodDraft.isSoldByWeight && (
                            <label className="block space-y-1">
                              <span className="font-bold text-brand-muted block">
                                الحد الأدنى للشراء بالمبلغ (ج.م) — اتركه 0 بدون حد أدنى:
                              </span>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  className={`${inputCls} flex-1`}
                                  value={prodDraft.minWeightOrderAmount}
                                  onChange={(e) =>
                                    setProdDraft({
                                      ...prodDraft,
                                      minWeightOrderAmount: e.target.value,
                                    })
                                  }
                                  placeholder="مثال: 25"
                                />
                                {Number(prodDraft.minWeightOrderAmount) > 0 &&
                                  Number(prodDraft.retailPrice) > 0 && (
                                    <span className="text-[10px] font-bold text-amber-800 shrink-0">
                                      ≈{' '}
                                      {
                                        calculateWeightFromMoney(
                                          Number(prodDraft.minWeightOrderAmount),
                                          Number(prodDraft.retailPrice)
                                        ).formattedGrams
                                      }
                                    </span>
                                  )}
                              </div>
                            </label>
                          )}
                        </div>
                        <input
                          className={inputCls}
                          value={prodDraft.description}
                          onChange={(e) =>
                            setProdDraft({ ...prodDraft, description: e.target.value })
                          }
                          placeholder="وصف قصير للمتجر..."
                        />
                        <input
                          dir="ltr"
                          className={`${inputCls} font-mono`}
                          value={prodDraft.imageUrl}
                          onChange={(e) =>
                            setProdDraft({ ...prodDraft, imageUrl: e.target.value })
                          }
                          placeholder="https://pub-....r2.dev/products/..."
                        />
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleSaveProductEdit(p.id)}
                            className="flex-1 py-1.5 rounded-xl brand-cta-gradient text-xs font-extrabold"
                          >
                            حفظ
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingProdId(null)}
                            className="px-3 py-1.5 rounded-xl bg-brand-black border border-brand-border text-xs"
                          >
                            إلغاء
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-brand-border">
                        <button
                          type="button"
                          onClick={() => void handleToggleProductOnline(p)}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${
                            p.isAvailableOnline
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-brand-black border-brand-border text-brand-muted'
                          }`}
                        >
                          {p.isAvailableOnline ? '✓ ظاهر أونلاين' : 'مخفي'}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingProdId(p.id);
                            const soldByWeight = isWeighedProduct({
                              weightUnit: p.weightUnit,
                            });
                            setProdDraft({
                              name: p.name,
                              category: p.category,
                              weightUnit: p.weightUnit,
                              isSoldByWeight: soldByWeight,
                              minWeightOrderAmount: String(
                                Number(p.minWeightOrderAmount ?? 0)
                              ),
                              retailPrice: String(p.retailPrice),
                              description: p.description,
                              imageUrl: p.imageUrl || '',
                            });
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-brand-black border border-brand-border text-[11px] font-bold"
                        >
                          تعديل
                        </button>

                        <label className="flex-1 py-1.5 px-2.5 rounded-xl bg-brand-primary/20 border border-brand-primary text-brand-tangerine text-[11px] font-extrabold text-center cursor-pointer inline-flex items-center justify-center gap-1">
                          {isUploading ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3" />
                          )}
                          صورة R2
                          <input
                            type="file"
                            accept="image/webp,image/jpeg,image/png,image/avif"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              const url = await uploadToR2('products', p.barcode, file, {
                                productId: p.id,
                                productName: p.name,
                              });
                              if (url) {
                                setProducts((prev) =>
                                  prev.map((item) =>
                                    item.id === p.id
                                      ? { ...item, imageUrl: url, hasIndexedR2Image: true }
                                      : item
                                  )
                                );
                                await loadProductsAndR2(true);
                              }
                            }}
                          />
                        </label>

                        {p.hasIndexedR2Image && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`حذف صورة ${p.name} من Cloudflare R2؟`)) return;
                              const res = await fetch(
                                `/api/admin/media?productId=${encodeURIComponent(p.id)}&barcode=${encodeURIComponent(p.barcode)}`,
                                { method: 'DELETE' }
                              );
                              if (res.ok) {
                                setProducts((prev) =>
                                  prev.map((item) =>
                                    item.id === p.id
                                      ? { ...item, imageUrl: null, hasIndexedR2Image: false, r2Key: null }
                                      : item
                                  )
                                );
                                flash('ok', 'تم حذف الصورة من R2 ومن المنتج');
                                await loadProductsAndR2(true);
                              } else {
                                flash('err', 'تعذر حذف الصورة من R2');
                              }
                            }}
                            className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== TAB 6: BRANDING, THEME & STORE SETTINGS ==================== */}
        {activeTab === 'settings' && settings && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveSettings();
            }}
            className="bg-brand-surface border border-brand-border rounded-2xl p-5 space-y-5"
          >
            <h2 className="text-base font-black border-b border-brand-border pb-3">
              الهوية والمظهر وإعدادات المتجر الكاملة
            </h2>

            {/* Branding & Logo */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span className="font-bold text-brand-muted">اسم المتجر</span>
                <input
                  className={inputCls}
                  value={settings.storeName}
                  onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-bold text-brand-muted">الشعار الفرعي (Tagline)</span>
                <input
                  className={inputCls}
                  value={settings.tagline}
                  onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                />
              </label>
              <div className="md:col-span-2 space-y-1 text-xs">
                <span className="font-bold text-brand-muted">شعار المتجر (Logo URL على R2)</span>
                <div className="flex items-center gap-2">
                  {settings.logoUrl && (
                    <div className="w-10 h-10 rounded-xl bg-white border border-brand-border overflow-hidden shrink-0">
                      <img
                        key={settings.logoUrl}
                        src={settings.logoUrl}
                        alt="شعار المتجر"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                  <input
                    dir="ltr"
                    className={`${inputCls} font-mono flex-1`}
                    value={settings.logoUrl}
                    placeholder="https://pub-....r2.dev/branding/logo.webp"
                    onChange={(e) => setSettings({ ...settings, logoUrl: e.target.value })}
                  />
                  <label className="px-3.5 py-2 rounded-xl bg-brand-primary/20 border border-brand-primary text-brand-tangerine font-extrabold cursor-pointer inline-flex items-center gap-1 shrink-0">
                    {uploadingKey === 'branding:logo' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    رفع لوجو
                    <input
                      type="file"
                      accept="image/webp,image/jpeg,image/png,image/avif"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        const url = await uploadToR2('branding', 'logo', file);
                        if (url) {
                          setSettings({ ...settings, logoUrl: url });
                          await saveSettings({ logoUrl: url });
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Collect from Store (Pickup) Settings */}
            <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-extrabold text-emerald-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.pickupEnabled !== false}
                    onChange={(e) =>
                      setSettings({ ...settings, pickupEnabled: e.target.checked })
                    }
                  />
                  🏪 تفعيل خيار الاستلام من الفرع (Collect from Store — بدون رسوم توصيل)
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-bold text-brand-muted">عنوان الفرع للاستلام</span>
                  <input
                    className={inputCls}
                    placeholder="الفرع الرئيسي — وفرة ماركت"
                    value={settings.storePickupAddress || ''}
                    onChange={(e) =>
                      setSettings({ ...settings, storePickupAddress: e.target.value })
                    }
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-bold text-brand-muted">مدة تجهيز طلب الاستلام</span>
                  <input
                    className={inputCls}
                    placeholder="15 - 20 دقيقة"
                    value={settings.pickupEta || ''}
                    onChange={(e) =>
                      setSettings({ ...settings, pickupEta: e.target.value })
                    }
                  />
                </label>
              </div>
            </div>

            {/* Announcement Bar */}
            <div className="p-3.5 rounded-xl bg-brand-black border border-brand-border space-y-2">
              <label className="inline-flex items-center gap-2 text-xs font-extrabold cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.announcementEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, announcementEnabled: e.target.checked })
                  }
                />
                تفعيل شريط الإعلانات العلوي في المتجر
              </label>
              <input
                className={inputCls}
                placeholder="مثال: توصيل مجاني للطلبات فوق 300 ج.م اليوم فقط! 🎉"
                value={settings.announcementText}
                onChange={(e) =>
                  setSettings({ ...settings, announcementText: e.target.value })
                }
              />
            </div>

            {/* Pricing, Limits & Contact */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1 text-xs">
                <span className="font-bold text-brand-muted">الحد الأدنى للطلب (ج.م)</span>
                <input
                  type="number"
                  min="0"
                  className={inputCls}
                  value={settings.minOrderAmount}
                  onChange={(e) =>
                    setSettings({ ...settings, minOrderAmount: Number(e.target.value) || 0 })
                  }
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-bold text-brand-muted">توصيل مجاني فوق (ج.م)</span>
                <input
                  type="number"
                  min="0"
                  className={inputCls}
                  value={settings.freeDeliveryThreshold}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      freeDeliveryThreshold: Number(e.target.value) || 0,
                    })
                  }
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-bold text-brand-muted">رسوم التوصيل الافتراضية</span>
                <input
                  type="number"
                  min="0"
                  className={inputCls}
                  value={settings.deliveryFee}
                  onChange={(e) =>
                    setSettings({ ...settings, deliveryFee: Number(e.target.value) || 0 })
                  }
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-bold text-brand-muted">رقم واتساب للتواصل السريع</span>
                <input
                  dir="ltr"
                  placeholder="2010xxxxxxxx"
                  className={`${inputCls} font-mono`}
                  value={settings.whatsappNumber}
                  onChange={(e) =>
                    setSettings({ ...settings, whatsappNumber: e.target.value })
                  }
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-bold text-brand-muted">هاتف الدعم / الخط الساخن</span>
                <input
                  dir="ltr"
                  placeholder="010xxxxxxxx"
                  className={`${inputCls} font-mono`}
                  value={settings.supportPhone}
                  onChange={(e) =>
                    setSettings({ ...settings, supportPhone: e.target.value })
                  }
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-bold text-brand-muted">مواعيد العمل</span>
                <input
                  className={inputCls}
                  value={settings.openingHours}
                  onChange={(e) =>
                    setSettings({ ...settings, openingHours: e.target.value })
                  }
                />
              </label>
            </div>

            {/* Live Theme Colors */}
            <div className="p-4 rounded-xl bg-brand-black border border-brand-border space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold">ألوان وهوية المتجر المباشرة</span>
                <div className="flex flex-wrap gap-1.5">
                  {THEME_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          themePrimary: preset.primary,
                          themeSecondary: preset.secondary,
                          themeAccent: preset.accent,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-brand-surface border border-brand-border text-[11px] font-bold inline-flex items-center gap-1.5"
                    >
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: preset.primary }}
                      />
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="text-brand-muted">اللون الأساسي</span>
                  <input
                    type="color"
                    value={settings.themePrimary}
                    onChange={(e) => setSettings({ ...settings, themePrimary: e.target.value })}
                    className="w-full h-10 rounded-lg bg-brand-surface border border-brand-border cursor-pointer"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-brand-muted">اللون الثانوي</span>
                  <input
                    type="color"
                    value={settings.themeSecondary}
                    onChange={(e) => setSettings({ ...settings, themeSecondary: e.target.value })}
                    className="w-full h-10 rounded-lg bg-brand-surface border border-brand-border cursor-pointer"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-brand-muted">لون التمييز</span>
                  <input
                    type="color"
                    value={settings.themeAccent}
                    onChange={(e) => setSettings({ ...settings, themeAccent: e.target.value })}
                    className="w-full h-10 rounded-lg bg-brand-surface border border-brand-border cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Payment Methods & R2 URL & Footer */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-brand-black border border-brand-border space-y-2 text-xs">
                <span className="font-bold text-brand-muted block">طرق الدفع المتاحة</span>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.paymentMethods.cash}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          paymentMethods: { ...settings.paymentMethods, cash: e.target.checked },
                        })
                      }
                    />
                    الدفع عند الاستلام (كاش)
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.paymentMethods.wallet}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          paymentMethods: {
                            ...settings.paymentMethods,
                            wallet: e.target.checked,
                          },
                        })
                      }
                    />
                    محفظة الفكة
                  </label>
                </div>
              </div>

              <label className="space-y-1 text-xs">
                <span className="font-bold text-brand-muted">نص التذييل (Footer)</span>
                <input
                  className={inputCls}
                  value={settings.footerText}
                  onChange={(e) => setSettings({ ...settings, footerText: e.target.value })}
                />
              </label>

              <label className="space-y-1 text-xs md:col-span-2">
                <span className="font-bold text-brand-muted">رابط Cloudflare R2 العام</span>
                <input
                  dir="ltr"
                  className={`${inputCls} font-mono`}
                  value={settings.r2PublicBaseUrl}
                  onChange={(e) =>
                    setSettings({ ...settings, r2PublicBaseUrl: e.target.value })
                  }
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-3 rounded-xl brand-cta-gradient text-xs font-black inline-flex items-center gap-2"
            >
              {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              حفظ جميع إعدادات المتجر ونشرها فوراً
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
