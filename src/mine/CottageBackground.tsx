import React from 'react';

export interface CottageBackgroundProps {
  open: boolean;
}

/**
 * 第 1 階段「架構驗證與圖層測試」：2D 愛的小屋背景圖層原型
 * 展開時顯示於桌寵底層（z-10），保留前景立繪、聊天框、選單與拖曳角；
 * 收起時卸載（回傳 null），恢復原本的透明桌面與 data-passthrough 穿透行為。
 */
export const CottageBackground: React.FC<CottageBackgroundProps> = ({ open }) => {
  if (!open) return null;

  return (
    <div
      data-testid="cottage-background"
      data-cottage-open="true"
      aria-label="愛的小屋背景"
      className="absolute inset-0 z-10 pointer-events-auto select-none bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 sm:p-6"
    >
      <div className="mb-2 px-3 py-1 rounded-full bg-purple-950/80 border border-purple-400/40 text-[11px] text-purple-200 shadow">
        愛的小屋 · 圖層預覽（第 1 階段原型）
      </div>

      <svg
        viewBox="0 0 800 500"
        className="w-full h-full max-w-4xl max-h-[82vh] drop-shadow-[0_12px_32px_rgba(15,23,42,0.7)]"
        aria-label="2D 小屋格局"
      >
        <defs>
          <linearGradient id="cottage-roof" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6d28d9" />
            <stop offset="100%" stopColor="#4c1d95" />
          </linearGradient>
          <linearGradient id="cottage-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2a2238" />
            <stop offset="100%" stopColor="#1e1b2e" />
          </linearGradient>
        </defs>

        {/* 小屋主體外框 */}
        <rect
          x="32"
          y="36"
          width="736"
          height="432"
          rx="18"
          fill="url(#cottage-wall)"
          stroke="#c084fc"
          strokeWidth="3"
        />
        <rect x="32" y="36" width="736" height="20" rx="10" fill="url(#cottage-roof)" opacity="0.85" />

        {/* 上層左：臥室 */}
        <g>
          <rect x="56" y="72" width="218" height="176" rx="10" fill="#3b2f52" stroke="#a78bfa" strokeOpacity="0.45" />
          <text x="165" y="102" textAnchor="middle" fill="#f3e8ff" fontSize="18" fontWeight="600">
            臥室
          </text>
          <rect x="82" y="138" width="110" height="58" rx="8" fill="#5b4682" stroke="#ddd6fe" strokeOpacity="0.4" />
          <rect x="88" y="146" width="32" height="22" rx="4" fill="#e9d5ff" opacity="0.85" />
          <text x="165" y="226" textAnchor="middle" fill="#d8b4fe" fontSize="12">
            錢包 · 休息區（預留）
          </text>
        </g>

        {/* 上層中：浴室 */}
        <g>
          <rect x="292" y="72" width="216" height="176" rx="10" fill="#233b52" stroke="#7dd3fc" strokeOpacity="0.45" />
          <text x="400" y="102" textAnchor="middle" fill="#e0f2fe" fontSize="18" fontWeight="600">
            浴室
          </text>
          <rect x="320" y="148" width="116" height="44" rx="16" fill="#38bdf8" fillOpacity="0.22" stroke="#7dd3fc" />
          <circle cx="464" cy="158" r="14" fill="#93c5fd" fillOpacity="0.35" stroke="#bae6fd" />
          <text x="400" y="226" textAnchor="middle" fill="#bae6fd" fontSize="12">
            吹風機 · 浴缸（預留）
          </text>
        </g>

        {/* 上層右：書房 */}
        <g>
          <rect x="526" y="72" width="218" height="176" rx="10" fill="#3a3128" stroke="#fcd34d" strokeOpacity="0.45" />
          <text x="635" y="102" textAnchor="middle" fill="#fef3c7" fontSize="18" fontWeight="600">
            書房
          </text>
          <rect x="562" y="144" width="146" height="44" rx="6" fill="#785a3c" stroke="#fde68a" strokeOpacity="0.45" />
          <rect x="612" y="120" width="46" height="24" rx="3" fill="#1e293b" stroke="#94a3b8" />
          <text x="635" y="226" textAnchor="middle" fill="#fde68a" fontSize="12">
            書桌 · 電腦（預留）
          </text>
        </g>

        {/* 下層：曬衣間與起居室 */}
        <g>
          <rect x="56" y="268" width="688" height="176" rx="10" fill="#253b36" stroke="#6ee7b7" strokeOpacity="0.45" />
          <text x="400" y="300" textAnchor="middle" fill="#d1fae5" fontSize="18" fontWeight="600">
            曬衣間與起居室
          </text>
          {/* 洗衣機示意 */}
          <rect x="92" y="330" width="76" height="84" rx="8" fill="#334155" stroke="#cbd5e1" strokeOpacity="0.6" />
          <circle cx="130" cy="378" r="22" fill="#0f172a" stroke="#94a3b8" strokeWidth="2" />
          {/* 晾衣桿示意 */}
          <line x1="230" y1="336" x2="430" y2="336" stroke="#a7f3d0" strokeWidth="3" strokeLinecap="round" />
          <rect x="260" y="338" width="32" height="40" rx="4" fill="#f9a8d4" fillOpacity="0.65" />
          <rect x="320" y="338" width="32" height="44" rx="4" fill="#c4b5fd" fillOpacity="0.65" />
          <text x="400" y="426" textAnchor="middle" fill="#a7f3d0" fontSize="12">
            洗衣機 · 曬衣區 · 西雅互動活動空間（第 2～3 階段實作）
          </text>
        </g>
      </svg>
    </div>
  );
};
