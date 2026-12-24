'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  Search,
  X,
  MapPin,
  ChevronDown,
  ChevronLeft,
  Home,
  Flame,
  Package,
  Wallet,
  Store,
  RefreshCw,
  Sparkles,
  MessageCircle,
  Megaphone,
} from 'lucide-react';
import {
  CartItem,
  ConfirmedOrderSummary,
  FulfillmentType,
  HeroPromoBanner,
  MobileNavTab,
  StorefrontBundleOffer,
  StorefrontConfigData,
  StorefrontProduct,
} from '@/types/storefront';
import {
  fetchPublicProducts,
  fetchStorefrontConfig,
  STORE_LOCATIONS,
} from '@/lib/api';
import { ProductCard } from '@/components/ProductCard';
import { HeroBannerCarousel } from '@/components/HeroBannerCarousel';
import { CartDrawer } from '@/components/CartDrawer';
import { OrderConfirmationModal } from '@/components/OrderConfirmationModal';
import { OrdersTabView } from '@/components/OrdersTabView';
import { WalletPointsTabView } from '@/components/WalletPointsTabView';
import { WeightProductModal } from '@/components/WeightProductModal';
import { isWeighedProduct } from '@/lib/weight';

const CART_STORAGE_KEY = 'alamir_storefront_cart_v1';
const ORDERS_STORAGE_KEY = 'alamir_recent_orders_v1';
const LOCATION_STORAGE_KEY = 'alamir_selected_location_v1';
const CUSTOMER_PROFILE_STORAGE_KEY = 'alamir_customer_profile_v1';
const INITIAL_CATEGORY_ROWS = 3;
const ROW_PRODUCT_LIMIT = 8;

export interface StorefrontAppClientProps {
  initialConfig: StorefrontConfigData;
  initialProducts: StorefrontProduct[];
  initialCategories: string[];
  initialSource: 'live' | 'fallback';
}

interface StorefrontHistoryState {
  storefront: true;
  tab: MobileNavTab;
  category: string;
  onlyOffers: boolean;
  checkoutOpen: boolean;
}

const VALID_NAV_TABS: ReadonlySet<MobileNavTab> = new Set<MobileNavTab>([
  'home',
  'offers',
  'orders',
  'wallet',
]);

function buildStorefrontUrl(state: StorefrontHistoryState): string {
  const params = new URLSearchParams();
  if (state.tab !== 'home') {
    params.set('tab', state.tab);
  } else if (state.onlyOffers) {
    params.set('offers', '1');
  } else if (state.category && state.category !== 'الكل') {
    params.set('category', state.category);
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : '/';
}

function parseStorefrontUrl(search: string): StorefrontHistoryState {
  const params = new URLSearchParams(search);
  const rawTab = params.get('tab') as MobileNavTab | null;
  const tab: MobileNavTab =
    rawTab && VALID_NAV_TABS.has(rawTab) ? rawTab : 'home';
  const onlyOffers = tab === 'home' && params.get('offers') === '1';
  const rawCategory = (params.get('category') || '').trim();
  const category =
    tab === 'home' && !onlyOffers && rawCategory ? rawCategory : 'الكل';

  return {
    storefront: true,
    tab,
    category,
    onlyOffers,
    checkoutOpen: false,
  };
}

function isSameNavState(
  a: StorefrontHistoryState,
  b: StorefrontHistoryState
): boolean {
  return (
    a.tab === b.tab &&
    a.category === b.category &&
    a.onlyOffers === b.onlyOffers &&
    a.checkoutOpen === b.checkoutOpen
  );
}

function pickCategoryEmoji(categoryName: string): string {
  const n = (categoryName || '').trim();
  if (n === 'الكل') return '🛒';
  if (n === 'العروض') return '🔥';
  if (/ألبان|البان|أجبان|اجبان|جبن|حليب|لبن/.test(n)) return '🧀';
  if (/مخبوزات|عيش|خبز|فطائر/.test(n)) return '🥐';
  if (/بسكويت|تسالى|تسالي|شيبس|مقرمشات/.test(n)) return '🍪';
  if (/حلويات|شوكولات|حلاوة|كعك/.test(n)) return '🍫';
  if (/مكرونة|حبوب|بقول|أرز|ارز|رز|بقالة/.test(n)) return '🍝';
  if (/زيوت|زيت|سمن/.test(n)) return '🫗';
  if (/مشروبات|عصائر|عصير|مياه|شاي|قهوة/.test(n)) return '🧃';
  if (/منظفات|غسيل|تنظيف/.test(n)) return '🧴';
  if (/عناية|شخصية|صابون|شامبو/.test(n)) return '🧼';
  if (/ورقيات|مناديل|فويل/.test(n)) return '🧻';
  if (/صوصات|صلصة|كاتشب|مايونيز|توابل|بهارات/.test(n)) return '🍅';
  if (/معلبات|تونة|فول/.test(n)) return '🥫';
  if (/لحوم|دواجن|مجمدات|أسماك/.test(n)) return '🥩';
  if (/خضار|فاكهة|فواكه/.test(n)) return '🥬';
  return '🛍️';
}

export function StorefrontAppClient({
  initialConfig,
  initialProducts,
  initialCategories,
  initialSource,
}: StorefrontAppClientProps) {
  // Navigation & App-Shell State
  const [activeTab, setActiveTab] = useState<MobileNavTab>('home');
  const [storeConfig, setStoreConfig] =
    useState<StorefrontConfigData>(initialConfig);
  const [selectedLocation, setSelectedLocation] = useState<string>(
    STORE_LOCATIONS[0]
  );
  const [selectedZoneId, setSelectedZoneId] = useState<string | undefined>(
    undefined
  );
  const [fulfillmentType, setFulfillmentType] =
    useState<FulfillmentType>('DELIVERY');
  const [locationPickerOpen, setLocationPickerOpen] = useState<boolean>(false);

  // Catalog & Filtering State (Pre-hydrated via SSR)
  const [products, setProducts] = useState<StorefrontProduct[]>(initialProducts);
  const [, setCategories] = useState<string[]>(initialCategories);
  const [selectedCategory, setSelectedCategory] = useState<string>('الكل');
  const [showAllCategories, setShowAllCategories] = useState<boolean>(false);
  const [onlyOffersFilter, setOnlyOffersFilter] = useState<boolean>(false);
  const [rawSearchInput, setRawSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [apiSource, setApiSource] = useState<'live' | 'fallback'>(initialSource);
  const [visibleRowCount, setVisibleRowCount] = useState<number>(
    INITIAL_CATEGORY_ROWS
  );
  const loadMoreTriggerRef = useRef<HTMLDivElement>(null);

  // Cart, Orders & Customer State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [weightModalProduct, setWeightModalProduct] =
    useState<StorefrontProduct | null>(null);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [confirmedOrder, setConfirmedOrder] =
    useState<ConfirmedOrderSummary | null>(null);
  const [recentOrders, setRecentOrders] = useState<ConfirmedOrderSummary[]>([]);
  const [savedPhone, setSavedPhone] = useState<string>('');

  const handlePhoneChange = useCallback((phone: string) => {
    setSavedPhone((prev) => (prev === phone ? prev : phone));
  }, []);

  const navStateRef = useRef<StorefrontHistoryState>({
    storefront: true,
    tab: 'home',
    category: 'الكل',
    onlyOffers: false,
    checkoutOpen: false,
  });

  const navigateStorefront = useCallback(
    (patch: {
      tab?: MobileNavTab;
      category?: string;
      onlyOffers?: boolean;
      checkoutOpen?: boolean;
      clearSearch?: boolean;
      replace?: boolean;
    }) => {
      const prev = navStateRef.current;
      const next: StorefrontHistoryState = {
        storefront: true,
        tab: patch.tab ?? prev.tab,
        category: patch.category !== undefined ? patch.category : prev.category,
        onlyOffers:
          patch.onlyOffers !== undefined ? patch.onlyOffers : prev.onlyOffers,
        checkoutOpen:
          patch.checkoutOpen !== undefined
            ? patch.checkoutOpen
            : prev.checkoutOpen,
      };

      navStateRef.current = next;
      setActiveTab(next.tab);
      setSelectedCategory(next.category);
      setOnlyOffersFilter(next.onlyOffers);
      setIsCheckoutOpen(next.checkoutOpen);

      if (patch.clearSearch) {
        setRawSearchInput('');
        setDebouncedSearch('');
      }

      if (typeof window !== 'undefined' && !isSameNavState(prev, next)) {
        const url = buildStorefrontUrl(next);
        if (patch.replace) {
          window.history.replaceState(next, '', url);
        } else {
          window.history.pushState(next, '', url);
        }
      }
    },
    []
  );

  const handleOpenCheckout = useCallback(() => {
    navigateStorefront({ checkoutOpen: true });
  }, [navigateStorefront]);

  const handleCloseCheckout = useCallback(() => {
    if (
      typeof window !== 'undefined' &&
      window.history.state?.storefront &&
      window.history.state?.checkoutOpen
    ) {
      window.history.back();
      return;
    }
    navStateRef.current = { ...navStateRef.current, checkoutOpen: false };
    setIsCheckoutOpen(false);
  }, []);

  // Initialize URL/history stack & handle browser Back/Forward (popstate)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const urlState = parseStorefrontUrl(window.location.search);
    const homeState: StorefrontHistoryState = {
      storefront: true,
      tab: 'home',
      category: 'الكل',
      onlyOffers: false,
      checkoutOpen: false,
    };

    const existingState = window.history.state as
      | Partial<StorefrontHistoryState>
      | null;

    if (!existingState || !existingState.storefront) {
      const isDeepLink =
        urlState.tab !== 'home' ||
        urlState.category !== 'الكل' ||
        urlState.onlyOffers;

      if (isDeepLink) {
        // Seed Home underneath deep-linked category/tab so browser Back returns inside storefront
        window.history.replaceState(homeState, '', '/');
        window.history.pushState(urlState, '', buildStorefrontUrl(urlState));
      } else {
        window.history.replaceState(homeState, '', '/');
      }
    }

    const activeInitial =
      existingState && existingState.storefront
        ? {
            storefront: true as const,
            tab: existingState.tab || urlState.tab,
            category: existingState.category || urlState.category,
            onlyOffers: Boolean(existingState.onlyOffers),
            checkoutOpen: Boolean(existingState.checkoutOpen),
          }
        : urlState;

    navStateRef.current = activeInitial;
    setActiveTab(activeInitial.tab);
    setSelectedCategory(activeInitial.category);
    setOnlyOffersFilter(activeInitial.onlyOffers);
    setIsCheckoutOpen(activeInitial.checkoutOpen);

    const handlePopState = (event: PopStateEvent) => {
      const st = event.state as Partial<StorefrontHistoryState> | null;
      const resolved: StorefrontHistoryState =
        st && st.storefront
          ? {
              storefront: true,
              tab: st.tab && VALID_NAV_TABS.has(st.tab) ? st.tab : 'home',
              category: st.category || 'الكل',
              onlyOffers: Boolean(st.onlyOffers),
              checkoutOpen: Boolean(st.checkoutOpen),
            }
          : parseStorefrontUrl(window.location.search);

      navStateRef.current = resolved;
      setActiveTab(resolved.tab);
      setSelectedCategory(resolved.category);
      setOnlyOffersFilter(resolved.onlyOffers);
      setIsCheckoutOpen(resolved.checkoutOpen);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Debounce search input (180ms instant feel)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(rawSearchInput.trim());
    }, 180);
    return () => clearTimeout(timer);
  }, [rawSearchInput]);

  // Manual / Post-Order Reload of Storefront Config + Product Catalog
  const loadStorefrontData = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, catalogRes] = await Promise.all([
        fetchStorefrontConfig(),
        fetchPublicProducts(),
      ]);
      setStoreConfig(cfg);
      setProducts(catalogRes.products);
      setCategories(catalogRes.categories);
      setApiSource(catalogRes.source);
    } finally {
      setLoading(false);
    }
  }, []);

  // Restore Cart, Location, Recent Orders & Phone from LocalStorage
  useEffect(() => {
    try {
      const savedCart = localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) {
        const parsed = JSON.parse(savedCart);
        if (Array.isArray(parsed)) setCart(parsed);
      }

      const savedLoc = localStorage.getItem(LOCATION_STORAGE_KEY);
      if (savedLoc) setSelectedLocation(savedLoc);

      const savedOrd = localStorage.getItem(ORDERS_STORAGE_KEY);
      if (savedOrd) {
        const parsedOrd = JSON.parse(savedOrd);
        if (Array.isArray(parsedOrd)) setRecentOrders(parsedOrd);
      }

      const savedProf = localStorage.getItem(CUSTOMER_PROFILE_STORAGE_KEY);
      if (savedProf) {
        const parsedProf = JSON.parse(savedProf);
        if (parsedProf?.phone) setSavedPhone(parsedProf.phone);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Persist Cart to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart]);

  // Build Automatic Category Grid strictly from live database products (+ /admin emoji/order overrides)
  const categoryGridItems = useMemo(() => {
    const countsByCategory = new Map<string, number>();
    let offersCount = 0;

    for (const p of products) {
      const cat = (p.category || 'عام').trim() || 'عام';
      countsByCategory.set(cat, (countsByCategory.get(cat) || 0) + 1);
      if (p.isOffer) offersCount += 1;
    }

    const overrideMap = new Map<string, { emoji?: string; isVisible?: boolean }>();
    const orderedNames: string[] = [];
    for (const fc of storeConfig.featuredCategories || []) {
      const clean = (fc.name || '').trim();
      if (!clean || clean === 'الكل' || clean === 'العروض') continue;
      overrideMap.set(clean, { emoji: fc.emoji, isVisible: fc.isVisible });
      if (countsByCategory.has(clean) && !orderedNames.includes(clean)) {
        orderedNames.push(clean);
      }
    }

    const remainingDbCats = Array.from(countsByCategory.entries())
      .filter(([name]) => !orderedNames.includes(name))
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar'))
      .map(([name]) => name);

    const allDbCategoryNames = [...orderedNames, ...remainingDbCats];

    const list: Array<{
      id: string;
      name: string;
      emoji: string;
      count: number;
      isOffersChip?: boolean;
    }> = [{ id: 'all', name: 'الكل', emoji: '🛒', count: products.length }];

    if (offersCount > 0) {
      list.push({
        id: 'offers',
        name: 'العروض',
        emoji: '🔥',
        count: offersCount,
        isOffersChip: true,
      });
    }

    for (const name of allDbCategoryNames) {
      const ov = overrideMap.get(name);
      if (ov?.isVisible === false) continue;
      list.push({
        id: `cat-${name}`,
        name,
        emoji: ov?.emoji || pickCategoryEmoji(name),
        count: countsByCategory.get(name) || 0,
      });
    }

    return list;
  }, [products, storeConfig.featuredCategories]);

  // Filtered Products for Home Tab
  const homeFilteredProducts = useMemo(() => {
    const q = debouncedSearch.toLowerCase();
    return products.filter((product) => {
      if (onlyOffersFilter && !product.isOffer) return false;
      if (
        selectedCategory !== 'الكل' &&
        (product.category || 'عام') !== selectedCategory
      ) {
        return false;
      }
      if (q) {
        const matchName = product.name.toLowerCase().includes(q);
        const matchCategory = (product.category || '').toLowerCase().includes(q);
        const matchBarcode = (product.barcode || '').toLowerCase().includes(q);
        const matchDesc = (product.description || '').toLowerCase().includes(q);
        return matchName || matchCategory || matchBarcode || matchDesc;
      }
      return true;
    });
  }, [products, onlyOffersFilter, selectedCategory, debouncedSearch]);

  // Discounted Products for Dedicated Offers Tab (Tab 2)
  const discountedProducts = useMemo(() => {
    const q = debouncedSearch.toLowerCase();
    return products.filter((product) => {
      if (!product.isOffer) return false;
      if (q) {
        const matchName = product.name.toLowerCase().includes(q);
        const matchCategory = (product.category || '').toLowerCase().includes(q);
        return matchName || matchCategory;
      }
      return true;
    });
  }, [products, debouncedSearch]);

  // "Offers This Week" 2-row showcase (up to 4 items = 2 rows × 2 columns)
  const weeklyOffersProducts = useMemo(() => {
    const picked: StorefrontProduct[] = [];
    const seenIds = new Set<string>();

    for (const p of products) {
      if (p.isOffer && p.inStock && !seenIds.has(p.id)) {
        picked.push(p);
        seenIds.add(p.id);
        if (picked.length >= 4) return picked;
      }
    }

    const usedCats = new Set<string>(
      picked.map((p) => (p.category || 'عام').trim() || 'عام')
    );
    for (const p of products) {
      if (!p.inStock || seenIds.has(p.id)) continue;
      const cat = (p.category || 'عام').trim() || 'عام';
      if (!usedCats.has(cat)) {
        picked.push(p);
        seenIds.add(p.id);
        usedCats.add(cat);
        if (picked.length >= 4) return picked;
      }
    }

    for (const p of products) {
      if (!p.inStock || seenIds.has(p.id)) continue;
      picked.push(p);
      seenIds.add(p.id);
      if (picked.length >= 4) break;
    }

    return picked;
  }, [products]);

  // One horizontal row per category in DB order
  const categoryProductRows = useMemo(() => {
    const byCategory = new Map<string, StorefrontProduct[]>();
    for (const p of products) {
      const cat = (p.category || 'عام').trim() || 'عام';
      const arr = byCategory.get(cat);
      if (arr) {
        arr.push(p);
      } else {
        byCategory.set(cat, [p]);
      }
    }

    return categoryGridItems
      .filter((c) => c.id !== 'all' && !c.isOffersChip)
      .map((cat) => ({
        id: cat.id,
        name: cat.name,
        emoji: cat.emoji,
        products: byCategory.get(cat.name) || [],
      }))
      .filter((row) => row.products.length > 0);
  }, [products, categoryGridItems]);

  const isDefaultHomeFeed =
    !debouncedSearch && !onlyOffersFilter && selectedCategory === 'الكل';

  // Progressive reveal of additional below-the-fold category rows while scrolling
  useEffect(() => {
    if (
      activeTab !== 'home' ||
      !isDefaultHomeFeed ||
      visibleRowCount >= categoryProductRows.length
    ) {
      return;
    }

    const sentinel = loadMoreTriggerRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleRowCount((c) => Math.min(categoryProductRows.length, c + 3));
        }
      },
      { rootMargin: '450px 0px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [activeTab, isDefaultHomeFeed, visibleRowCount, categoryProductRows.length]);

  const realCategoryTiles = useMemo(
    () => categoryGridItems.filter((c) => c.id !== 'all'),
    [categoryGridItems]
  );

  const visibleCategoryTiles = useMemo(() => {
    if (showAllCategories || realCategoryTiles.length <= 6) {
      return realCategoryTiles;
    }
    return realCategoryTiles.slice(0, 5);
  }, [showAllCategories, realCategoryTiles]);

  // Cart Quantity Lookup Map
  const cartQuantityMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.product.id, item.quantity);
    }
    return map;
  }, [cart]);

  const totalItemsInCart = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum + (isWeighedProduct(item.product) ? 1 : item.quantity),
        0
      ),
    [cart]
  );

  const cartSubtotal = useMemo(
    () =>
      Number(
        cart
          .reduce(
            (sum, item) => sum + item.product.retailPrice * item.quantity,
            0
          )
          .toFixed(2)
      ),
    [cart]
  );

  const handleAddBundleToCart = useCallback(
    (bundle: StorefrontBundleOffer) => {
      const prodById = new Map(products.map((p) => [p.id, p]));
      const missing: string[] = [];
      const toAdd: Array<{ product: StorefrontProduct; quantity: number }> = [];

      for (const bItem of bundle.items) {
        const prod = prodById.get(bItem.productId);
        const maxStock = Number(prod?.availableStock ?? prod?.availableQuantity ?? 0);
        if (!prod || !prod.inStock || maxStock < bItem.quantity) {
          missing.push(bItem.productName || 'منتج');
          continue;
        }
        toAdd.push({ product: prod, quantity: bItem.quantity });
      }
      if (missing.length > 0 || toAdd.length === 0) return;

      setCart((prev) => {
        const next = [...prev];
        for (const entry of toAdd) {
          const maxStock = Number(
            entry.product.availableStock ?? entry.product.availableQuantity ?? 0
          );
          const idx = next.findIndex((i) => i.product.id === entry.product.id);
          if (idx > -1) {
            next[idx] = {
              ...next[idx],
              product: entry.product,
              quantity: Math.min(maxStock, next[idx].quantity + entry.quantity),
            };
          } else {
            next.push({
              product: entry.product,
              quantity: Math.min(maxStock, entry.quantity),
            });
          }
        }
        return next;
      });
      setIsCheckoutOpen(true);
    },
    [products]
  );

  const handleAddToCart = useCallback((product: StorefrontProduct) => {
    const maxStock = Number(
      product.availableStock ?? product.availableQuantity ?? 0
    );
    if (!product.inStock || maxStock <= 0) return;

    if (isWeighedProduct(product)) {
      setWeightModalProduct(product);
      return;
    }

    setCart((prev) => {
      const existingIndex = prev.findIndex((i) => i.product.id === product.id);
      if (existingIndex > -1) {
        const currentQty = prev[existingIndex].quantity;
        if (currentQty >= maxStock) return prev;
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          product,
          quantity: currentQty + 1,
        };
        return updated;
      }
      return [...prev, { product, quantity: 1 }];
    });
  }, []);

  const handleConfirmWeightCart = useCallback(
    (product: StorefrontProduct, quantityKg: number) => {
      const maxStock = Number(
        product.availableStock ?? product.availableQuantity ?? 0
      );
      if (!product.inStock || maxStock <= 0) return;
      const safeQty = Math.min(
        maxStock,
        Math.max(0.005, Number(quantityKg.toFixed(3)))
      );
      setCart((prev) => {
        const existingIndex = prev.findIndex((i) => i.product.id === product.id);
        if (existingIndex > -1) {
          const updated = [...prev];
          updated[existingIndex] = { product, quantity: safeQty };
          return updated;
        }
        return [...prev, { product, quantity: safeQty }];
      });
      setWeightModalProduct(null);
    },
    []
  );

  const handleUpdateQuantity = useCallback(
    (productId: string, nextQuantity: number) => {
      setCart((prev) => {
        if (nextQuantity <= 0) {
          return prev.filter((i) => i.product.id !== productId);
        }
        return prev.map((item) => {
          if (item.product.id !== productId) return item;
          const maxStock = Number(
            item.product.availableStock ?? item.product.availableQuantity ?? 0
          );
          const capped = Math.min(nextQuantity, maxStock);
          return { ...item, quantity: capped };
        });
      });
    },
    []
  );

  const handleRemoveFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const handleBannerAction = useCallback(
    (banner: HeroPromoBanner) => {
      if (banner.filterOffersOnly) {
        navigateStorefront({
          tab: 'home',
          onlyOffers: true,
          category: 'الكل',
          clearSearch: true,
        });
        return;
      }
      if (banner.targetCategory) {
        navigateStorefront({
          tab: 'home',
          onlyOffers: false,
          category: banner.targetCategory,
          clearSearch: true,
        });
        return;
      }
      navigateStorefront({ tab: 'wallet' });
    },
    [navigateStorefront]
  );

  const handleOrderConfirmed = useCallback(
    (order: ConfirmedOrderSummary) => {
      handleCloseCheckout();
      setConfirmedOrder(order);
      if (order.customerPhone) {
        setSavedPhone(order.customerPhone);
      }
      setRecentOrders((prev) => {
        const next = [
          order,
          ...prev.filter((o) => o.orderNumber !== order.orderNumber),
        ].slice(0, 15);
        try {
          localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage error
        }
        return next;
      });
      loadStorefrontData();
    },
    [handleCloseCheckout, loadStorefrontData]
  );

  // Apply dynamic theme CSS variables from live CMS settings with WCAG AA contrast clamping
  useEffect(() => {
    if (!storeConfig.theme || typeof document === 'undefined') return;
    const hexLuminance = (hex: string): number => {
      const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
      if (!m) return 0.5;
      const n = parseInt(m[1], 16);
      const toLin = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return (
        0.2126 * toLin((n >> 16) & 255) +
        0.7152 * toLin((n >> 8) & 255) +
        0.0722 * toLin(n & 255)
      );
    };

    const root = document.documentElement;
    if (storeConfig.theme.primary) {
      const pri = storeConfig.theme.primary;
      const lum = hexLuminance(pri);
      // Keep >= 4.5:1 contrast for both white text on buttons & colored accents on light surfaces
      const safePrimary =
        lum > 0.16 && lum <= 0.55
          ? `color-mix(in oklab, ${pri} 42%, #9A3412)`
          : pri;
      root.style.setProperty('--brand-primary', safePrimary);
      root.style.setProperty('--brand-orange', safePrimary);
      root.style.setProperty(
        '--brand-on-primary',
        lum > 0.55 ? '#111827' : '#FFFFFF'
      );
    }
    if (storeConfig.theme.secondary) {
      const sec = storeConfig.theme.secondary;
      const secLum = hexLuminance(sec);
      const safeSec =
        secLum > 0.18
          ? `color-mix(in oklab, ${sec} 28%, #7C2D12)`
          : sec;
      root.style.setProperty('--brand-secondary', safeSec);
      root.style.setProperty('--brand-tangerine', safeSec);
    }
    if (storeConfig.theme.accent) {
      const acc = storeConfig.theme.accent;
      const accLum = hexLuminance(acc);
      const safeHighlight =
        accLum > 0.14
          ? `color-mix(in oklab, ${acc} 20%, #7C2D12)`
          : acc;
      root.style.setProperty('--brand-highlight', safeHighlight);
      root.style.setProperty('--brand-amber', safeHighlight);
    }
  }, [storeConfig.theme]);

  // Resolve live Delivery Zones from CMS (falling back to STORE_LOCATIONS)
  const deliveryZones = useMemo(() => {
    if (storeConfig.deliveryZones && storeConfig.deliveryZones.length > 0) {
      return storeConfig.deliveryZones.filter((z) => z.isActive !== false);
    }
    return STORE_LOCATIONS.map((loc, i) => ({
      id: `default-${i}`,
      name: loc,
      fee: storeConfig.deliveryFee || 0,
      eta: storeConfig.deliveryEta || '30 - 45 دقيقة',
      isActive: true,
    }));
  }, [storeConfig.deliveryZones, storeConfig.deliveryFee, storeConfig.deliveryEta]);

  const activeDeliveryZone = useMemo(() => {
    if (selectedZoneId) {
      const found = deliveryZones.find((z) => z.id === selectedZoneId);
      if (found) return found;
    }
    return deliveryZones[0];
  }, [deliveryZones, selectedZoneId]);

  const resolveZoneBaseFee = useCallback(
    (zone?: { fee?: number } | null) => {
      const zoneFee = Number(zone?.fee ?? 0);
      const defaultFee = Number(storeConfig.deliveryFee ?? 0);
      return zoneFee > 0 ? zoneFee : defaultFee;
    },
    [storeConfig.deliveryFee]
  );

  const effectiveDeliveryFee = useMemo(() => {
    const baseFee = resolveZoneBaseFee(activeDeliveryZone);
    const threshold = storeConfig.freeDeliveryThreshold ?? 0;
    if (threshold > 0 && cartSubtotal >= threshold) return 0;
    return baseFee;
  }, [
    activeDeliveryZone,
    resolveZoneBaseFee,
    storeConfig.freeDeliveryThreshold,
    cartSubtotal,
  ]);

  return (
    <div
      style={{ backgroundColor: 'var(--brand-black)' }}
      className="min-h-screen flex justify-center"
    >
      {/* A. App-Shell Container (Driven by Central Theme Variables) */}
      <div
        style={{
          backgroundColor: 'var(--brand-black)',
          color: 'var(--brand-white)',
          borderColor: 'var(--brand-border)',
        }}
        className="w-full max-w-md min-h-screen shadow-xl relative pb-20 flex flex-col border-x"
      >
        {/* Live Top Announcement Bar (from /admin CMS) */}
        {storeConfig.announcementEnabled && storeConfig.announcementText && (
          <div className="brand-cta-gradient px-3 py-1.5 text-[11px] font-black text-center flex items-center justify-center gap-1.5">
            <Megaphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{storeConfig.announcementText}</span>
          </div>
        )}

        {/* B. Sticky Top Navigation Bar */}
        <header
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.96)',
            borderBottomColor: 'var(--brand-border)',
            borderTopColor: 'var(--brand-primary)',
          }}
          className="sticky top-0 z-30 backdrop-blur-md border-b border-t-2 px-3.5 pt-3 pb-2.5 space-y-2.5 shadow-sm"
        >
          {/* Store Branding & Delivery Location Pill */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl brand-cta-gradient flex items-center justify-center shrink-0 overflow-hidden relative">
                {storeConfig.logoUrl ? (
                  <Image
                    src={storeConfig.logoUrl}
                    alt={storeConfig.storeName}
                    width={40}
                    height={40}
                    unoptimized={storeConfig.logoUrl.startsWith('data:')}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Store className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="font-black text-xs sm:text-sm tracking-tight text-brand-white truncate">
                    {storeConfig.storeName || 'وفرة ماركت - Wafra Market'}
                  </h1>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold shrink-0 border ${
                      storeConfig.isOpen
                        ? 'brand-soft-badge'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    {storeConfig.isOpen ? 'مفتوح الآن' : 'مغلق'}
                  </span>
                </div>

                {/* Delivery Location / Store Pickup Pill */}
                <button
                  type="button"
                  onClick={() => setLocationPickerOpen((v) => !v)}
                  className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-brand-border bg-brand-black text-brand-highlight text-[10px] font-bold max-w-[240px] truncate transition-colors hover:border-brand-primary"
                >
                  {fulfillmentType === 'PICKUP' &&
                  storeConfig.pickupEnabled !== false ? (
                    <>
                      <Store
                        className="w-3 h-3 shrink-0 text-emerald-700"
                        aria-hidden="true"
                      />
                      <span className="truncate text-emerald-700">
                        استلام من الفرع (مجاناً)
                      </span>
                    </>
                  ) : (
                    <>
                      <MapPin
                        className="w-3 h-3 shrink-0 text-brand-highlight"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        توصيل إلى: {activeDeliveryZone?.name || selectedLocation}
                      </span>
                    </>
                  )}
                  <ChevronDown className="w-3 h-3 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Refresh Catalog Button */}
            <button
              type="button"
              onClick={loadStorefrontData}
              aria-label="تحديث المنتجات"
              title={
                apiSource === 'live'
                  ? 'متصل بقاعدة البيانات المركزية'
                  : 'وضع المعاينة'
              }
              className="w-9 h-9 rounded-xl border border-brand-border bg-brand-surface text-brand-highlight flex items-center justify-center shrink-0 transition-colors hover:border-brand-primary"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          {/* Location Selector Dropdown */}
          {locationPickerOpen && (
            <div className="rounded-2xl border border-brand-border bg-brand-surface shadow-md p-2 space-y-1 text-xs animate-in fade-in duration-150">
              {storeConfig.pickupEnabled !== false && (
                <>
                  <p className="px-2 py-1 text-[10px] font-bold text-emerald-700">
                    الاستلام المباشر من الفرع:
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFulfillmentType('PICKUP');
                      setLocationPickerOpen(false);
                    }}
                    className={`w-full text-right px-3 py-2 rounded-xl font-bold flex items-center justify-between gap-2 ${
                      fulfillmentType === 'PICKUP'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    <span className="truncate">
                      🏪 استلام من الفرع ({storeConfig.pickupEta || '15 - 20 دقيقة'})
                    </span>
                    <span className="text-[11px] shrink-0">
                      مجاناً{fulfillmentType === 'PICKUP' ? ' ✓' : ''}
                    </span>
                  </button>
                </>
              )}
              <p className="px-2 pt-1.5 pb-0.5 text-[10px] font-bold text-brand-muted">
                أو اختر منطقة التوصيل للمنزل:
              </p>
              {deliveryZones.map((zone) => {
                const isSelected =
                  fulfillmentType === 'DELIVERY' &&
                  activeDeliveryZone?.id === zone.id;
                const zoneDisplayFee = resolveZoneBaseFee(zone);
                return (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => {
                      setFulfillmentType('DELIVERY');
                      setSelectedZoneId(zone.id);
                      setSelectedLocation(zone.name);
                      setLocationPickerOpen(false);
                      try {
                        localStorage.setItem(LOCATION_STORAGE_KEY, zone.name);
                      } catch {
                        // Ignore
                      }
                    }}
                    className={`w-full text-right px-3 py-2 rounded-xl font-bold flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'brand-cta-gradient'
                        : 'text-brand-white hover:bg-brand-black'
                    }`}
                  >
                    <span className="truncate">
                      {zone.name} ({zone.eta})
                    </span>
                    <span className="text-[11px] shrink-0">
                      {zoneDisplayFee > 0 ? `${zoneDisplayFee} ج.م` : 'مجاني'}
                      {isSelected ? ' ✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Instant, Debounced Search Bar */}
          {(activeTab === 'home' || activeTab === 'offers') && (
            <div className="relative">
              <Search
                className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-brand-highlight"
                aria-hidden="true"
              />
              <input
                type="search"
                value={rawSearchInput}
                onChange={(e) => setRawSearchInput(e.target.value)}
                autoCorrect="off"
                spellCheck={false}
                placeholder="ابحث عن حليب، أرز، جبنة، منظفات..."
                aria-label="ابحث في منتجات وفرة ماركت"
                className="w-full min-h-[42px] pr-10 pl-9 py-1.5 rounded-xl border border-brand-border bg-brand-black text-brand-white focus:bg-brand-surface focus:border-brand-primary text-sm placeholder:text-brand-muted transition-colors"
              />
              {rawSearchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setRawSearchInput('');
                    setDebouncedSearch('');
                  }}
                  aria-label="مسح البحث"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full bg-brand-border text-brand-white"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </header>

        {/* Scrollable Main Content */}
        <main
          className={`flex-1 px-3.5 pt-3.5 space-y-4 ${
            totalItemsInCart > 0 ? 'pb-28' : 'pb-12'
          }`}
        >
          {/* TAB 1: الرئيسية (Home) */}
          {activeTab === 'home' && (
            <>
              {/* C. Hero Offers Carousel (Cloudflare R2 Banners) */}
              {!debouncedSearch &&
                !onlyOffersFilter &&
                selectedCategory === 'الكل' &&
                storeConfig.banners.length > 0 && (
                  <HeroBannerCarousel
                    banners={storeConfig.banners}
                    onBannerAction={handleBannerAction}
                  />
                )}

              {/* D. Automatic Database-Driven Category Grid (2 Rows Default + Expand "الكل") */}
              {!debouncedSearch && realCategoryTiles.length > 0 && (
                <section aria-label="أقسام المتجر" className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-1.5 h-4 rounded-full inline-block bg-brand-primary"
                        aria-hidden="true"
                      />
                      <h2 className="text-sm font-black text-brand-white">
                        تصفح حسب القسم
                      </h2>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold border brand-soft-badge">
                        {realCategoryTiles.filter((c) => !c.isOffersChip).length} قسم
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {realCategoryTiles.length > 6 && (
                        <button
                          type="button"
                          onClick={() => setShowAllCategories((v) => !v)}
                          className="text-[11px] font-extrabold text-brand-highlight hover:underline"
                        >
                          {showAllCategories ? 'عرض أقل' : 'عرض الكل'}
                        </button>
                      )}
                      {(selectedCategory !== 'الكل' || onlyOffersFilter) && (
                        <button
                          type="button"
                          onClick={() => {
                            navigateStorefront({
                              tab: 'home',
                              onlyOffers: false,
                              category: 'الكل',
                              clearSearch: true,
                            });
                          }}
                          className="text-[11px] font-extrabold text-brand-highlight hover:underline"
                        >
                          الكل
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {visibleCategoryTiles.map((cat) => {
                      const isActive = cat.isOffersChip
                        ? onlyOffersFilter
                        : !onlyOffersFilter && selectedCategory === cat.name;

                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            if (cat.isOffersChip) {
                              navigateStorefront({
                                tab: 'home',
                                onlyOffers: !onlyOffersFilter,
                                category: 'الكل',
                                clearSearch: true,
                              });
                            } else {
                              navigateStorefront({
                                tab: 'home',
                                onlyOffers: false,
                                category: cat.name,
                                clearSearch: true,
                              });
                            }
                            if (typeof document !== 'undefined') {
                              document
                                .getElementById('products-grid-section')
                                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }
                          }}
                          aria-pressed={isActive}
                          className={`rounded-2xl p-2.5 border text-center flex flex-col items-center justify-center gap-1.5 transition-all active:scale-[0.97] ${
                            isActive
                              ? 'brand-cta-gradient border-brand-highlight shadow-md'
                              : cat.isOffersChip
                                ? 'bg-brand-surface border-brand-primary/60 hover:border-brand-primary'
                                : 'bg-brand-surface border-brand-border hover:border-brand-primary/70'
                          }`}
                        >
                          <span
                            className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl ${
                              isActive
                                ? 'bg-white/25'
                                : 'bg-brand-black border border-brand-border'
                            }`}
                            aria-hidden="true"
                          >
                            {cat.emoji}
                          </span>
                          <span
                            className={`text-[11px] font-extrabold leading-tight line-clamp-2 ${
                              isActive ? 'text-brand-on-primary' : 'text-brand-white'
                            }`}
                          >
                            {cat.name}
                          </span>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                              isActive
                                ? 'bg-white/25 text-brand-on-primary'
                                : 'bg-brand-black text-brand-muted'
                            }`}
                          >
                            {cat.count} صنف
                          </span>
                        </button>
                      );
                    })}

                    {/* 6th Tile: Expand All Categories ("الكل") when collapsed */}
                    {!showAllCategories && realCategoryTiles.length > 6 && (
                      <button
                        type="button"
                        onClick={() => setShowAllCategories(true)}
                        aria-expanded={false}
                        className="rounded-2xl p-2.5 border border-brand-primary/40 bg-orange-50/70 hover:border-brand-primary text-center flex flex-col items-center justify-center gap-1.5 transition-all active:scale-[0.97]"
                      >
                        <span
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-xl bg-brand-primary/15 border border-brand-primary/35"
                          aria-hidden="true"
                        >
                          🛒
                        </span>
                        <span className="text-[11px] font-extrabold leading-tight text-brand-highlight">
                          الكل
                        </span>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-white text-brand-muted border border-brand-border">
                          +{realCategoryTiles.length - 5} أقسام
                        </span>
                      </button>
                    )}
                  </div>
                </section>
              )}

              {/* E. Home Product Showcase: 2-Row "عروض هذا الأسبوع" + Progressive Category Rows */}
              <div id="products-grid-section" className="scroll-mt-28 space-y-5">
                {loading ? (
                  <div className="grid grid-cols-2 gap-3">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl border border-brand-border bg-brand-surface p-2.5 space-y-2.5 animate-pulse"
                      >
                        <div className="aspect-square w-full rounded-xl bg-brand-border" />
                        <div className="h-3 bg-brand-border rounded w-1/3" />
                        <div className="h-4 bg-brand-border rounded w-4/5" />
                        <div className="h-5 bg-brand-border rounded w-1/2" />
                      </div>
                    ))}
                  </div>
                ) : isDefaultHomeFeed ? (
                  products.length === 0 ? (
                    <div className="rounded-2xl border border-brand-border bg-brand-surface p-8 text-center space-y-3">
                      <p className="font-extrabold text-brand-white text-sm">
                        {apiSource === 'fallback'
                          ? 'تعذر الاتصال بقاعدة البيانات حالياً'
                          : 'لا توجد منتجات متاحة حالياً'}
                      </p>
                      <button
                        type="button"
                        onClick={loadStorefrontData}
                        className="px-4 py-2 rounded-xl text-xs font-black brand-cta-gradient inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{apiSource === 'fallback' ? 'إعادة المحاولة' : 'تحديث'}</span>
                      </button>
                    </div>
                  ) : (
                  <>
                    {/* Showcase 0: Promotional Bundles / Combo Packs */}
                    {Array.isArray(storeConfig.bundles) && storeConfig.bundles.length > 0 && (
                      <section aria-label="عروض التوفير المجمّعة" className="space-y-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-1.5 h-4 rounded-full inline-block bg-brand-primary"
                            aria-hidden="true"
                          />
                          <h2 className="text-sm font-black text-brand-white">
                            🎁 عروض التوفير المجمّعة (الباكدجات)
                          </h2>
                        </div>
                        <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
                          {storeConfig.bundles.map((bundle) => {
                            const regularTotal =
                              bundle.regularTotal ??
                              bundle.items.reduce(
                                (s, it) => s + Number(it.retailPrice || 0) * it.quantity,
                                0
                              );
                            const savings = Math.max(0, regularTotal - bundle.bundlePrice);
                            return (
                              <div
                                key={bundle.id}
                                className="min-w-[260px] max-w-[290px] shrink-0 rounded-2xl bg-brand-surface border border-brand-primary/40 p-3.5 shadow-sm flex flex-col justify-between gap-2.5"
                              >
                                <div className="space-y-1.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <h3 className="text-xs font-black text-brand-white leading-snug">
                                      {bundle.title}
                                    </h3>
                                    {savings > 0 && (
                                      <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        وفّر {savings.toFixed(0)} ج.م
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap gap-1">
                                    {bundle.items.map((it) => (
                                      <span
                                        key={it.productId}
                                        className="px-2 py-0.5 rounded-lg bg-brand-black border border-brand-border text-[10px] font-bold text-brand-muted"
                                      >
                                        {it.quantity}× {it.productName || 'صنف'}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                                <div className="flex items-center justify-between gap-2 pt-2 border-t border-brand-border">
                                  <div>
                                    <div className="text-sm font-black text-brand-highlight">
                                      {bundle.bundlePrice.toFixed(2)} ج.م
                                    </div>
                                    {regularTotal > bundle.bundlePrice && (
                                      <div className="text-[10px] text-brand-muted line-through">
                                        {regularTotal.toFixed(2)} ج.م
                                      </div>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleAddBundleToCart(bundle)}
                                    className="px-3 py-1.5 rounded-xl brand-cta-gradient text-[11px] font-black"
                                  >
                                    أضف العرض للسلة
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    {/* Showcase 1: "عروض هذا الأسبوع" (2 rows × 2 cols = 4 cards) */}
                    {weeklyOffersProducts.length > 0 && (
                      <section aria-label="عروض هذا الأسبوع" className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-1.5 h-4 rounded-full inline-block bg-brand-primary"
                              aria-hidden="true"
                            />
                            <h2 className="text-sm font-black text-brand-white">
                              🔥 عروض هذا الأسبوع
                            </h2>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold border brand-soft-badge">
                              {weeklyOffersProducts.length} عروض
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => navigateStorefront({ tab: 'offers' })}
                            className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-brand-highlight hover:underline"
                          >
                            <span>عرض الكل</span>
                            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          {weeklyOffersProducts.map((product) => (
                            <ProductCard
                              key={product.id}
                              product={product}
                              quantityInCart={cartQuantityMap.get(product.id) || 0}
                              onAdd={handleAddToCart}
                              onUpdateQuantity={handleUpdateQuantity}
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {/* Showcase 2: Progressive Below-the-Fold Category Horizontal Rows */}
                    {categoryProductRows
                      .slice(0, visibleRowCount)
                      .map((row, rowIdx) => (
                        <section
                          key={row.id}
                          aria-label={row.name}
                          className={
                            rowIdx >= 1
                              ? 'space-y-2.5 category-row-deferred'
                              : 'space-y-2.5'
                          }
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-base shrink-0" aria-hidden="true">
                                {row.emoji}
                              </span>
                              <h2 className="text-sm font-black text-brand-white truncate">
                                {row.name}
                              </h2>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold border brand-soft-badge shrink-0">
                                {row.products.length} صنف
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigateStorefront({
                                  tab: 'home',
                                  onlyOffers: false,
                                  category: row.name,
                                  clearSearch: true,
                                });
                                if (typeof document !== 'undefined') {
                                  document
                                    .getElementById('products-grid-section')
                                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                }
                              }}
                              className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-brand-highlight hover:underline shrink-0"
                            >
                              <span>عرض الكل</span>
                              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <div className="flex gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
                            {row.products.slice(0, ROW_PRODUCT_LIMIT).map((product) => (
                              <div
                                key={product.id}
                                className="w-[168px] shrink-0 snap-start"
                              >
                                <ProductCard
                                  product={product}
                                  quantityInCart={cartQuantityMap.get(product.id) || 0}
                                  onAdd={handleAddToCart}
                                  onUpdateQuantity={handleUpdateQuantity}
                                />
                              </div>
                            ))}

                            {row.products.length > ROW_PRODUCT_LIMIT && (
                              <button
                                type="button"
                                onClick={() => {
                                  navigateStorefront({
                                    tab: 'home',
                                    onlyOffers: false,
                                    category: row.name,
                                    clearSearch: true,
                                  });
                                  if (typeof document !== 'undefined') {
                                    document
                                      .getElementById('products-grid-section')
                                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                  }
                                }}
                                className="w-[130px] shrink-0 snap-start rounded-2xl border border-brand-primary/50 bg-brand-surface hover:border-brand-primary p-3 flex flex-col items-center justify-center gap-2 text-center transition-colors"
                              >
                                <span className="w-10 h-10 rounded-full bg-brand-primary/20 text-brand-highlight flex items-center justify-center">
                                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                                </span>
                                <span className="text-xs font-black text-brand-highlight">
                                  عرض الكل
                                </span>
                                <span className="text-[10px] font-bold text-brand-muted">
                                  +{row.products.length - ROW_PRODUCT_LIMIT} صنف آخر
                                </span>
                              </button>
                            )}
                          </div>
                        </section>
                      ))}

                    {/* Sentinel + Fallback Button to Load Remaining Category Rows */}
                    {visibleRowCount < categoryProductRows.length && (
                      <div ref={loadMoreTriggerRef} className="py-2 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            setVisibleRowCount((c) =>
                              Math.min(categoryProductRows.length, c + 4)
                            )
                          }
                          className="px-4 py-2 rounded-xl border border-brand-border bg-brand-surface text-xs font-extrabold text-brand-highlight hover:border-brand-primary transition-colors"
                        >
                          عرض المزيد من الأقسام ({categoryProductRows.length - visibleRowCount})
                        </button>
                      </div>
                    )}
                  </>
                  )
                ) : (
                  <>
                    {/* Filtered View Header (Search / Category / Offers) */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-1.5 h-4 rounded-full inline-block bg-brand-primary"
                          aria-hidden="true"
                        />
                        <h2 className="text-sm font-black text-brand-white">
                          {onlyOffersFilter
                            ? '🔥 العروض والتخفيضات'
                            : selectedCategory === 'الكل'
                              ? 'نتائج البحث'
                              : selectedCategory}
                        </h2>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border brand-soft-badge">
                          {homeFilteredProducts.length} صنف
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          navigateStorefront({
                            tab: 'home',
                            onlyOffers: false,
                            category: 'الكل',
                            clearSearch: true,
                          });
                        }}
                        className="text-[11px] font-extrabold px-2.5 py-1 rounded-lg border border-brand-primary bg-brand-surface text-brand-highlight"
                      >
                        العودة للرئيسية
                      </button>
                    </div>

                    {homeFilteredProducts.length === 0 ? (
                      <div className="rounded-2xl border border-brand-border bg-brand-surface p-8 text-center space-y-3">
                        <p className="font-extrabold text-brand-white text-sm">
                          لا توجد أصناف مطابقة للبحث
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            navigateStorefront({
                              tab: 'home',
                              onlyOffers: false,
                              category: 'الكل',
                              clearSearch: true,
                            });
                          }}
                          className="px-4 py-2 rounded-xl text-xs font-black brand-cta-gradient"
                        >
                          العودة للرئيسية
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        {homeFilteredProducts.map((product) => (
                          <ProductCard
                            key={product.id}
                            product={product}
                            quantityInCart={cartQuantityMap.get(product.id) || 0}
                            onAdd={handleAddToCart}
                            onUpdateQuantity={handleUpdateQuantity}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          )}

          {/* TAB 2: العروض (Offers) */}
          {activeTab === 'offers' && (
            <div className="space-y-4">
              <div className="rounded-2xl brand-cta-gradient p-4 flex items-center justify-between">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-brand-on-primary text-[10px] font-extrabold">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    تخفيضات حصرية يومية
                  </span>
                  <h2 className="text-base font-black">
                    عروض وتخفيضات وفرة ماركت 🔥
                  </h2>
                  <p className="text-xs opacity-90">
                    وفّر حتى 20% على السلع الأساسية والألبان اليوم
                  </p>
                </div>
                <Flame className="w-10 h-10 shrink-0" aria-hidden="true" />
              </div>

              {discountedProducts.length === 0 ? (
                <div className="rounded-2xl border border-brand-border bg-brand-surface p-8 text-center">
                  <p className="font-bold text-sm text-brand-muted">
                    لا توجد عروض مطابقة لبحثك حالياً
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {discountedProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      quantityInCart={cartQuantityMap.get(product.id) || 0}
                      onAdd={handleAddToCart}
                      onUpdateQuantity={handleUpdateQuantity}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: طلباتي (My Orders) */}
          {activeTab === 'orders' && (
            <OrdersTabView
              recentLocalOrders={recentOrders}
              savedPhone={savedPhone}
              onSelectOrder={(ord) => setConfirmedOrder(ord)}
              onGoShopping={() =>
                navigateStorefront({
                  tab: 'home',
                  category: 'الكل',
                  onlyOffers: false,
                })
              }
            />
          )}

          {/* TAB 4: محفظتي (Wallet & Loyalty) */}
          {activeTab === 'wallet' && (
            <WalletPointsTabView
              savedPhone={savedPhone}
              onPhoneVerified={handlePhoneChange}
            />
          )}

          {/* Live Footer from CMS */}
          {storeConfig.footerText && (
            <footer className="pt-4 pb-2 text-center text-[11px] text-brand-muted border-t border-brand-border/60">
              <p>{storeConfig.footerText}</p>
              {storeConfig.openingHours && (
                <p className="text-[10px] opacity-75 mt-0.5">
                  {storeConfig.openingHours}
                </p>
              )}
            </footer>
          )}
        </main>

        {/* Floating WhatsApp Support Button */}
        {storeConfig.whatsappNumber && (
          <a
            href={`https://wa.me/${storeConfig.whatsappNumber.replace(/[^0-9]/g, '')}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="تواصل معنا عبر واتساب"
            className={`fixed left-4 z-30 w-11 h-11 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white shadow-xl flex items-center justify-center transition ${
              totalItemsInCart > 0 ? 'bottom-[132px]' : 'bottom-[74px]'
            }`}
          >
            <MessageCircle className="w-5 h-5" aria-hidden="true" />
          </a>
        )}

        {/* F. Floating Cart Drawer Peek */}
        {totalItemsInCart > 0 && !isCheckoutOpen && (
          <div className="fixed bottom-[64px] inset-x-0 z-30 max-w-md mx-auto px-3 pb-2 pointer-events-none">
            <button
              type="button"
              onClick={handleOpenCheckout}
              className="animate-spring-up pointer-events-auto w-full min-h-[52px] px-4 py-2.5 rounded-2xl active:scale-[0.99] border border-brand-primary/40 shadow-lg brand-cta-gradient flex items-center justify-between transition-all"
            >
              <div className="flex items-center gap-2 text-xs font-extrabold">
                <span className="px-2.5 py-1 rounded-xl font-black bg-white/20 text-brand-on-primary">
                  {totalItemsInCart} أصناف
                </span>
                <span className="opacity-70">|</span>
                <span>
                  إجمالي:{' '}
                  <strong className="text-sm font-black">
                    {cartSubtotal.toFixed(2)} ج.م
                  </strong>
                </span>
              </div>

              <div className="flex items-center gap-1 font-black text-xs px-3 py-1.5 rounded-xl bg-white text-[#111827] shadow-xs">
                <span>إتمام الطلب</span>
                <ChevronLeft
                  className="w-4 h-4 text-brand-highlight"
                  aria-hidden="true"
                />
              </div>
            </button>
          </div>
        )}

        {/* G. Native Bottom Dock Navigation (4 Fixed Tabs) */}
        <nav
          aria-label="التنقل الرئيسي للتطبيق"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.96)',
            borderTopColor: 'var(--brand-border)',
          }}
          className="fixed bottom-0 inset-x-0 z-40 max-w-md mx-auto backdrop-blur-md border-t px-2 py-1.5 grid grid-cols-4 gap-1 shadow-[0_-4px_20px_rgba(15,23,42,0.08)]"
        >
          {[
            {
              id: 'home' as MobileNavTab,
              label: 'الرئيسية',
              icon: Home,
            },
            {
              id: 'offers' as MobileNavTab,
              label: 'العروض',
              icon: Flame,
              badge: discountedProducts.length,
            },
            {
              id: 'orders' as MobileNavTab,
              label: 'طلباتي',
              icon: Package,
              badge: recentOrders.length > 0 ? recentOrders.length : undefined,
            },
            {
              id: 'wallet' as MobileNavTab,
              label: 'محفظتي',
              icon: Wallet,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  navigateStorefront({
                    tab: tab.id,
                    ...(tab.id === 'home'
                      ? { category: 'الكل', onlyOffers: false }
                      : {}),
                  })
                }
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 font-extrabold transition-colors ${
                  isActive
                    ? 'brand-soft-badge'
                    : 'text-brand-muted border-transparent hover:text-brand-white'
                }`}
              >
                <div className="relative">
                  <Icon
                    className={`w-5 h-5 ${
                      isActive
                        ? 'stroke-[2.5] text-brand-highlight'
                        : 'stroke-[2] text-brand-muted'
                    }`}
                    aria-hidden="true"
                  />
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-black bg-brand-primary text-brand-on-primary flex items-center justify-center">
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] leading-tight">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* 4. One-Handed Quick Checkout Sheet (Bottom Modal) */}
        <CartDrawer
          isOpen={isCheckoutOpen}
          onClose={handleCloseCheckout}
          cart={cart}
          activeBundles={storeConfig.bundles || []}
          deliveryFee={effectiveDeliveryFee}
          deliveryZoneId={activeDeliveryZone?.id}
          minOrderAmount={storeConfig.minOrderAmount ?? 0}
          freeDeliveryThreshold={storeConfig.freeDeliveryThreshold ?? 0}
          pickupEnabled={storeConfig.pickupEnabled !== false}
          pickupEta={storeConfig.pickupEta || '15 - 20 دقيقة'}
          storePickupAddress={
            storeConfig.storePickupAddress || 'الفرع الرئيسي — وفرة ماركت'
          }
          fulfillmentType={fulfillmentType}
          onFulfillmentTypeChange={setFulfillmentType}
          onUpdateQuantity={handleUpdateQuantity}
          onEditWeightItem={(prod) => setWeightModalProduct(prod)}
          onRemoveItem={handleRemoveFromCart}
          onClearCart={handleClearCart}
          onOrderConfirmed={handleOrderConfirmed}
          savedPhone={savedPhone}
          onPhoneChange={handlePhoneChange}
        />

        {/* Weight-by-Money Calculator Popup */}
        <WeightProductModal
          product={weightModalProduct}
          currentQuantityKg={
            weightModalProduct
              ? cartQuantityMap.get(weightModalProduct.id) || 0
              : 0
          }
          onClose={() => setWeightModalProduct(null)}
          onConfirm={handleConfirmWeightCart}
          onRemove={handleRemoveFromCart}
        />

        {/* Order Confirmation Screen (#ORD-XXXX) */}
        <OrderConfirmationModal
          order={confirmedOrder}
          onClose={() => setConfirmedOrder(null)}
        />
      </div>
    </div>
  );
}
