import type { StorefrontBundleOffer } from '@/lib/bundles';
export type { StorefrontBundleOffer, StorefrontBundleItem } from '@/lib/bundles';

export type MobileNavTab = 'home' | 'offers' | 'orders' | 'wallet';

export type FulfillmentType = 'DELIVERY' | 'PICKUP';

export type OnlineOrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface OrderStatusLogEntry {
  id: string;
  status: OnlineOrderStatus;
  statusLabel: string;
  note: string | null;
  updatedBy: string | null;
  createdAt: string;
}

export interface StorefrontProduct {
  id: string;
  barcode: string;
  name: string;
  brand?: string | null;
  category: string;
  description?: string | null;
  weightUnit?: string | null;
  minWeightOrderAmount?: number;
  retailPrice: number;
  originalPrice?: number | null;
  discountPercent?: number;
  isOffer?: boolean;
  offerBadge?: string | null;
  imageUrls?: string | null;
  imageCandidates?: string[];
  imageSource?: 'r2_index' | 'db_url' | 'r2_convention' | 'none';
  minStockAlert: number;
  availableStock: number;
  availableQuantity: number;
  inStock: boolean;
}

export interface HeroPromoBanner {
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
}

export interface FeaturedCategoryChip {
  id: string;
  name: string;
  label: string;
  emoji: string;
  count?: number;
  isOffersChip?: boolean;
  isVisible?: boolean;
}

export interface DeliveryZoneOption {
  id: string;
  name: string;
  fee: number;
  eta: string;
  isActive: boolean;
}

export interface StorefrontConfigData {
  storeName: string;
  tagline?: string;
  isOpen: boolean;
  storeStatus: 'OPEN' | 'CLOSED';
  openingHours: string;
  deliveryFee: number;
  freeDeliveryThreshold?: number;
  minOrderAmount?: number;
  currency: string;
  deliveryEta: string;
  pickupEnabled?: boolean;
  pickupEta?: string;
  storePickupAddress?: string;
  announcementEnabled?: boolean;
  announcementText?: string;
  whatsappNumber?: string;
  supportPhone?: string;
  logoUrl?: string;
  theme?: {
    primary: string;
    secondary: string;
    accent: string;
  };
  r2PublicBaseUrl?: string;
  banners: HeroPromoBanner[];
  deliveryZones?: DeliveryZoneOption[];
  featuredCategories: FeaturedCategoryChip[];
  paymentMethods?: { cash: boolean; wallet: boolean; card: boolean };
  footerText?: string;
  bundles?: StorefrontBundleOffer[];
}

export interface CartItem {
  product: StorefrontProduct;
  quantity: number;
}

export interface LoyaltySettings {
  id: string;
  isEnabled: boolean;
  spendAmountPerPoint: number;
  redemptionPointsBlock: number;
  redemptionDiscountAmount: number;
  minPointsToRedeem: number;
  maxDiscountCapPercent: number;
}

export interface LoyaltyTransactionEntry {
  id: string;
  type: 'EARN' | 'REDEEM' | 'ADJUST';
  points: number;
  amountValue: number;
  description: string | null;
  createdAt: string;
}

export interface WalletTransactionEntry {
  id: string;
  amount: number;
  balanceAfter: number;
  type: 'CHANGE_DEPOSIT' | 'PURCHASE_PAYMENT' | 'REFUND_CREDIT';
  description: string | null;
  createdAt: string;
}

export interface PublicCustomerRecord {
  id: string;
  customerCode: string | number;
  numericCustomerCode?: number;
  formattedCode: string;
  name: string | null;
  displayName: string;
  phone: string;
  pointsBalance: number;
  totalPointsBalance: number;
  walletBalance: number;
  loyaltyTransactions?: LoyaltyTransactionEntry[];
  walletTransactions?: WalletTransactionEntry[];
}

export interface CustomerLookupResponse {
  success: boolean;
  found: boolean;
  loyaltySettings: LoyaltySettings;
  data: PublicCustomerRecord | null;
  source?: 'live' | 'fallback';
}

export interface CreatePublicOrderPayload {
  customerPhone: string;
  customerName?: string;
  fulfillmentType?: FulfillmentType;
  deliveryAddress?: string;
  deliveryNotes?: string;
  deliveryZoneId?: string;
  paymentMethod?: 'CASH' | 'WALLET' | 'CARD';
  redeemPoints?: boolean | number;
  useWallet?: boolean;
  walletAmountUsed?: number;
  items: Array<{
    productId: string;
    quantity: number;
  }>;
}

export interface ConfirmedOrderItem {
  id: string;
  productId: string;
  productName: string;
  barcode?: string;
  weightUnit?: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface ConfirmedOrderSummary {
  id: string;
  orderNumber: string;
  orderSource?: 'POS' | 'ONLINE';
  fulfillmentType?: FulfillmentType;
  orderStatus?: OnlineOrderStatus;
  orderStatusLabel?: string;
  statusUpdatedAt?: string;
  statusHistory?: OrderStatusLogEntry[];
  assignedDriver?: string | null;
  customerId: string | null;
  customerCode: number | null;
  customerFormattedCode: string | null;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryNotes: string | null;
  estimatedDelivery: string;
  subtotal: number;
  discountFromPoints: number;
  walletAmountUsed: number;
  deliveryFee: number;
  totalAmount: number;
  paidAmount?: number;
  cashDueOnDelivery: number;
  pointsEarned: number;
  pointsRedeemed: number;
  customerPointsBalance: number | null;
  customerWalletBalance: number | null;
  currency: string;
  paymentMethod: 'CASH' | 'WALLET' | 'CARD';
  isReturned?: boolean;
  createdAt: string;
  items: ConfirmedOrderItem[];
}
