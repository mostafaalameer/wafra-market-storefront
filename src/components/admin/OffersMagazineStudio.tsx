'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  FLYER_SIZE_DIMENSIONS,
  FlyerBgPattern,
  FlyerGrid6Layout,
  FlyerHeaderStyle,
  FlyerProductItem,
  FlyerRenderConfig,
  FlyerSizePreset,
  FlyerTemplateId,
  FlyerThemeId,
  exportCanvasToPngBlob,
  formatEgp,
  generateFacebookCaption,
  invalidateCachedImage,
  renderFlyerToCanvas,
} from '@/lib/flyerRenderer';

export interface StudioProductInput {
  id: string;
  barcode: string;
  name: string;
  brand: string;
  category: string;
  weightUnit: string;
  isSoldByWeight?: boolean;
  retailPrice: number;
  isAvailableOnline: boolean;
  availableStock: number;
  imageUrl: string | null;
}

export interface StudioOfferInput {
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

export interface StudioSettingsInput {
  storeName: string;
  tagline: string;
  whatsappNumber: string;
  supportPhone: string;
  storePickupAddress: string;
  logoUrl: string;
}

interface OffersMagazineStudioProps {
  products: StudioProductInput[];
  offers: StudioOfferInput[];
  settings: StudioSettingsInput | null;
  onRefreshOffers?: () => Promise<void>;
  onProductImageUploaded?: (productId: string, imageUrl: string) => void;
  onNotice?: (type: 'ok' | 'err', text: string) => void;
}

type StudioControlTab = 'content' | 'design' | 'products';

const STUDIO_STORAGE_KEY = 'wafra_magazine_studio_v2';

interface PersistedStudioPrefs {
  template: FlyerTemplateId;
  size: FlyerSizePreset;
  theme: FlyerThemeId;
  itemsPerPage: 4 | 6 | 9;
  includeCoverPage: boolean;
  useQuarterKgForWeight: boolean;
  storeNameOverride: string;
  headline: string;
  subtitle: string;
  validityText: string;
  categoryBadge: string;
  websiteUrl: string;
  phoneText: string;
  addressText: string;

  showLogo: boolean;
  showStoreName: boolean;
  showSubtitle: boolean;
  showValidity: boolean;
  showCategoryBadge: boolean;
  showPageNumber: boolean;
  showDiscountBadges: boolean;
  showOldPrice: boolean;
  showFooter: boolean;

  accentColor: string;
  backgroundColor: string;
  cardBgColor: string;
  badgeColor: string;
  headerStyle: FlyerHeaderStyle;
  bgPattern: FlyerBgPattern;
  fontScale: number;
  cardRadius: number;
  logoScale: number;
  coverItemCount: 3 | 6;
  gridLayout6: FlyerGrid6Layout;
}

function defaultValidityRangeText(): string {
  const start = new Date();
  const end = new Date(start.getTime() + 6 * 86400000);
  const fmt = (d: Date) =>
    `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  return `العروض سارية من ${fmt(start)} حتى ${fmt(end)}`;
}

function computeOfferItemFromCatalog(
  product: StudioProductInput,
  offer: StudioOfferInput | undefined,
  useQuarterKg: boolean
): FlyerProductItem {
  const factor = useQuarterKg && product.isSoldByWeight ? 0.25 : 1;
  const regPrice = Number((Number(product.retailPrice || 0) * factor).toFixed(2));

  let offPrice = regPrice;
  let discPct: number | null = null;
  let badgeText: string | undefined;

  if (offer) {
    badgeText = offer.title || undefined;
    if (offer.discountType === 'PERCENT' && offer.discountPercent && offer.discountPercent > 0) {
      discPct = Number(offer.discountPercent);
      offPrice = Number((regPrice * (1 - discPct / 100)).toFixed(2));
    } else if (
      offer.discountType === 'FIXED_PRICE' &&
      offer.offerPrice !== null &&
      offer.offerPrice > 0
    ) {
      offPrice = Number((Number(offer.offerPrice) * factor).toFixed(2));
      if (regPrice > offPrice) {
        discPct = Math.round(((regPrice - offPrice) / regPrice) * 100);
      }
    }
  }

  return {
    id: product.id,
    name: product.name,
    category: product.category || 'عام',
    imageUrl: product.imageUrl,
    regularPrice: regPrice,
    offerPrice: offPrice,
    discountPercent: discPct,
    badgeText,
    unitLabel:
      useQuarterKg && product.isSoldByWeight
        ? 'سعر 250 جم'
        : product.isSoldByWeight
          ? `سعر ${product.weightUnit || 'كجم'}`
          : undefined,
    isSoldByWeight: Boolean(product.isSoldByWeight),
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function OffersMagazineStudio({
  products,
  offers,
  settings,
  onRefreshOffers,
  onProductImageUploaded,
  onNotice,
}: OffersMagazineStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const initializedRef = useRef(false);

  const [controlTab, setControlTab] = useState<StudioControlTab>('content');

  // Layout & content
  const [template, setTemplate] = useState<FlyerTemplateId>('MAGAZINE_GRID');
  const [size, setSize] = useState<FlyerSizePreset>('FACEBOOK_FEED');
  const [theme, setTheme] = useState<FlyerThemeId>('DARK_BLACK_ORANGE');
  const [itemsPerPage, setItemsPerPage] = useState<4 | 6 | 9>(6);
  const [includeCoverPage, setIncludeCoverPage] = useState<boolean>(true);
  const [useQuarterKgForWeight, setUseQuarterKgForWeight] = useState<boolean>(true);

  const defaultStoreTitle = (settings?.storeName || 'وفرة ماركت').split('-')[0].trim() || 'وفرة ماركت';
  const [storeNameOverride, setStoreNameOverride] = useState(defaultStoreTitle);
  const [headline, setHeadline] = useState('مجلة عروض الأسبوع');
  const [subtitle, setSubtitle] = useState('أقوى خصومات السوبرماركت بأسعار لا تُنافس');
  const [validityText, setValidityText] = useState(defaultValidityRangeText);
  const [categoryBadge, setCategoryBadge] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('www.waffra-market.com');
  const [phoneText, setPhoneText] = useState(
    settings?.whatsappNumber || settings?.supportPhone || ''
  );
  const [addressText, setAddressText] = useState(
    settings?.storePickupAddress || 'اطلب أونلاين الآن — توصيل سريع لباب البيت'
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('');

  // Visibility toggles
  const [showLogo, setShowLogo] = useState(true);
  const [showStoreName, setShowStoreName] = useState(true);
  const [showSubtitle, setShowSubtitle] = useState(true);
  const [showValidity, setShowValidity] = useState(true);
  const [showCategoryBadge, setShowCategoryBadge] = useState(false); // Optional & OFF by default
  const [showPageNumber, setShowPageNumber] = useState(true);
  const [showDiscountBadges, setShowDiscountBadges] = useState(true);
  const [showOldPrice, setShowOldPrice] = useState(true);
  const [showFooter, setShowFooter] = useState(true);

  // Design customization controls
  const [accentColor, setAccentColor] = useState('#FD5D01');
  const [backgroundColor, setBackgroundColor] = useState('#0D0D10');
  const [cardBgColor, setCardBgColor] = useState('#FFFFFF');
  const [badgeColor, setBadgeColor] = useState('#DC2626');
  const [headerStyle, setHeaderStyle] = useState<FlyerHeaderStyle>('DIAGONAL_BEAM');
  const [bgPattern, setBgPattern] = useState<FlyerBgPattern>('DOTS');
  const [fontScale, setFontScale] = useState(1.0);
  const [cardRadius, setCardRadius] = useState(24);
  const [logoScale, setLogoScale] = useState(1.0);
  const [coverItemCount, setCoverItemCount] = useState<3 | 6>(6);
  const [gridLayout6, setGridLayout6] = useState<FlyerGrid6Layout>('AUTO');

  const [selectedItems, setSelectedItems] = useState<FlyerProductItem[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const [copiedCaption, setCopiedCaption] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [onlyWithImage, setOnlyWithImage] = useState(false);
  const [syncingOffers, setSyncingOffers] = useState(false);
  const [uploadingProductId, setUploadingProductId] = useState<string | null>(null);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const missingImageCount = useMemo(
    () => selectedItems.filter((it) => !it.imageUrl).length,
    [selectedItems]
  );

  const activeOfferByProductId = useMemo(() => {
    const now = Date.now();
    const map = new Map<string, StudioOfferInput>();
    for (const o of offers) {
      if (!o.isActive) continue;
      if (new Date(o.endsAt).getTime() <= now) continue;
      if (!map.has(o.productId)) {
        map.set(o.productId, o);
      }
    }
    return map;
  }, [offers]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [products]);

  // Load saved studio preferences once
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STUDIO_STORAGE_KEY);
      if (!raw) return;
      const p = JSON.parse(raw) as Partial<PersistedStudioPrefs>;
      if (p.template) setTemplate(p.template);
      if (p.size) setSize(p.size);
      if (p.theme) setTheme(p.theme);
      if (p.itemsPerPage === 4 || p.itemsPerPage === 6 || p.itemsPerPage === 9) {
        setItemsPerPage(p.itemsPerPage);
      }
      if (typeof p.includeCoverPage === 'boolean') setIncludeCoverPage(p.includeCoverPage);
      if (typeof p.useQuarterKgForWeight === 'boolean') {
        setUseQuarterKgForWeight(p.useQuarterKgForWeight);
      }
      if (p.storeNameOverride !== undefined) setStoreNameOverride(p.storeNameOverride);
      if (p.headline !== undefined) setHeadline(p.headline);
      if (p.subtitle !== undefined) setSubtitle(p.subtitle);
      if (p.validityText !== undefined) setValidityText(p.validityText);
      if (p.categoryBadge !== undefined) setCategoryBadge(p.categoryBadge);
      if (p.websiteUrl !== undefined) setWebsiteUrl(p.websiteUrl);
      if (p.phoneText !== undefined) setPhoneText(p.phoneText);
      if (p.addressText !== undefined) setAddressText(p.addressText);

      if (typeof p.showLogo === 'boolean') setShowLogo(p.showLogo);
      if (typeof p.showStoreName === 'boolean') setShowStoreName(p.showStoreName);
      if (typeof p.showSubtitle === 'boolean') setShowSubtitle(p.showSubtitle);
      if (typeof p.showValidity === 'boolean') setShowValidity(p.showValidity);
      if (typeof p.showCategoryBadge === 'boolean') setShowCategoryBadge(p.showCategoryBadge);
      if (typeof p.showPageNumber === 'boolean') setShowPageNumber(p.showPageNumber);
      if (typeof p.showDiscountBadges === 'boolean') setShowDiscountBadges(p.showDiscountBadges);
      if (typeof p.showOldPrice === 'boolean') setShowOldPrice(p.showOldPrice);
      if (typeof p.showFooter === 'boolean') setShowFooter(p.showFooter);

      if (p.accentColor) setAccentColor(p.accentColor);
      if (p.backgroundColor) setBackgroundColor(p.backgroundColor);
      if (p.cardBgColor) setCardBgColor(p.cardBgColor);
      if (p.badgeColor) setBadgeColor(p.badgeColor);
      if (p.headerStyle) setHeaderStyle(p.headerStyle);
      if (p.bgPattern) setBgPattern(p.bgPattern);
      if (typeof p.fontScale === 'number') setFontScale(p.fontScale);
      if (typeof p.cardRadius === 'number') setCardRadius(p.cardRadius);
      if (typeof p.logoScale === 'number') setLogoScale(p.logoScale);
      if (p.coverItemCount === 3 || p.coverItemCount === 6) setCoverItemCount(p.coverItemCount);
      if (p.gridLayout6 === 'AUTO' || p.gridLayout6 === '2x3' || p.gridLayout6 === '3x2') {
        setGridLayout6(p.gridLayout6);
      }
    } catch {
      // Ignore malformed storage
    }
  }, []);

  // Persist studio preferences
  useEffect(() => {
    try {
      const prefs: PersistedStudioPrefs = {
        template,
        size,
        theme,
        itemsPerPage,
        includeCoverPage,
        useQuarterKgForWeight,
        storeNameOverride,
        headline,
        subtitle,
        validityText,
        categoryBadge,
        websiteUrl,
        phoneText,
        addressText,
        showLogo,
        showStoreName,
        showSubtitle,
        showValidity,
        showCategoryBadge,
        showPageNumber,
        showDiscountBadges,
        showOldPrice,
        showFooter,
        accentColor,
        backgroundColor,
        cardBgColor,
        badgeColor,
        headerStyle,
        bgPattern,
        fontScale,
        cardRadius,
        logoScale,
        coverItemCount,
        gridLayout6,
      };
      localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    template,
    size,
    theme,
    itemsPerPage,
    includeCoverPage,
    useQuarterKgForWeight,
    storeNameOverride,
    headline,
    subtitle,
    validityText,
    categoryBadge,
    websiteUrl,
    phoneText,
    addressText,
    showLogo,
    showStoreName,
    showSubtitle,
    showValidity,
    showCategoryBadge,
    showPageNumber,
    showDiscountBadges,
    showOldPrice,
    showFooter,
    accentColor,
    backgroundColor,
    cardBgColor,
    badgeColor,
    headerStyle,
    bgPattern,
    fontScale,
    cardRadius,
    logoScale,
    coverItemCount,
    gridLayout6,
  ]);

  useEffect(() => {
    if (!settings) return;
    setPhoneText((prev) => prev || settings.whatsappNumber || settings.supportPhone || '');
    setAddressText(
      (prev) => prev || settings.storePickupAddress || 'اطلب أونلاين الآن — توصيل سريع لباب البيت'
    );
  }, [settings]);

  const loadActiveOffersAutomatically = useCallback(
    (quarterKgOverride?: boolean, offersListOverride?: StudioOfferInput[]) => {
      const qKg = quarterKgOverride ?? useQuarterKgForWeight;
      const productMap = new Map(products.map((p) => [p.id, p]));
      const now = Date.now();
      const sourceOffers = offersListOverride ?? offers;
      const activeMap = new Map<string, StudioOfferInput>();
      for (const o of sourceOffers) {
        if (!o.isActive) continue;
        if (new Date(o.endsAt).getTime() <= now) continue;
        if (!activeMap.has(o.productId)) {
          activeMap.set(o.productId, o);
        }
      }

      const next: FlyerProductItem[] = [];
      const seen = new Set<string>();

      for (const offer of Array.from(activeMap.values())) {
        const prod = productMap.get(offer.productId);
        if (!prod) continue;
        seen.add(prod.id);
        next.push(computeOfferItemFromCatalog(prod, offer, qKg));
      }

      if (next.length < 6) {
        const withImg = products.filter((p) => !seen.has(p.id) && Boolean(p.imageUrl));
        for (const prod of withImg.slice(0, 6 - next.length)) {
          next.push(computeOfferItemFromCatalog(prod, undefined, qKg));
        }
      }

      setSelectedItems(next);
      setActivePageIndex(0);
      return activeMap.size;
    },
    [products, offers, useQuarterKgForWeight]
  );

  const handleSyncAndLoadActiveOffers = async () => {
    setSyncingOffers(true);
    try {
      let freshOffers: StudioOfferInput[] | undefined;
      try {
        const res = await fetch('/api/admin/offers', { cache: 'no-store' });
        if (res.ok) {
          const j = await res.json();
          if (Array.isArray(j.data)) {
            freshOffers = j.data as StudioOfferInput[];
          }
        }
      } catch {
        // Fallback to existing offers prop
      }
      if (onRefreshOffers) {
        await onRefreshOffers().catch(() => undefined);
      }
      const activeCount = loadActiveOffersAutomatically(useQuarterKgForWeight, freshOffers);
      onNotice?.(
        'ok',
        activeCount > 0
          ? `تم جلب ومزامنة ${activeCount} عرض نشط من الـ POS والمتجر داخل المجلة`
          : 'لا توجد عروض نشطة حالياً — تم عرض مقترحات من المنتجات المتوفرة'
      );
    } finally {
      setSyncingOffers(false);
    }
  };

  const handleUploadProductImage = async (
    productId: string,
    barcode: string,
    productName: string,
    file: File
  ) => {
    setUploadingProductId(productId);
    try {
      const fd = new FormData();
      fd.append('image', file);
      fd.append('folder', 'products');
      fd.append('slug', barcode || productId);
      fd.append('productId', productId);
      fd.append('productName', productName);

      const res = await fetch('/api/admin/media', {
        method: 'POST',
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.data?.url) {
        onNotice?.('err', json?.message || 'فشل رفع صورة المنتج إلى Cloudflare R2');
        return;
      }

      const rawUrl = String(json.data.url);
      invalidateCachedImage(rawUrl);
      const previewUrl = `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}v=${Date.now()}`;

      setSelectedItems((prev) =>
        prev.map((it) => (it.id === productId ? { ...it, imageUrl: previewUrl } : it))
      );
      onProductImageUploaded?.(productId, previewUrl);
      onNotice?.('ok', `تم رفع صورة "${productName}" إلى R2 وتحديث التصميم فوراً`);
    } catch {
      onNotice?.('err', 'حدث خطأ أثناء رفع صورة المنتج');
    } finally {
      setUploadingProductId(null);
    }
  };

  useEffect(() => {
    if (initializedRef.current || products.length === 0) return;
    initializedRef.current = true;
    loadActiveOffersAutomatically();
  }, [products, loadActiveOffersAutomatically]);

  const loadCategoryProducts = (cat: string) => {
    const targetCat = cat || categories[0] || '';
    if (!targetCat) return;
    setSelectedCategory(targetCat);
    setCategoryBadge(targetCat);

    const matched = products
      .filter((p) => (p.category || 'عام') === targetCat)
      .sort((a, b) => Number(Boolean(b.imageUrl)) - Number(Boolean(a.imageUrl)))
      .slice(0, 12);

    const next = matched.map((prod) =>
      computeOfferItemFromCatalog(
        prod,
        activeOfferByProductId.get(prod.id),
        useQuarterKgForWeight
      )
    );
    setSelectedItems(next);
    setActivePageIndex(0);
  };

  const applyThemePreset = (nextTheme: FlyerThemeId) => {
    setTheme(nextTheme);
    if (nextTheme === 'DARK_BLACK_ORANGE') {
      setBackgroundColor('#0D0D10');
      setAccentColor('#FD5D01');
      setCardBgColor('#FFFFFF');
      setBadgeColor('#DC2626');
    } else {
      setBackgroundColor('#FFF8F2');
      setAccentColor('#FD5D01');
      setCardBgColor('#FFFFFF');
      setBadgeColor('#EA580C');
    }
  };

  const resetDesignDefaults = () => {
    setTheme('DARK_BLACK_ORANGE');
    setBackgroundColor('#0D0D10');
    setAccentColor('#FD5D01');
    setCardBgColor('#FFFFFF');
    setBadgeColor('#DC2626');
    setHeaderStyle('DIAGONAL_BEAM');
    setBgPattern('DOTS');
    setFontScale(1.0);
    setCardRadius(24);
    setLogoScale(1.0);
    setShowLogo(true);
    setShowStoreName(true);
    setShowSubtitle(true);
    setShowValidity(true);
    setShowCategoryBadge(false);
    setShowPageNumber(true);
    setShowDiscountBadges(true);
    setShowOldPrice(true);
    setShowFooter(true);
  };

  // Virtual pages computed cleanly based on selected template
  const pagesPlan = useMemo(() => {
    const storeName = storeNameOverride.trim() || defaultStoreTitle;
    const logoUrl = settings?.logoUrl || '/icon.svg';

    const buildBase = (
      tpl: FlyerTemplateId,
      pageItems: FlyerProductItem[],
      pageNumber: number,
      totalPages: number
    ): FlyerRenderConfig => ({
      template: tpl,
      size,
      theme,
      storeName,
      subtitle,
      headline,
      validityText,
      categoryBadge,
      websiteUrl,
      phoneText,
      addressText,
      logoUrl,
      pageNumber,
      totalPages,
      itemsPerPage,
      items: pageItems,
      showLogo,
      showStoreName,
      showSubtitle,
      showValidity,
      showCategoryBadge,
      showPageNumber,
      showDiscountBadges,
      showOldPrice,
      showFooter,
      accentColor,
      backgroundColor,
      cardBgColor,
      badgeColor,
      headerStyle,
      bgPattern,
      fontScale,
      cardRadius,
      logoScale,
      coverItemCount,
      gridLayout6,
    });

    if (template === 'COVER_HERO') {
      return [
        {
          label: 'غلاف المجلة',
          filename: 'wafra-magazine-cover.png',
          config: buildBase('COVER_HERO', selectedItems.slice(0, coverItemCount), 1, 1),
        },
      ];
    }

    if (template === 'SINGLE_SPOTLIGHT') {
      if (selectedItems.length === 0) {
        return [
          {
            label: 'بوست مميز',
            filename: 'wafra-offer-spotlight.png',
            config: buildBase('SINGLE_SPOTLIGHT', [], 1, 1),
          },
        ];
      }
      return selectedItems.map((item, idx) => ({
        label: `منتج ${idx + 1}`,
        filename: `wafra-offer-${idx + 1}-${item.id.slice(0, 6)}.png`,
        config: buildBase('SINGLE_SPOTLIGHT', [item], idx + 1, selectedItems.length),
      }));
    }

    if (template === 'CATEGORY_STRIP') {
      const sliceSize = 4;
      const pageCount = Math.max(1, Math.ceil(selectedItems.length / sliceSize));
      return Array.from({ length: pageCount }, (_, i) => {
        const chunk = selectedItems.slice(i * sliceSize, (i + 1) * sliceSize);
        return {
          label: `صفحة ${i + 1}`,
          filename: `wafra-promo-page-${i + 1}.png`,
          config: buildBase('CATEGORY_STRIP', chunk, i + 1, pageCount),
        };
      });
    }

    if (template === 'SIX_POST') {
      const sliceSize = 6;
      const pageCount = Math.max(1, Math.ceil(selectedItems.length / sliceSize));
      return Array.from({ length: pageCount }, (_, i) => {
        const chunk = selectedItems.slice(i * sliceSize, (i + 1) * sliceSize);
        return {
          label: `صفحة ${i + 1}`,
          filename: `wafra-6-products-page-${i + 1}.png`,
          config: buildBase('SIX_POST', chunk, i + 1, pageCount),
        };
      });
    }

    // MAGAZINE_GRID
    const gridCount = Math.max(1, Math.ceil(selectedItems.length / itemsPerPage));
    const totalPages = (includeCoverPage ? 1 : 0) + gridCount;
    const pages: Array<{ label: string; filename: string; config: FlyerRenderConfig }> = [];

    if (includeCoverPage) {
      pages.push({
        label: 'الغلاف',
        filename: 'wafra-magazine-00-cover.png',
        config: buildBase('COVER_HERO', selectedItems.slice(0, coverItemCount), 1, totalPages),
      });
    }

    for (let i = 0; i < gridCount; i++) {
      const chunk = selectedItems.slice(i * itemsPerPage, (i + 1) * itemsPerPage);
      const pageNo = (includeCoverPage ? 1 : 0) + i + 1;
      pages.push({
        label: `صفحة ${i + 1}`,
        filename: `wafra-magazine-${String(pageNo).padStart(2, '0')}.png`,
        config: buildBase('MAGAZINE_GRID', chunk, pageNo, totalPages),
      });
    }

    return pages;
  }, [
    storeNameOverride,
    defaultStoreTitle,
    settings?.logoUrl,
    template,
    size,
    theme,
    itemsPerPage,
    includeCoverPage,
    selectedItems,
    headline,
    subtitle,
    validityText,
    categoryBadge,
    websiteUrl,
    phoneText,
    addressText,
    showLogo,
    showStoreName,
    showSubtitle,
    showValidity,
    showCategoryBadge,
    showPageNumber,
    showDiscountBadges,
    showOldPrice,
    showFooter,
    accentColor,
    backgroundColor,
    cardBgColor,
    badgeColor,
    headerStyle,
    bgPattern,
    fontScale,
    cardRadius,
    logoScale,
    coverItemCount,
    gridLayout6,
  ]);

  const safePageIdx = Math.min(activePageIndex, Math.max(0, pagesPlan.length - 1));
  const currentPage = pagesPlan[safePageIdx];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !currentPage) return;

    let cancelled = false;
    setRendering(true);

    const timer = setTimeout(() => {
      void renderFlyerToCanvas(canvas, currentPage.config)
        .catch(() => undefined)
        .finally(() => {
          if (!cancelled) setRendering(false);
        });
    }, 80);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [currentPage]);

  const handleDownloadCurrentPage = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !currentPage) return;
    setExportProgress('جاري تجهيز الصورة...');
    try {
      await renderFlyerToCanvas(canvas, currentPage.config);
      const blob = await exportCanvasToPngBlob(canvas);
      triggerBlobDownload(blob, currentPage.filename);
    } finally {
      setExportProgress(null);
    }
  };

  const handleDownloadAllPages = async () => {
    if (pagesPlan.length === 0) return;
    const offscreen = document.createElement('canvas');
    try {
      for (let i = 0; i < pagesPlan.length; i++) {
        setExportProgress(`جاري تصدير ${i + 1} من ${pagesPlan.length}...`);
        await renderFlyerToCanvas(offscreen, pagesPlan[i].config);
        const blob = await exportCanvasToPngBlob(offscreen);
        triggerBlobDownload(blob, pagesPlan[i].filename);
        await new Promise((r) => setTimeout(r, 240));
      }
    } finally {
      setExportProgress(null);
    }
  };

  const captionText = useMemo(
    () =>
      generateFacebookCaption(
        {
          storeName: storeNameOverride.trim() || defaultStoreTitle,
          headline,
          validityText,
          websiteUrl,
          phoneText,
          addressText,
        },
        selectedItems
      ),
    [
      storeNameOverride,
      defaultStoreTitle,
      headline,
      validityText,
      websiteUrl,
      phoneText,
      addressText,
      selectedItems,
    ]
  );

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(captionText);
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => {
        if (onlyWithImage && !p.imageUrl) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [products, searchQuery, onlyWithImage]);

  const selectedIdsSet = useMemo(() => new Set(selectedItems.map((i) => i.id)), [selectedItems]);

  const addProductToMagazine = (prod: StudioProductInput) => {
    if (selectedIdsSet.has(prod.id)) return;
    const item = computeOfferItemFromCatalog(
      prod,
      activeOfferByProductId.get(prod.id),
      useQuarterKgForWeight
    );
    setSelectedItems((prev) => [...prev, item]);
  };

  const moveSelectedItem = (idx: number, dir: -1 | 1) => {
    setSelectedItems((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const updateSelectedItemField = (
    idx: number,
    patch: Partial<Pick<FlyerProductItem, 'name' | 'badgeText' | 'unitLabel' | 'regularPrice' | 'offerPrice'>>
  ) => {
    setSelectedItems((prev) =>
      prev.map((item, k) => {
        if (k !== idx) return item;
        const updated = { ...item, ...patch };
        if (updated.regularPrice > updated.offerPrice && updated.offerPrice > 0) {
          updated.discountPercent = Math.round(
            ((updated.regularPrice - updated.offerPrice) / updated.regularPrice) * 100
          );
        } else {
          updated.discountPercent = null;
        }
        return updated;
      })
    );
  };

  const inputCls =
    'w-full px-3 py-2 rounded-xl bg-brand-black border border-brand-border text-brand-white text-xs outline-none focus:border-brand-primary';

  return (
    <div className="space-y-4">
      {/* Top Automation Bar */}
      <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black flex items-center gap-2 text-brand-white">
              <BookOpen className="w-4 h-4 text-brand-primary" />
              استوديو مجلة العروض لفيسبوك (تخطيط ديناميكي وتخصيص حر كامل)
            </h2>
            <p className="text-[11px] text-brand-muted mt-0.5">
              يتكيف الخط وتنسيق البطاقات تلقائياً مع طول كل نص، مع حرية كاملة لإظهار/إخفاء أي عنصر وتعديل الألوان والأحجام ونصوص العروض.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {missingImageCount > 0 && (
              <button
                type="button"
                onClick={() => setControlTab('products')}
                className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-amber-100 transition"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {missingImageCount} منتج بدون صورة — اضغط لرفع الصور
              </button>
            )}

            <button
              type="button"
              disabled={syncingOffers}
              onClick={() => void handleSyncAndLoadActiveOffers()}
              className="px-3.5 py-2 rounded-xl brand-cta-gradient text-xs font-black inline-flex items-center gap-1.5 shadow-sm disabled:opacity-60"
            >
              {syncingOffers ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Wand2 className="w-4 h-4" />
              )}
              جلب العروض النشطة تلقائياً ({activeOfferByProductId.size})
            </button>

            <div className="flex items-center gap-1 bg-brand-black border border-brand-border rounded-xl p-1">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-transparent text-xs font-bold text-brand-white px-2 py-1 outline-none"
              >
                <option value="">-- اختر قسماً --</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => loadCategoryProducts(selectedCategory)}
                className="px-2.5 py-1 rounded-lg bg-brand-surface border border-brand-border text-[11px] font-extrabold text-brand-highlight hover:border-brand-primary"
              >
                جلب منتجات القسم
              </button>
            </div>

            {selectedItems.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedItems([]);
                  setActivePageIndex(0);
                }}
                className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100"
              >
                تفريغ ({selectedItems.length})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main 2-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Controls Column with 3 Organized Sub-Tabs */}
        <div className="lg:col-span-5 space-y-3">
          {/* Sub-tab Switcher */}
          <div className="bg-brand-surface border border-brand-border rounded-2xl p-1.5 grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'content', label: 'المحتوى والنصوص', icon: FileText },
                { id: 'design', label: 'تخصيص التصميم', icon: Sliders },
                {
                  id: 'products',
                  label: `المنتجات (${selectedItems.length})`,
                  icon: Layers,
                },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = controlTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setControlTab(t.id)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition ${
                    active
                      ? 'brand-cta-gradient shadow-sm'
                      : 'text-brand-muted hover:text-brand-white hover:bg-brand-black'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* SUB-TAB 1: CONTENT & LAYOUT */}
          {controlTab === 'content' && (
            <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-3.5">
              <h3 className="text-xs font-black flex items-center gap-1.5 text-brand-white">
                <Palette className="w-4 h-4 text-brand-primary" />
                القالب والمقاس والنصوص الديناميكية
              </h3>

              {/* Template Switcher */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    { id: 'MAGAZINE_GRID', label: 'مجلة صفحات (شبكة)', icon: Layers },
                    { id: 'SIX_POST', label: 'بوست 6 منتجات', icon: Layers },
                    { id: 'CATEGORY_STRIP', label: 'بوست 4 منتجات', icon: BookOpen },
                    { id: 'COVER_HERO', label: 'غلاف مجلة العروض', icon: Sparkles },
                    { id: 'SINGLE_SPOTLIGHT', label: 'بوست منتج مميز', icon: ImageIcon },
                  ] as const
                ).map((tpl) => {
                  const Icon = tpl.icon;
                  const active = template === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setTemplate(tpl.id);
                        setActivePageIndex(0);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 transition ${
                        active
                          ? 'brand-cta-gradient border-brand-highlight'
                          : 'bg-brand-black border-brand-border text-brand-muted hover:text-brand-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{tpl.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Dimensions */}
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(FLYER_SIZE_DIMENSIONS) as FlyerSizePreset[]).map((sz) => {
                  const info = FLYER_SIZE_DIMENSIONS[sz];
                  const active = size === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSize(sz)}
                      className={`px-2 py-2 rounded-xl text-center border transition ${
                        active
                          ? 'bg-orange-50 border-brand-primary text-brand-highlight'
                          : 'bg-brand-black border-brand-border text-brand-muted hover:text-brand-white'
                      }`}
                    >
                      <div className="text-[11px] font-black leading-tight">{info.label}</div>
                      <div className="text-[10px] font-mono opacity-80 mt-0.5">{info.ratioLabel}</div>
                    </button>
                  );
                })}
              </div>

              {/* Grid & Weight Options */}
              <div className="rounded-xl bg-brand-black border border-brand-border p-3 space-y-2">
                {template === 'MAGAZINE_GRID' && (
                  <>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-brand-muted">عدد المنتجات بكل صفحة:</span>
                      <div className="flex gap-1">
                        {([4, 6, 9] as const).map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => {
                              setItemsPerPage(cnt);
                              setActivePageIndex(0);
                            }}
                            className={`px-3 py-1 rounded-lg text-xs font-black border ${
                              itemsPerPage === cnt
                                ? 'brand-cta-gradient border-brand-highlight'
                                : 'bg-brand-surface border-brand-border text-brand-muted'
                            }`}
                          >
                            {cnt}
                          </button>
                        ))}
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-bold text-brand-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeCoverPage}
                        onChange={(e) => {
                          setIncludeCoverPage(e.target.checked);
                          setActivePageIndex(0);
                        }}
                        className="accent-brand-primary w-4 h-4"
                      />
                      تضمين صفحة غلاف تلقائياً كصفحة أولى في المجلة
                    </label>
                  </>
                )}

                {(template === 'COVER_HERO' ||
                  (template === 'MAGAZINE_GRID' && includeCoverPage)) && (
                  <div className="flex items-center justify-between gap-2 text-xs pt-1">
                    <span className="font-bold text-brand-muted">عدد المنتجات على الغلاف:</span>
                    <div className="flex gap-1">
                      {([3, 6] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setCoverItemCount(cnt)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black border ${
                            coverItemCount === cnt
                              ? 'brand-cta-gradient border-brand-highlight'
                              : 'bg-brand-surface border-brand-border text-brand-muted'
                          }`}
                        >
                          {cnt} منتجات
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(template === 'SIX_POST' ||
                  (template === 'MAGAZINE_GRID' && itemsPerPage === 6)) && (
                  <div className="flex items-center justify-between gap-2 text-xs pt-1">
                    <span className="font-bold text-brand-muted">ترتيب شبكة الـ 6 منتجات:</span>
                    <div className="flex gap-1">
                      {(
                        [
                          { id: 'AUTO', label: 'تلقائي' },
                          { id: '2x3', label: '2×3' },
                          { id: '3x2', label: '3×2' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setGridLayout6(opt.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black border ${
                            gridLayout6 === opt.id
                              ? 'brand-cta-gradient border-brand-highlight'
                              : 'bg-brand-surface border-brand-border text-brand-muted'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs font-bold text-brand-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useQuarterKgForWeight}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setUseQuarterKgForWeight(checked);
                      loadActiveOffersAutomatically(checked);
                    }}
                    className="accent-brand-primary w-4 h-4"
                  />
                  عرض سعر الربع كيلو (250 جم) للمنتجات المباعة بالوزن
                </label>
              </div>

              {/* Editable Texts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="space-y-1 text-[11px]">
                  <span className="font-bold text-brand-muted">اسم الماركت في التصميم</span>
                  <input
                    className={inputCls}
                    value={storeNameOverride}
                    onChange={(e) => setStoreNameOverride(e.target.value)}
                  />
                </label>

                <label className="space-y-1 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-brand-muted">اسم القسم / شارة اختيارية</span>
                    <label className="inline-flex items-center gap-1 cursor-pointer text-[10px] font-bold text-brand-highlight">
                      <input
                        type="checkbox"
                        checked={showCategoryBadge}
                        onChange={(e) => setShowCategoryBadge(e.target.checked)}
                        className="accent-brand-primary w-3.5 h-3.5"
                      />
                      إظهار
                    </label>
                  </div>
                  <input
                    className={inputCls}
                    value={categoryBadge}
                    onChange={(e) => setCategoryBadge(e.target.value)}
                    placeholder="اختياري (اتركه فارغاً أو عدّله)"
                  />
                </label>

                <label className="space-y-1 text-[11px] sm:col-span-2">
                  <span className="font-bold text-brand-muted">
                    العنوان الرئيسي (يتحجّم تلقائياً حسب طول النص)
                  </span>
                  <input
                    className={inputCls}
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                  />
                </label>

                <label className="space-y-1 text-[11px] sm:col-span-2">
                  <span className="font-bold text-brand-muted">العنوان الفرعي</span>
                  <input
                    className={inputCls}
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="اتركه فارغاً لإخفائه"
                  />
                </label>

                <label className="space-y-1 text-[11px] sm:col-span-2">
                  <span className="font-bold text-brand-muted">تاريخ سريان العروض</span>
                  <input
                    className={inputCls}
                    value={validityText}
                    onChange={(e) => setValidityText(e.target.value)}
                    placeholder="اتركه فارغاً لإخفائه"
                  />
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="font-bold text-brand-muted">الموقع الإلكتروني</span>
                  <input
                    dir="ltr"
                    className={inputCls}
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                  />
                </label>

                <label className="space-y-1 text-[11px]">
                  <span className="font-bold text-brand-muted">رقم الواتساب / الطلبات</span>
                  <input
                    dir="ltr"
                    className={inputCls}
                    value={phoneText}
                    onChange={(e) => setPhoneText(e.target.value)}
                    placeholder="01xxxxxxxxx"
                  />
                </label>

                <label className="space-y-1 text-[11px] sm:col-span-2">
                  <span className="font-bold text-brand-muted">عبارة التذييل / العنوان</span>
                  <input
                    className={inputCls}
                    value={addressText}
                    onChange={(e) => setAddressText(e.target.value)}
                  />
                </label>
              </div>
            </div>
          )}

          {/* SUB-TAB 2: FULL DESIGN FREEDOM */}
          {controlTab === 'design' && (
            <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-black flex items-center gap-1.5 text-brand-white">
                  <Sliders className="w-4 h-4 text-brand-primary" />
                  تخصيص التصميم والألوان والخطوط بحرية كاملة
                </h3>
                <button
                  type="button"
                  onClick={resetDesignDefaults}
                  className="px-2.5 py-1 rounded-lg bg-brand-black border border-brand-border text-[10px] font-bold text-brand-muted hover:text-brand-white inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  استعادة الافتراضي
                </button>
              </div>

              {/* Quick Brand Presets */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => applyThemePreset('DARK_BLACK_ORANGE')}
                  className={`px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-2 transition ${
                    theme === 'DARK_BLACK_ORANGE'
                      ? 'bg-[#111115] text-white border-[#FD5D01] ring-2 ring-[#FD5D01]/30'
                      : 'bg-brand-black border-brand-border text-brand-muted'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full bg-[#FD5D01] border border-white/40" />
                  أسود × برتقالي (الرسمي)
                </button>
                <button
                  type="button"
                  onClick={() => applyThemePreset('LIGHT_ORANGE_BLACK')}
                  className={`px-3 py-2 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-2 transition ${
                    theme === 'LIGHT_ORANGE_BLACK'
                      ? 'bg-[#FFF7ED] text-[#111827] border-[#FD5D01] ring-2 ring-[#FD5D01]/30'
                      : 'bg-brand-black border-brand-border text-brand-muted'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full bg-[#111115] border border-[#FD5D01]" />
                  أبيض × برتقالي وأسود
                </button>
              </div>

              {/* Free Custom Color Pickers */}
              <div className="grid grid-cols-2 gap-2.5">
                <label className="rounded-xl bg-brand-black border border-brand-border p-2.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-brand-white">اللون الرئيسي (البرتقالي)</span>
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                </label>

                <label className="rounded-xl bg-brand-black border border-brand-border p-2.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-brand-white">لون الخلفية</span>
                  <input
                    type="color"
                    value={backgroundColor}
                    onChange={(e) => setBackgroundColor(e.target.value)}
                    className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                </label>

                <label className="rounded-xl bg-brand-black border border-brand-border p-2.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-brand-white">لون بطاقة المنتج</span>
                  <input
                    type="color"
                    value={cardBgColor}
                    onChange={(e) => setCardBgColor(e.target.value)}
                    className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                </label>

                <label className="rounded-xl bg-brand-black border border-brand-border p-2.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-brand-white">لون شارة الخصم</span>
                  <input
                    type="color"
                    value={badgeColor}
                    onChange={(e) => setBadgeColor(e.target.value)}
                    className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
                  />
                </label>
              </div>

              {/* Header Style & Background Pattern */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-brand-muted block">شكل الهيدر العلوي:</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'DIAGONAL_BEAM', label: 'شريط مائل' },
                      { id: 'SOLID_BANNER', label: 'بانر ممتد' },
                      { id: 'CENTERED_CLEAN', label: 'متمركز نظيف' },
                    ] as const
                  ).map((hs) => (
                    <button
                      key={hs.id}
                      type="button"
                      onClick={() => setHeaderStyle(hs.id)}
                      className={`py-2 px-2 rounded-xl text-[11px] font-extrabold border transition ${
                        headerStyle === hs.id
                          ? 'brand-cta-gradient border-brand-highlight'
                          : 'bg-brand-black border-brand-border text-brand-muted hover:text-brand-white'
                      }`}
                    >
                      {hs.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-bold text-brand-muted block">نقش الخلفية:</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'DOTS', label: 'نقطي' },
                      { id: 'DIAGONAL', label: 'خطوط مائلة' },
                      { id: 'GLOW_ONLY', label: 'توهج ناعم' },
                      { id: 'CLEAN', label: 'سادة تماماً' },
                    ] as const
                  ).map((pat) => (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() => setBgPattern(pat.id)}
                      className={`py-1.5 px-2 rounded-xl text-[10px] font-extrabold border transition ${
                        bgPattern === pat.id
                          ? 'brand-cta-gradient border-brand-highlight'
                          : 'bg-brand-black border-brand-border text-brand-muted hover:text-brand-white'
                      }`}
                    >
                      {pat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Typography, Corner Radius & Logo Size Sliders */}
              <div className="rounded-xl bg-brand-black border border-brand-border p-3 space-y-2.5 text-[11px]">
                <label className="block space-y-1">
                  <div className="flex justify-between font-bold">
                    <span className="text-brand-muted">مقياس حجم الخطوط العام</span>
                    <span className="text-brand-highlight font-mono">{Math.round(fontScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={1.25}
                    step={0.05}
                    value={fontScale}
                    onChange={(e) => setFontScale(Number(e.target.value))}
                    className="w-full accent-brand-primary"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between font-bold">
                    <span className="text-brand-muted">استدارة حواف البطاقات</span>
                    <span className="text-brand-highlight font-mono">{cardRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    step={2}
                    value={cardRadius}
                    onChange={(e) => setCardRadius(Number(e.target.value))}
                    className="w-full accent-brand-primary"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between font-bold">
                    <span className="text-brand-muted">حجم اللوجو</span>
                    <span className="text-brand-highlight font-mono">{Math.round(logoScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.75}
                    max={1.3}
                    step={0.05}
                    value={logoScale}
                    onChange={(e) => setLogoScale(Number(e.target.value))}
                    className="w-full accent-brand-primary"
                  />
                </label>
              </div>

              {/* Show / Hide Every Visual Element */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-brand-muted flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5 text-brand-primary" />
                  إظهار / إخفاء عناصر التصميم:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                  {(
                    [
                      ['اللوجو', showLogo, setShowLogo],
                      ['اسم الماركت', showStoreName, setShowStoreName],
                      ['العنوان الفرعي', showSubtitle, setShowSubtitle],
                      ['تاريخ السريان', showValidity, setShowValidity],
                      ['شارة القسم', showCategoryBadge, setShowCategoryBadge],
                      ['رقم الصفحة', showPageNumber, setShowPageNumber],
                      ['شارات الخصم', showDiscountBadges, setShowDiscountBadges],
                      ['السعر القديم', showOldPrice, setShowOldPrice],
                      ['الشريط السفلي', showFooter, setShowFooter],
                    ] as Array<[string, boolean, React.Dispatch<React.SetStateAction<boolean>>]>
                  ).map(([label, checked, setter]) => (
                    <label
                      key={label}
                      className="rounded-xl bg-brand-black border border-brand-border px-2.5 py-2 flex items-center gap-2 cursor-pointer font-bold text-brand-white"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => setter(e.target.checked)}
                        className="accent-brand-primary w-3.5 h-3.5"
                      />
                      <span className="truncate">{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 3: PRODUCTS & PER-ITEM INLINE EDITING */}
          {controlTab === 'products' && (
            <div className="space-y-3">
              {/* Selected Products Queue */}
              <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-black text-brand-white">
                    منتجات المجلة المختارة ({selectedItems.length})
                  </h3>
                  <span className="text-[10px] text-brand-muted">
                    عدّل الاسم والشارة والأسعار أو ارفع صورة مباشرةً
                  </span>
                </div>

                {missingImageCount > 0 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-800 font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    يوجد {missingImageCount} منتج بدون صورة — اضغط زر «رفع صورة» بجانب كل منتج لرفعها مباشرة إلى R2 وتظهر فوراً على التصميم.
                  </div>
                )}

                {selectedItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-brand-border p-4 text-center text-xs text-brand-muted">
                    القائمة فارغة — اضغط «جلب العروض النشطة» بالأعلى أو أضف منتجات من البحث بالأسفل.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {selectedItems.map((item, idx) => {
                      const prodMeta = productById.get(item.id);
                      const isUploading = uploadingProductId === item.id;
                      return (
                      <div
                        key={item.id}
                        className={`rounded-xl bg-brand-black border p-2.5 space-y-2 ${
                          item.imageUrl ? 'border-brand-border' : 'border-amber-300 bg-amber-50/30'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-10 h-10 rounded-lg bg-white border border-brand-border overflow-hidden shrink-0 flex items-center justify-center">
                            {item.imageUrl ? (
                              <img
                                key={item.imageUrl}
                                src={item.imageUrl}
                                alt={item.name}
                                className="w-full h-full object-contain p-0.5"
                              />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-amber-500" />
                            )}
                          </div>

                          <input
                            className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-brand-surface border border-brand-border text-[11px] font-extrabold text-brand-white outline-none focus:border-brand-primary"
                            value={item.name}
                            onChange={(e) =>
                              updateSelectedItemField(idx, { name: e.target.value })
                            }
                            title="اسم المنتج على التصميم"
                          />

                          <label
                            className={`px-2 py-1.5 rounded-lg text-[10px] font-extrabold cursor-pointer inline-flex items-center gap-1 shrink-0 transition ${
                              item.imageUrl
                                ? 'bg-brand-surface border border-brand-border text-brand-muted hover:border-brand-primary hover:text-brand-tangerine'
                                : 'bg-orange-50 border border-dashed border-brand-primary text-brand-tangerine hover:bg-orange-100'
                            } ${isUploading ? 'opacity-60 pointer-events-none' : ''}`}
                            title={item.imageUrl ? 'تغيير صورة المنتج' : 'رفع صورة لهذا المنتج إلى R2'}
                          >
                            {isUploading ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            {item.imageUrl ? 'تغيير' : 'رفع صورة'}
                            <input
                              type="file"
                              accept="image/webp,image/jpeg,image/png,image/avif"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                void handleUploadProductImage(
                                  item.id,
                                  prodMeta?.barcode || item.id,
                                  prodMeta?.name || item.name,
                                  file
                                );
                              }}
                            />
                          </label>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveSelectedItem(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 rounded bg-brand-surface border border-brand-border disabled:opacity-30"
                              title="تحريك لأعلى"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveSelectedItem(idx, 1)}
                              disabled={idx === selectedItems.length - 1}
                              className="p-1 rounded bg-brand-surface border border-brand-border disabled:opacity-30"
                              title="تحريك لأسفل"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedItems((prev) => prev.filter((x) => x.id !== item.id))
                              }
                              className="p-1 rounded bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100"
                              title="إزالة"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5 text-[10px]">
                          <label className="space-y-0.5">
                            <span className="text-brand-muted block">قبل</span>
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              value={item.regularPrice}
                              onChange={(e) =>
                                updateSelectedItemField(idx, {
                                  regularPrice: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-1.5 py-1 rounded bg-brand-surface border border-brand-border text-brand-white font-mono"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="text-brand-highlight font-bold block">العرض</span>
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              value={item.offerPrice}
                              onChange={(e) =>
                                updateSelectedItemField(idx, {
                                  offerPrice: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-1.5 py-1 rounded bg-brand-surface border border-brand-primary text-brand-highlight font-black font-mono"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="text-brand-muted block">نص الشارة</span>
                            <input
                              placeholder="خصم %"
                              value={item.badgeText || ''}
                              onChange={(e) =>
                                updateSelectedItemField(idx, { badgeText: e.target.value })
                              }
                              className="w-full px-1.5 py-1 rounded bg-brand-surface border border-brand-border text-brand-white"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="text-brand-muted block">الوحدة</span>
                            <input
                              placeholder="اختياري"
                              value={item.unitLabel || ''}
                              onChange={(e) =>
                                updateSelectedItemField(idx, { unitLabel: e.target.value })
                              }
                              className="w-full px-1.5 py-1 rounded bg-brand-surface border border-brand-border text-brand-white"
                            />
                          </label>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Search & Add Any Product from Database */}
              <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-black text-brand-white">
                    إضافة منتجات من قاعدة البيانات ({products.length})
                  </h3>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-brand-muted cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyWithImage}
                      onChange={(e) => setOnlyWithImage(e.target.checked)}
                      className="accent-brand-primary w-3.5 h-3.5"
                    />
                    بصور فقط
                  </label>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-brand-muted absolute right-3 top-2.5" />
                  <input
                    className={`${inputCls} pr-9`}
                    placeholder="ابحث باسم المنتج أو الباركود أو القسم..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {filteredCatalog.map((prod) => {
                    const added = selectedIdsSet.has(prod.id);
                    const promo = activeOfferByProductId.get(prod.id);
                    return (
                      <div
                        key={prod.id}
                        className="rounded-xl bg-brand-black border border-brand-border px-2.5 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-white border border-brand-border overflow-hidden shrink-0 flex items-center justify-center">
                            {prod.imageUrl ? (
                              <img
                                src={prod.imageUrl}
                                alt={prod.name}
                                className="w-full h-full object-contain p-0.5"
                              />
                            ) : (
                              <ImageIcon className="w-3.5 h-3.5 text-brand-muted" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-extrabold text-brand-white truncate">
                              {prod.name}
                            </p>
                            <p className="text-[10px] text-brand-muted truncate">
                              {prod.category} • {formatEgp(prod.retailPrice)} ج.م
                              {promo ? (
                                <span className="text-brand-highlight font-bold mr-1">
                                  • عرض نشط ({promo.title})
                                </span>
                              ) : null}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {!prod.imageUrl && (
                            <label
                              className={`px-2 py-1.5 rounded-lg text-[10px] font-extrabold cursor-pointer inline-flex items-center gap-1 bg-orange-50 border border-dashed border-brand-primary text-brand-tangerine hover:bg-orange-100 ${
                                uploadingProductId === prod.id ? 'opacity-60 pointer-events-none' : ''
                              }`}
                              title="رفع صورة للمنتج مباشرة إلى R2"
                            >
                              {uploadingProductId === prod.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Upload className="w-3 h-3" />
                              )}
                              رفع صورة
                              <input
                                type="file"
                                accept="image/webp,image/jpeg,image/png,image/avif"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!file) return;
                                  void handleUploadProductImage(
                                    prod.id,
                                    prod.barcode,
                                    prod.name,
                                    file
                                  );
                                }}
                              />
                            </label>
                          )}

                          <button
                            type="button"
                            disabled={added}
                            onClick={() => addProductToMagazine(prod)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black shrink-0 inline-flex items-center gap-1 ${
                              added
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'brand-cta-gradient'
                            }`}
                          >
                            {added ? (
                              <>
                                <Check className="w-3 h-3" /> مضاف
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" /> إضافة
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Live Canvas Preview & Export Column */}
        <div className="lg:col-span-7 lg:sticky lg:top-20 space-y-4">
          <div className="bg-brand-surface border border-brand-border rounded-2xl p-4 space-y-3">
            {/* Page Navigator & Export Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border pb-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                  disabled={safePageIdx === 0}
                  className="p-1.5 rounded-lg bg-brand-black border border-brand-border disabled:opacity-35"
                  title="الصفحة السابقة"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                {pagesPlan.map((pg, idx) => (
                  <button
                    key={pg.filename}
                    type="button"
                    onClick={() => setActivePageIndex(idx)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black border transition ${
                      safePageIdx === idx
                        ? 'brand-cta-gradient border-brand-highlight'
                        : 'bg-brand-black border-brand-border text-brand-muted hover:text-brand-white'
                    }`}
                  >
                    {pg.label}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setActivePageIndex((i) => Math.min(pagesPlan.length - 1, i + 1))
                  }
                  disabled={safePageIdx >= pagesPlan.length - 1}
                  className="p-1.5 rounded-lg bg-brand-black border border-brand-border disabled:opacity-35"
                  title="الصفحة التالية"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCurrentPage}
                  disabled={Boolean(exportProgress)}
                  className="px-3.5 py-2 rounded-xl bg-brand-black border border-brand-border hover:border-brand-primary text-xs font-black inline-flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4 text-brand-primary" />
                  تحميل هذه الصورة (PNG)
                </button>

                {pagesPlan.length > 1 && (
                  <button
                    type="button"
                    onClick={handleDownloadAllPages}
                    disabled={Boolean(exportProgress)}
                    className="px-4 py-2 rounded-xl brand-cta-gradient text-xs font-black inline-flex items-center gap-1.5 shadow"
                  >
                    {exportProgress ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Layers className="w-4 h-4" />
                    )}
                    {exportProgress || `تحميل كل الصفحات (${pagesPlan.length} صور)`}
                  </button>
                )}
              </div>
            </div>

            {/* High-Resolution Live Canvas Stage */}
            <div className="relative rounded-xl bg-[#09090B] border border-brand-border p-3 flex items-center justify-center min-h-[420px]">
              {rendering && (
                <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full bg-black/80 text-white text-[10px] font-bold inline-flex items-center gap-1.5 border border-orange-500/40">
                  <RefreshCw className="w-3 h-3 animate-spin text-orange-400" />
                  جاري رسم التصميم بالصور...
                </div>
              )}
              <canvas
                ref={canvasRef}
                className="max-w-full max-h-[680px] w-auto h-auto rounded-lg shadow-2xl"
              />
            </div>

            {/* Ready-to-Post Facebook Caption */}
            <div className="rounded-xl bg-brand-black border border-brand-border p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-brand-white">
                  نص منشور فيسبوك جاهز للنسخ (Facebook Caption)
                </span>
                <button
                  type="button"
                  onClick={handleCopyCaption}
                  className="px-3 py-1.5 rounded-lg bg-brand-surface border border-brand-border hover:border-brand-primary text-[11px] font-black inline-flex items-center gap-1.5 text-brand-highlight"
                >
                  {copiedCaption ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" /> تم النسخ!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> نسخ النص
                    </>
                  )}
                </button>
              </div>
              <textarea
                readOnly
                rows={7}
                value={captionText}
                className="w-full rounded-xl bg-brand-surface border border-brand-border p-3 text-xs leading-relaxed text-brand-white outline-none resize-y"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
