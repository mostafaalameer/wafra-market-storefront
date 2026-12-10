'use client';

import React, { useEffect, useState } from 'react';
import {
  Wallet,
  Award,
  Search,
  Sparkles,
  CheckCircle2,
  RefreshCw,
  ArrowUpRight,
  Gift,
} from 'lucide-react';
import {
  LoyaltySettings,
  PublicCustomerRecord,
} from '@/types/storefront';
import {
  DEFAULT_LOYALTY_SETTINGS,
  lookupPublicCustomer,
} from '@/lib/api';

interface WalletPointsTabViewProps {
  savedPhone: string;
  onPhoneVerified: (phone: string) => void;
}

export function WalletPointsTabView({
  savedPhone,
  onPhoneVerified,
}: WalletPointsTabViewProps) {
  const [phoneInput, setPhoneInput] = useState(savedPhone || '01000000001');
  const [loading, setLoading] = useState(false);
  const [customer, setCustomer] = useState<PublicCustomerRecord | null>(null);
  const [settings, setSettings] = useState<LoyaltySettings>(
    DEFAULT_LOYALTY_SETTINGS
  );
  const [searchedOnce, setSearchedOnce] = useState(false);

  const handleLookup = async (phoneToCheck: string) => {
    const clean = phoneToCheck.trim();
    if (clean.length < 4) return;
    setLoading(true);
    setSearchedOnce(true);
    try {
      const res = await lookupPublicCustomer(clean);
      setSettings(res.loyaltySettings || DEFAULT_LOYALTY_SETTINGS);
      if (res.found && res.data) {
        setCustomer(res.data);
        onPhoneVerified(clean);
      } else {
        setCustomer(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initial = savedPhone && savedPhone.length >= 8 ? savedPhone : '01000000001';
    setPhoneInput(initial);
    handleLookup(initial);
  }, [savedPhone]);

  const pointsEgpValue = customer
    ? Number(
        (
          (customer.pointsBalance * settings.redemptionDiscountAmount) /
          (settings.redemptionPointsBlock || 100)
        ).toFixed(2)
      )
    : 0;

  return (
    <div className="space-y-4">
      {/* Phone Lookup Card */}
      <div className="bg-brand-surface rounded-2xl border border-brand-border p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-black text-brand-white">
              محفظة الفكة ونقاط الولاء
            </h2>
            <p className="text-xs text-brand-muted">
              استعلم عن رصيدك المسجل في كاشير وفرة ماركت برقم موبايلك
            </p>
          </div>
          <Wallet className="w-6 h-6 text-brand-orange" aria-hidden="true" />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLookup(phoneInput);
          }}
          className="flex gap-2"
        >
          <input
            type="tel"
            inputMode="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="أدخل رقم الموبايل (010xxxxxxxx)"
            aria-label="رقم الموبايل للاستعلام عن النقاط والمحفظة"
            className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-brand-border bg-brand-black text-sm font-bold text-brand-white placeholder:text-brand-muted"
          />
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] px-4 py-2 rounded-xl brand-cta-gradient font-extrabold text-xs flex items-center gap-1.5 shrink-0"
          >
            {loading ? (
              <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="w-4 h-4" aria-hidden="true" />
            )}
            <span>استعلام</span>
          </button>
        </form>

        {/* Quick Demo Customer Pills */}
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
          <span className="text-[10px] text-brand-muted font-bold">أرقام للتجربة:</span>
          {[
            { label: 'محمد علي (01000000001)', phone: '01000000001' },
            { label: 'سارة محمود (01000000002)', phone: '01000000002' },
          ].map((demo) => (
            <button
              key={demo.phone}
              type="button"
              onClick={() => {
                setPhoneInput(demo.phone);
                handleLookup(demo.phone);
              }}
              className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-brand-black border border-brand-border hover:border-brand-orange text-brand-muted hover:text-brand-tangerine transition-colors"
            >
              {demo.label}
            </button>
          ))}
        </div>
      </div>

      {/* Digital Loyalty & Wallet Card */}
      {customer ? (
        <div className="space-y-3">
          <div className="rounded-3xl brand-card-surface border border-brand-primary/40 text-brand-white p-5 shadow-lg space-y-4 relative overflow-hidden">
            <div className="flex items-center justify-between">
              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full brand-soft-badge border text-[10px] font-extrabold">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  بطاقة عميل وفرة ماركت
                </span>
                <h3 className="text-lg font-black mt-1">{customer.displayName}</h3>
                <p className="text-xs text-brand-tangerine font-mono">{customer.phone}</p>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-white/90 border border-brand-primary/30 text-center shadow-2xs">
                <span className="block text-[9px] text-brand-muted">كود العميل</span>
                <span className="font-mono text-sm font-black text-brand-tangerine">
                  {customer.formattedCode}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3.5 rounded-2xl bg-white border border-brand-border shadow-2xs space-y-1">
                <div className="flex items-center justify-between text-xs text-brand-muted">
                  <span>محفظة الفكة</span>
                  <Wallet className="w-4 h-4 text-brand-orange" aria-hidden="true" />
                </div>
                <div className="text-xl font-black text-brand-white">
                  {customer.walletBalance.toFixed(2)}{' '}
                  <span className="text-xs font-bold">ج.م</span>
                </div>
                <p className="text-[10px] text-brand-tangerine font-semibold">
                  متاح للخصم الفوري عند الدفع
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-white border border-brand-border shadow-2xs space-y-1">
                <div className="flex items-center justify-between text-xs text-brand-muted">
                  <span>نقاط الولاء</span>
                  <Award className="w-4 h-4 text-brand-amber" aria-hidden="true" />
                </div>
                <div className="text-xl font-black text-brand-white">
                  {customer.pointsBalance}{' '}
                  <span className="text-xs font-bold">نقطة</span>
                </div>
                <p className="text-[10px] text-brand-tangerine font-semibold">
                  تعادل {pointsEgpValue.toFixed(2)} ج.م خصم
                </p>
              </div>
            </div>
          </div>

          {/* Loyalty Rules Info Box */}
          <div className="bg-brand-surface rounded-2xl border border-brand-border p-4 space-y-2.5 text-xs">
            <h4 className="font-extrabold text-brand-white flex items-center gap-1.5">
              <Gift className="w-4 h-4 text-brand-orange" aria-hidden="true" />
              <span>كيف تستفيد من نقاطك ومحفظة الفكة؟</span>
            </h4>
            <ul className="space-y-1.5 text-brand-muted">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-brand-orange shrink-0" aria-hidden="true" />
                <span>
                  تكسب <strong className="text-brand-white">1 نقطة</strong> تلقائياً مقابل كل{' '}
                  <strong className="text-brand-white">{settings.spendAmountPerPoint} ج.م</strong> مشتريات في الفرع أو أونلاين.
                </span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-brand-orange shrink-0" aria-hidden="true" />
                <span>
                  كل <strong className="text-brand-white">{settings.redemptionPointsBlock} نقطة</strong> تمنحك خصماً فورياً بقيمة{' '}
                  <strong className="text-brand-white">{settings.redemptionDiscountAmount} ج.م</strong> (الحد الأدنى للاستبدال{' '}
                  {settings.minPointsToRedeem} نقطة).
                </span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-brand-orange shrink-0" aria-hidden="true" />
                <span>
                  باقي الفكة المحفوظ في الكاشير يظهر في <strong className="text-brand-white">محفظة الفكة</strong> ويمكنك السداد به بضغطة واحدة.
                </span>
              </li>
            </ul>
          </div>
        </div>
      ) : (
        searchedOnce && (
          <div className="bg-brand-surface rounded-2xl border border-brand-border p-6 text-center space-y-2">
            <p className="font-bold text-brand-white text-sm">
              هذا الرقم غير مسجل بعد في برنامج الولاء
            </p>
            <p className="text-xs text-brand-muted">
              بمجرد إتمام أول طلب لك بهذا الرقم، سيتم إنشاء حساب ولاء ومحفظة فكة لك تلقائياً!
            </p>
          </div>
        )
      )}
    </div>
  );
}

