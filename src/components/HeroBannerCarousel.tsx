'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, Sparkles } from 'lucide-react';
import { HeroPromoBanner } from '@/types/storefront';
import { isDirectOptimizedImageUrl } from '@/lib/api';

interface HeroBannerCarouselProps {
  banners: HeroPromoBanner[];
  onBannerAction: (banner: HeroPromoBanner) => void;
}

export function HeroBannerCarousel({
  banners,
  onBannerAction,
}: HeroBannerCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [fallbackMap, setFallbackMap] = useState<Record<string, boolean>>({});

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(Math.abs(el.scrollLeft) / (el.clientWidth * 0.88));
    setActiveIndex(Math.min(banners.length - 1, Math.max(0, idx)));
  };

  return (
    <section aria-label="عروض وفرة ماركت" className="space-y-2">
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth pb-1"
      >
        {banners.map((banner, idx) => {
          const primaryUrl = banner.imageUrl;
          const backupUrl =
            banner.fallbackImageUrl ||
            'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=80';
          const effectiveImgSrc =
            !primaryUrl ||
            primaryUrl.includes('pub-alamir-media.r2.dev') ||
            fallbackMap[primaryUrl]
              ? backupUrl
              : primaryUrl;

          const isLcpBanner = idx === 0;
          const isDirectOptimized = isDirectOptimizedImageUrl(effectiveImgSrc);

          return (
            <div
              key={banner.id}
              onClick={() => onBannerAction(banner)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onBannerAction(banner);
                }
              }}
              className="snap-center shrink-0 w-[92%] aspect-video rounded-2xl bg-white text-[#111827] shadow-md relative overflow-hidden flex flex-col justify-between p-4 cursor-pointer border border-brand-border group"
            >
              {/* Cloudflare R2 / Fallback 16:9 Banner Image */}
              <Image
                key={effectiveImgSrc}
                src={effectiveImgSrc}
                alt={banner.title}
                fill
                sizes="(max-width: 448px) 92vw, 412px"
                quality={78}
                priority={isLcpBanner}
                loading={isLcpBanner ? undefined : 'lazy'}
                fetchPriority={isLcpBanner ? 'high' : 'low'}
                unoptimized={isDirectOptimized}
                onError={() => {
                  if (primaryUrl && !fallbackMap[primaryUrl]) {
                    setFallbackMap((prev) => ({ ...prev, [primaryUrl]: true }));
                  }
                }}
                className="object-cover opacity-90 group-hover:scale-105 transition-transform duration-500"
              />

              {/* Dynamic theme-aware light readability scrim overlay */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(270deg, rgba(255,255,255,0.96) 0%, rgba(255,255,255,0.86) 54%, rgba(255,255,255,0.16) 100%)',
                }}
                aria-hidden="true"
              />

              <div className="space-y-1.5 relative z-10 max-w-[78%]">
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-black shadow-sm brand-cta-gradient">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  {banner.badge}
                </span>
                <h2 className="text-base sm:text-lg font-black leading-snug text-[#111827]">
                  {banner.title}
                </h2>
                <p className="text-xs font-semibold text-[#374151] leading-relaxed line-clamp-2">
                  {banner.subtitle}
                </p>
              </div>

              <div className="pt-2 relative z-10 flex items-center justify-between">
                <span className="px-3.5 py-1.5 rounded-xl text-xs font-black inline-flex items-center gap-1.5 transition-transform group-hover:scale-105 brand-cta-gradient">
                  <span>{banner.ctaLabel}</span>
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Carousel Snap Dots */}
      <div
        className="flex items-center justify-center gap-1.5"
        aria-hidden="true"
      >
        {banners.map((b, idx) => (
          <span
            key={b.id}
            className={`h-1.5 rounded-full transition-all duration-200 ${
              idx === activeIndex
                ? 'w-6 bg-brand-primary'
                : 'w-2 bg-brand-border'
            }`}
          />
        ))}
      </div>
    </section>
  );
}
