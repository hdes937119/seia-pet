import React, { useState } from 'react';

export type CottageRoomId = 'bedroom' | 'bathroom' | 'study' | 'laundry';
export type CottageObjectId = 'wallet' | 'hairdryer' | 'desk' | 'washer' | 'clothesline';

export interface CottageObjectInfo {
  id: CottageObjectId;
  label: string;
  roomId: CottageRoomId;
  roomLabel: string;
  hint: string;
  seiaLine: string;
}

export interface CottageBackgroundProps {
  open: boolean;
  activeObjectId?: CottageObjectId | null;
  onObjectInteract?: (obj: CottageObjectInfo) => void;
}

export const COTTAGE_OBJECTS: Record<CottageObjectId, CottageObjectInfo> = {
  wallet: {
    id: 'wallet',
    label: '錢包',
    roomId: 'bedroom',
    roomLabel: '臥室',
    hint: '看看裡面的零用錢與小收據',
    seiaLine: '我去臥室看看錢包裡還剩多少零用錢喵～',
  },
  hairdryer: {
    id: 'hairdryer',
    label: '吹風機',
    roomId: 'bathroom',
    roomLabel: '浴室',
    hint: '用暖呼呼的微風吹乾頭髮',
    seiaLine: '在浴室拿吹風機把毛吹得蓬鬆暖呼呼的喵！',
  },
  desk: {
    id: 'desk',
    label: '書桌',
    roomId: 'study',
    roomLabel: '書房',
    hint: '點亮桌燈，一起看書寫筆記',
    seiaLine: '來到書房的書桌前，陪主人一起專心一下喵～',
  },
  washer: {
    id: 'washer',
    label: '洗衣機',
    roomId: 'laundry',
    roomLabel: '曬衣間',
    hint: '滾筒轉啊轉，散發淡淡柔軟精香氣',
    seiaLine: '在曬衣間啟動洗衣機，把衣服洗得香香的喵！',
  },
  clothesline: {
    id: 'clothesline',
    label: '曬衣架',
    roomId: 'laundry',
    roomLabel: '曬衣間',
    hint: '洗好的衣服在陽光下輕輕搖晃',
    seiaLine: '把剛洗好的衣服晾在曬衣間曬太陽喵～',
  },
};

/**
 * 第 2 階段「小屋場景與物件繪製」：2D 溫馨愛的小屋背景圖層
 * - 包含臥室、浴室、書房、曬衣間 4 個 2D 向量分區
 * - 包含錢包、吹風機、書桌、洗衣機、曬衣架等可互動物件與點擊熱區（hitbox）
 * - 支援受控（由 App 傳入 activeObjectId / onObjectInteract）與非受控模式
 * - 展開時置於桌寵底層（z-10），保留前景立繪、聊天框、選單與拖曳角；收起時回傳 null 恢復穿透
 */
export const CottageBackground: React.FC<CottageBackgroundProps> = ({
  open,
  activeObjectId: controlledActiveId,
  onObjectInteract,
}) => {
  const [internalActiveId, setInternalActiveId] = useState<CottageObjectId | null>(null);

  if (!open) return null;

  const activeId = controlledActiveId !== undefined ? controlledActiveId : internalActiveId;
  const activeObj = activeId ? COTTAGE_OBJECTS[activeId] : null;
  const activeRoomId = activeObj?.roomId ?? null;

  const handleSelect = (id: CottageObjectId) => {
    const info = COTTAGE_OBJECTS[id];
    const nextId = activeId === id ? null : id;
    if (controlledActiveId === undefined) {
      setInternalActiveId(nextId);
    }
    if (onObjectInteract) {
      onObjectInteract(info);
    } else if (nextId) {
      const seiaApi =
        typeof window !== 'undefined'
          ? (window as { seia?: { say?: (text: string) => Promise<unknown> } }).seia
          : undefined;
      if (typeof seiaApi?.say === 'function') {
        void seiaApi.say(info.seiaLine);
      }
    }
  };

  const handleKeyDown = (id: CottageObjectId) => (e: React.KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleSelect(id);
    }
  };

  const bedroomActive = activeRoomId === 'bedroom';
  const bathroomActive = activeRoomId === 'bathroom';
  const studyActive = activeRoomId === 'study';
  const laundryActive = activeRoomId === 'laundry';

  const walletActive = activeId === 'wallet';
  const hairdryerActive = activeId === 'hairdryer';
  const deskActive = activeId === 'desk';
  const washerActive = activeId === 'washer';
  const clotheslineActive = activeId === 'clothesline';

  return (
    <div
      data-testid="cottage-background"
      data-cottage-open="true"
      data-active-object={activeObj?.id ?? ''}
      data-active-room={activeObj?.roomId ?? ''}
      aria-label="愛的小屋背景"
      className="absolute inset-0 z-10 w-full h-full min-w-0 pointer-events-auto select-none rounded-2xl overflow-hidden bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center pt-10 pb-3 px-3 sm:px-5"
    >
      {/* 頂部互動狀態膠囊（與右上角切換按鈕錯開） */}
      <div
        data-testid="cottage-interaction-status"
        className={`mb-2 max-w-full min-w-0 shrink-0 px-3.5 py-1.5 rounded-full text-xs border shadow-md backdrop-blur-md transition-colors flex items-center gap-2 ${
          activeObj
            ? 'bg-rose-950/85 border-amber-300/60 text-amber-100'
            : 'bg-slate-900/80 border-purple-300/35 text-purple-100/90'
        }`}
      >
        <span
          className={`inline-block w-2 h-2 shrink-0 rounded-full ${
            activeObj ? 'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]' : 'bg-pink-300/80'
          }`}
        />
        <span className="truncate">
          {activeObj
            ? `目前互動：${activeObj.roomLabel} · ${activeObj.label}（${activeObj.hint}）`
            : '兩人的愛的小屋 · 點擊房間物件開始互動'}
        </span>
      </div>

      {/* 2D 向量小屋場景 */}
      <svg
        viewBox="0 0 800 520"
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full min-w-0 min-h-0 max-w-4xl max-h-[86%] drop-shadow-[0_14px_36px_rgba(15,23,42,0.72)]"
        aria-label="2D 小屋格局"
      >
        <defs>
          {/* 屋頂與外牆漸層 */}
          <linearGradient id="cottage-roof-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9d4edd" />
            <stop offset="55%" stopColor="#7b2cbf" />
            <stop offset="100%" stopColor="#5a189a" />
          </linearGradient>
          <linearGradient id="cottage-shell-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#322642" />
            <stop offset="100%" stopColor="#21192e" />
          </linearGradient>
          <linearGradient id="cottage-wood-beam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8d6346" />
            <stop offset="100%" stopColor="#63422d" />
          </linearGradient>

          {/* 四個房間溫馨壁面漸層 */}
          <linearGradient id="cottage-bedroom-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4c3863" />
            <stop offset="100%" stopColor="#39294c" />
          </linearGradient>
          <linearGradient id="cottage-bathroom-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#27475e" />
            <stop offset="100%" stopColor="#1e384b" />
          </linearGradient>
          <linearGradient id="cottage-study-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f3d2d" />
            <stop offset="100%" stopColor="#3b2d21" />
          </linearGradient>
          <linearGradient id="cottage-laundry-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#27473f" />
            <stop offset="100%" stopColor="#1e3832" />
          </linearGradient>

          {/* 暖燈與陽台天光漸層 */}
          <radialGradient id="cottage-warm-lamp" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="cottage-sky-window" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#fef08a" stopOpacity="0.18" />
          </linearGradient>
          <linearGradient id="cottage-night-window" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1e1b4b" />
            <stop offset="100%" stopColor="#4c1d95" />
          </linearGradient>
        </defs>

        {/* 夜空點綴星星 */}
        <circle cx="96" cy="30" r="2" fill="#fde68a" opacity="0.85" />
        <circle cx="144" cy="20" r="1.5" fill="#fbcfe8" opacity="0.8" />
        <circle cx="716" cy="28" r="2" fill="#fde68a" opacity="0.85" />
        <circle cx="748" cy="46" r="1.5" fill="#c4b5fd" opacity="0.75" />

        {/* 小屋煙囪與愛心小煙霧 */}
        <rect x="646" y="20" width="38" height="52" rx="4" fill="#9f4a54" stroke="#f5c2c7" strokeWidth="1.5" />
        <rect x="641" y="16" width="48" height="9" rx="3" fill="#b85d68" stroke="#f5c2c7" strokeWidth="1.2" />
        <circle cx="672" cy="9" r="4" fill="#fbcfe8" opacity="0.55" />
        <circle cx="684" cy="5" r="3" fill="#f9a8d4" opacity="0.45" />

        {/* 尖頂小屋屋頂 */}
        <polygon
          points="20,82 400,14 780,82"
          fill="url(#cottage-roof-grad)"
          stroke="#e9d5ff"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* 屋頂愛心閣樓小窗 */}
        <circle cx="400" cy="52" r="13" fill="#fef3c7" fillOpacity="0.22" stroke="#fde68a" strokeWidth="2" />
        <path
          d="M400 58 C394 53 392 48 396 46 C398.2 44.8 399.6 46.5 400 48 C400.4 46.5 401.8 44.8 404 46 C408 48 406 53 400 58 Z"
          fill="#f472b6"
        />

        {/* 小屋主體外框與木屋簷 */}
        <rect
          x="36"
          y="80"
          width="728"
          height="422"
          rx="16"
          fill="url(#cottage-shell-grad)"
          stroke="#d8b4fe"
          strokeWidth="3"
        />
        <rect x="26" y="76" width="748" height="12" rx="6" fill="url(#cottage-wood-beam)" stroke="#f5d0fe" strokeWidth="1.2" />

        {/* 樓層木樑分隔 */}
        <rect x="44" y="272" width="712" height="10" rx="4" fill="url(#cottage-wood-beam)" />
        <rect x="275" y="92" width="8" height="182" rx="3" fill="#6d4c3d" />
        <rect x="517" y="92" width="8" height="182" rx="3" fill="#6d4c3d" />

        {/* ==================== 上層左：臥室 ==================== */}
        <g
          data-room="bedroom"
          data-highlighted={bedroomActive ? 'true' : 'false'}
        >
          <rect
            x="52"
            y="96"
            width="218"
            height="170"
            rx="10"
            fill="url(#cottage-bedroom-wall)"
            stroke={bedroomActive ? '#f472b6' : '#a78bfa'}
            strokeOpacity={bedroomActive ? 1 : 0.55}
            strokeWidth={bedroomActive ? 4 : 1.5}
          />
          {/* 高亮柔光層 */}
          {bedroomActive && (
            <rect
              x="54"
              y="98"
              width="214"
              height="166"
              rx="8"
              fill="#f472b6"
              fillOpacity="0.1"
              pointerEvents="none"
            />
          )}
          {/* 木地板 */}
          <rect x="54" y="238" width="214" height="26" rx="4" fill="#5c4338" opacity="0.85" />
          <line x1="54" y1="238" x2="268" y2="238" stroke="#a78bfa" strokeOpacity="0.35" strokeWidth="1" />

          {/* 房名牌 */}
          <rect
            x="130"
            y="102"
            width="62"
            height="22"
            rx="11"
            fill={bedroomActive ? '#db2777' : '#2e1f47'}
            stroke={bedroomActive ? '#fbcfe8' : '#c4b5fd'}
            strokeWidth="1.2"
          />
          <text x="161" y="117" textAnchor="middle" fill="#fdf4ff" fontSize="12" fontWeight="600">
            臥室
          </text>

          {/* 星空拱窗 */}
          <rect x="64" y="114" width="44" height="46" rx="8" fill="url(#cottage-night-window)" stroke="#ddd6fe" strokeWidth="1.5" />
          <circle cx="80" cy="130" r="6" fill="#fef08a" />
          <circle cx="83" cy="128" r="5" fill="#1e1b4b" />
          <circle cx="96" cy="126" r="1.4" fill="#fef9c3" />
          <circle cx="92" cy="144" r="1.2" fill="#fbcfe8" />
          <line x1="86" y1="114" x2="86" y2="160" stroke="#ddd6fe" strokeOpacity="0.55" strokeWidth="1" />
          <line x1="64" y1="138" x2="108" y2="138" stroke="#ddd6fe" strokeOpacity="0.55" strokeWidth="1" />

          {/* 牆上兩人小畫框 */}
          <rect x="122" y="132" width="38" height="28" rx="4" fill="#fdf2f8" fillOpacity="0.16" stroke="#f9a8d4" strokeWidth="1.3" />
          <path
            d="M141 153 C136 149 134 145 137 143 C139 141.8 140.5 143.3 141 144.6 C141.5 143.3 143 141.8 145 143 C148 145 146 149 141 153 Z"
            fill="#f472b6"
          />

          {/* 雙人溫馨床鋪（兩人份枕頭） */}
          <rect x="64" y="176" width="108" height="14" rx="5" fill="#7c5547" stroke="#d6b4a1" strokeWidth="1" />
          <rect x="66" y="186" width="104" height="54" rx="8" fill="#6d4c8c" stroke="#e9d5ff" strokeWidth="1.3" />
          {/* 兩人枕頭 */}
          <rect x="74" y="191" width="38" height="16" rx="6" fill="#fbcfe8" stroke="#fdf2f8" strokeWidth="1" />
          <rect x="122" y="191" width="38" height="16" rx="6" fill="#fef3c7" stroke="#fffbeb" strokeWidth="1" />
          {/* 暖棉被 */}
          <rect x="68" y="208" width="100" height="30" rx="6" fill="#c084fc" fillOpacity="0.6" stroke="#f5d0fe" strokeWidth="1" />
          <line x1="68" y1="216" x2="168" y2="216" stroke="#fdf4ff" strokeOpacity="0.55" strokeWidth="1.5" />

          {/* 床頭櫃與小夜燈 */}
          <rect x="184" y="198" width="70" height="44" rx="6" fill="#7c5547" stroke="#e7cbb8" strokeWidth="1.2" />
          <line x1="184" y1="220" x2="254" y2="220" stroke="#5c3d32" strokeWidth="1.2" />
          <circle cx="219" cy="210" r="2.2" fill="#fde68a" />
          <circle cx="219" cy="231" r="2.2" fill="#fde68a" />
          {/* 牆面小夜燈與層板 */}
          <circle cx="240" cy="140" r="18" fill="url(#cottage-warm-lamp)" pointerEvents="none" />
          <path d="M232 144 L248 144 L244 132 L236 132 Z" fill="#fef08a" stroke="#f59e0b" strokeWidth="1" />
          <rect x="238.5" y="144" width="3" height="8" fill="#d6b4a1" />
          <rect x="224" y="152" width="32" height="4" rx="2" fill="#8d6346" stroke="#d6b4a1" strokeWidth="0.8" />

          {/* 可互動物件：錢包 */}
          <g
            role="button"
            tabIndex={0}
            aria-label="錢包"
            aria-pressed={walletActive}
            data-object="wallet"
            data-active={walletActive ? 'true' : 'false'}
            onClick={() => handleSelect('wallet')}
            onKeyDown={handleKeyDown('wallet')}
            className="cursor-pointer outline-none"
          >
            <rect
              data-hitbox="wallet"
              x="182"
              y="156"
              width="74"
              height="60"
              rx="10"
              fill={walletActive ? 'rgba(253, 224, 71, 0.16)' : 'transparent'}
              stroke={walletActive ? '#fde047' : 'transparent'}
              strokeWidth={walletActive ? 2.5 : 1.5}
              strokeDasharray={walletActive ? '5 3' : undefined}
            />
            {/* 探出的粉色小卡片 */}
            <rect x="200" y="164" width="24" height="12" rx="2" fill="#f9a8d4" stroke="#fdf2f8" strokeWidth="1" />
            {/* 皮革錢包主體 */}
            <rect x="194" y="170" width="46" height="28" rx="6" fill="#b45309" stroke="#fcd34d" strokeWidth="1.6" />
            <rect x="198" y="174" width="38" height="20" rx="4" fill="none" stroke="#fde68a" strokeOpacity="0.45" strokeDasharray="3 2" />
            {/* 金屬扣片 */}
            <rect x="225" y="179" width="17" height="10" rx="4" fill="#d97706" stroke="#fde68a" strokeWidth="1.2" />
            <circle cx="231" cy="184" r="2.5" fill="#fef08a" />
            {/* 啟動閃光 */}
            {walletActive && (
              <g pointerEvents="none">
                <circle cx="192" cy="166" r="3" fill="#fef08a" />
                <circle cx="245" cy="167" r="2.5" fill="#fbcfe8" />
                <path d="M217 159 L219 163 L223 164 L219 165 L217 169 L215 165 L211 164 L215 163 Z" fill="#fde047" />
              </g>
            )}
            {/* 物件標籤 */}
            <rect
              x="198"
              y="201"
              width="42"
              height="16"
              rx="8"
              fill={walletActive ? '#f59e0b' : '#2e1f47'}
              fillOpacity="0.92"
              stroke={walletActive ? '#fef08a' : '#fcd34d'}
              strokeWidth="1"
            />
            <text x="219" y="212" textAnchor="middle" fill={walletActive ? '#1e1b2e' : '#fef3c7'} fontSize="10" fontWeight="600">
              錢包
            </text>
          </g>
        </g>

        {/* ==================== 上層中：浴室 ==================== */}
        <g
          data-room="bathroom"
          data-highlighted={bathroomActive ? 'true' : 'false'}
        >
          <rect
            x="290"
            y="96"
            width="220"
            height="170"
            rx="10"
            fill="url(#cottage-bathroom-wall)"
            stroke={bathroomActive ? '#38bdf8' : '#7dd3fc'}
            strokeOpacity={bathroomActive ? 1 : 0.55}
            strokeWidth={bathroomActive ? 4 : 1.5}
          />
          {bathroomActive && (
            <rect
              x="292"
              y="98"
              width="216"
              height="166"
              rx="8"
              fill="#38bdf8"
              fillOpacity="0.1"
              pointerEvents="none"
            />
          )}
          {/* 磁磚地板與牆磚線條 */}
          <line x1="292" y1="150" x2="508" y2="150" stroke="#7dd3fc" strokeOpacity="0.16" strokeWidth="1" />
          <line x1="292" y1="196" x2="508" y2="196" stroke="#7dd3fc" strokeOpacity="0.16" strokeWidth="1" />
          <rect x="292" y="238" width="216" height="26" rx="4" fill="#33536b" opacity="0.85" />

          {/* 房名牌 */}
          <rect
            x="369"
            y="102"
            width="62"
            height="22"
            rx="11"
            fill={bathroomActive ? '#0284c7' : '#163042'}
            stroke={bathroomActive ? '#bae6fd' : '#7dd3fc'}
            strokeWidth="1.2"
          />
          <text x="400" y="117" textAnchor="middle" fill="#e0f2fe" fontSize="12" fontWeight="600">
            浴室
          </text>

          {/* 兩人份掛毛巾 */}
          <line x1="306" y1="130" x2="364" y2="130" stroke="#cbd5e1" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="312" y="131" width="20" height="28" rx="4" fill="#f9a8d4" stroke="#fdf2f8" strokeWidth="1" />
          <rect x="338" y="131" width="20" height="28" rx="4" fill="#93c5fd" stroke="#eff6ff" strokeWidth="1" />

          {/* 圓拱梳妝鏡 */}
          <rect x="434" y="112" width="46" height="36" rx="14" fill="#bae6fd" fillOpacity="0.28" stroke="#e0f2fe" strokeWidth="1.8" />
          <line x1="444" y1="120" x2="454" y2="130" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" />
          <line x1="452" y1="118" x2="458" y2="124" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1.5" strokeLinecap="round" />

          {/* 泡泡浴缸與小黃鴨 */}
          <rect x="304" y="188" width="110" height="50" rx="18" fill="#e0f2fe" fillOpacity="0.9" stroke="#7dd3fc" strokeWidth="2" />
          <rect x="312" y="196" width="94" height="22" rx="10" fill="#38bdf8" fillOpacity="0.38" />
          {/* 泡泡與水龍頭 */}
          <circle cx="326" cy="194" r="7" fill="#f0f9ff" opacity="0.9" />
          <circle cx="340" cy="191" r="8" fill="#f0f9ff" opacity="0.92" />
          <circle cx="354" cy="195" r="6" fill="#f0f9ff" opacity="0.88" />
          {/* 小黃鴨 */}
          <circle cx="378" cy="193" r="6" fill="#fde047" />
          <circle cx="383" cy="187" r="4" fill="#fde047" />
          <polygon points="386,187 391,188.5 386,190" fill="#f97316" />
          {/* 腳踏墊 */}
          <rect x="328" y="244" width="60" height="12" rx="6" fill="#f472b6" fillOpacity="0.55" stroke="#fbcfe8" strokeWidth="1" />

          {/* 可互動物件：吹風機 */}
          <g
            role="button"
            tabIndex={0}
            aria-label="吹風機"
            aria-pressed={hairdryerActive}
            data-object="hairdryer"
            data-active={hairdryerActive ? 'true' : 'false'}
            onClick={() => handleSelect('hairdryer')}
            onKeyDown={handleKeyDown('hairdryer')}
            className="cursor-pointer outline-none"
          >
            <rect
              data-hitbox="hairdryer"
              x="420"
              y="152"
              width="80"
              height="74"
              rx="10"
              fill={hairdryerActive ? 'rgba(253, 224, 71, 0.16)' : 'transparent'}
              stroke={hairdryerActive ? '#fde047' : 'transparent'}
              strokeWidth={hairdryerActive ? 2.5 : 1.5}
              strokeDasharray={hairdryerActive ? '5 3' : undefined}
            />
            {/* 吹風機機身與握把 */}
            <path
              d="M440 166 L474 166 C480 166 483 170 483 175 C483 180 480 184 474 184 L462 184 L465 202 C465.5 205 463 207 460 207 L454 207 C451 207 449 205 449 202 L448 184 L440 184 Z"
              fill="#f472b6"
              stroke="#fdf2f8"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* 風嘴與後網 */}
            <rect x="433" y="168" width="8" height="14" rx="2" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
            <circle cx="474" cy="175" r="4.5" fill="#be185d" stroke="#fbcfe8" strokeWidth="1" />
            {/* 啟動暖風波紋 */}
            {hairdryerActive && (
              <g pointerEvents="none">
                <path d="M423 170 Q427 167 431 170" fill="none" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
                <path d="M421 176 Q426 173 431 176" fill="none" stroke="#bae6fd" strokeWidth="2" strokeLinecap="round" />
                <path d="M424 182 Q427 179 431 182" fill="none" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
              </g>
            )}
            {/* 物件標籤 */}
            <rect
              x="434"
              y="209"
              width="52"
              height="16"
              rx="8"
              fill={hairdryerActive ? '#f59e0b' : '#163042'}
              fillOpacity="0.92"
              stroke={hairdryerActive ? '#fef08a' : '#7dd3fc'}
              strokeWidth="1"
            />
            <text x="460" y="220" textAnchor="middle" fill={hairdryerActive ? '#1e1b2e' : '#e0f2fe'} fontSize="10" fontWeight="600">
              吹風機
            </text>
          </g>
        </g>

        {/* ==================== 上層右：書房 ==================== */}
        <g
          data-room="study"
          data-highlighted={studyActive ? 'true' : 'false'}
        >
          <rect
            x="530"
            y="96"
            width="218"
            height="170"
            rx="10"
            fill="url(#cottage-study-wall)"
            stroke={studyActive ? '#fbbf24' : '#fcd34d'}
            strokeOpacity={studyActive ? 1 : 0.55}
            strokeWidth={studyActive ? 4 : 1.5}
          />
          {studyActive && (
            <rect
              x="532"
              y="98"
              width="214"
              height="166"
              rx="8"
              fill="#fbbf24"
              fillOpacity="0.1"
              pointerEvents="none"
            />
          )}
          {/* 木地板 */}
          <rect x="532" y="238" width="214" height="26" rx="4" fill="#5e4531" opacity="0.88" />

          {/* 房名牌 */}
          <rect
            x="608"
            y="102"
            width="62"
            height="22"
            rx="11"
            fill={studyActive ? '#d97706' : '#3d2c1e'}
            stroke={studyActive ? '#fef08a' : '#fcd34d'}
            strokeWidth="1.2"
          />
          <text x="639" y="117" textAnchor="middle" fill="#fef3c7" fontSize="12" fontWeight="600">
            書房
          </text>

          {/* 溫馨書架 */}
          <rect x="542" y="128" width="48" height="110" rx="5" fill="#6b4b32" stroke="#d6b494" strokeWidth="1.2" />
          <line x1="544" y1="158" x2="588" y2="158" stroke="#473020" strokeWidth="2" />
          <line x1="544" y1="188" x2="588" y2="188" stroke="#473020" strokeWidth="2" />
          <line x1="544" y1="216" x2="588" y2="216" stroke="#473020" strokeWidth="2" />
          {/* 彩色書本 */}
          <rect x="548" y="137" width="8" height="20" rx="1.5" fill="#f472b6" />
          <rect x="558" y="140" width="7" height="17" rx="1.5" fill="#60a5fa" />
          <rect x="567" y="135" width="9" height="22" rx="1.5" fill="#fbbf24" />
          <rect x="549" y="166" width="9" height="21" rx="1.5" fill="#34d399" />
          <rect x="560" y="170" width="8" height="17" rx="1.5" fill="#c084fc" />
          <rect x="571" y="168" width="10" height="19" rx="1.5" fill="#fb7185" />
          <rect x="550" y="196" width="11" height="19" rx="1.5" fill="#93c5fd" />
          <rect x="564" y="198" width="14" height="17" rx="1.5" fill="#fde68a" />

          {/* 可互動物件：書桌 */}
          <g
            role="button"
            tabIndex={0}
            aria-label="書桌"
            aria-pressed={deskActive}
            data-object="desk"
            data-active={deskActive ? 'true' : 'false'}
            onClick={() => handleSelect('desk')}
            onKeyDown={handleKeyDown('desk')}
            className="cursor-pointer outline-none"
          >
            <rect
              data-hitbox="desk"
              x="598"
              y="134"
              width="140"
              height="108"
              rx="10"
              fill={deskActive ? 'rgba(253, 224, 71, 0.14)' : 'transparent'}
              stroke={deskActive ? '#fde047' : 'transparent'}
              strokeWidth={deskActive ? 2.5 : 1.5}
              strokeDasharray={deskActive ? '5 3' : undefined}
            />
            {/* 啟動桌燈暖光束 */}
            {deskActive && (
              <polygon
                points="712,158 672,190 732,190"
                fill="#fef08a"
                fillOpacity="0.28"
                pointerEvents="none"
              />
            )}
            {/* 螢幕 / 筆電 */}
            <rect x="634" y="148" width="54" height="34" rx="4" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
            <rect x="639" y="153" width="44" height="24" rx="2" fill={deskActive ? '#38bdf8' : '#334155'} fillOpacity={deskActive ? 0.45 : 0.9} />
            <rect x="655" y="182" width="12" height="6" fill="#94a3b8" />
            {/* 桌燈 */}
            <path d="M718 186 L718 158 L708 154" fill="none" stroke="#fcd34d" strokeWidth="2.2" strokeLinecap="round" />
            <polygon points="702,156 716,156 712,148 706,148" fill="#fde047" />
            {/* 兩人對杯 */}
            <rect x="608" y="176" width="9" height="10" rx="2" fill="#f9a8d4" stroke="#fdf2f8" strokeWidth="0.9" />
            <rect x="620" y="176" width="9" height="10" rx="2" fill="#fef3c7" stroke="#fffbeb" strokeWidth="0.9" />
            {/* 書桌桌面與抽屜 */}
            <rect x="604" y="186" width="128" height="12" rx="4" fill="#9a6b43" stroke="#fde68a" strokeWidth="1.2" />
            <rect x="610" y="198" width="10" height="38" rx="2" fill="#7c5434" />
            <rect x="702" y="198" width="24" height="38" rx="3" fill="#7c5434" stroke="#d6b494" strokeWidth="1" />
            <circle cx="714" cy="211" r="2" fill="#fde68a" />
            <circle cx="714" cy="226" r="2" fill="#fde68a" />
            {/* 物件標籤 */}
            <rect
              x="644"
              y="222"
              width="48"
              height="16"
              rx="8"
              fill={deskActive ? '#f59e0b' : '#3d2c1e'}
              fillOpacity="0.92"
              stroke={deskActive ? '#fef08a' : '#fcd34d'}
              strokeWidth="1"
            />
            <text x="668" y="233" textAnchor="middle" fill={deskActive ? '#1e1b2e' : '#fef3c7'} fontSize="10" fontWeight="600">
              書桌
            </text>
          </g>
        </g>

        {/* ==================== 下層：曬衣間 ==================== */}
        <g
          data-room="laundry"
          data-highlighted={laundryActive ? 'true' : 'false'}
        >
          <rect
            x="52"
            y="290"
            width="696"
            height="196"
            rx="10"
            fill="url(#cottage-laundry-wall)"
            stroke={laundryActive ? '#34d399' : '#6ee7b7'}
            strokeOpacity={laundryActive ? 1 : 0.55}
            strokeWidth={laundryActive ? 4 : 1.5}
          />
          {laundryActive && (
            <rect
              x="54"
              y="292"
              width="692"
              height="192"
              rx="8"
              fill="#34d399"
              fillOpacity="0.09"
              pointerEvents="none"
            />
          )}
          {/* 淺木質陽台地板 */}
          <rect x="54" y="446" width="692" height="38" rx="4" fill="#52463a" opacity="0.86" />
          <line x1="54" y1="446" x2="746" y2="446" stroke="#6ee7b7" strokeOpacity="0.35" strokeWidth="1" />

          {/* 房名牌 */}
          <rect
            x="362"
            y="296"
            width="76"
            height="22"
            rx="11"
            fill={laundryActive ? '#059669' : '#14332b'}
            stroke={laundryActive ? '#a7f3d0' : '#6ee7b7'}
            strokeWidth="1.2"
          />
          <text x="400" y="311" textAnchor="middle" fill="#d1fae5" fontSize="12" fontWeight="600">
            曬衣間
          </text>

          {/* 陽光大陽台窗景 */}
          <rect x="242" y="324" width="240" height="84" rx="8" fill="url(#cottage-sky-window)" stroke="#a7f3d0" strokeOpacity="0.55" strokeWidth="1.5" />
          <line x1="322" y1="324" x2="322" y2="408" stroke="#a7f3d0" strokeOpacity="0.4" strokeWidth="1.2" />
          <line x1="402" y1="324" x2="402" y2="408" stroke="#a7f3d0" strokeOpacity="0.4" strokeWidth="1.2" />
          {/* 柔暖光束 */}
          <polygon points="270,326 330,326 290,446 226,446" fill="#fef08a" fillOpacity="0.07" pointerEvents="none" />

          {/* 右下溫馨休憩角落（留白柔和，不遮擋前景桌寵） */}
          <ellipse cx="634" cy="462" rx="74" ry="14" fill="#f9a8d4" fillOpacity="0.28" stroke="#fbcfe8" strokeOpacity="0.45" strokeWidth="1.2" />
          {/* 編織洗衣籃 */}
          <path d="M518 416 L562 416 L556 452 L524 452 Z" fill="#c28e5a" stroke="#fde68a" strokeWidth="1.3" />
          <line x1="522" y1="428" x2="558" y2="428" stroke="#8c5e34" strokeWidth="1.2" />
          <line x1="524" y1="440" x2="556" y2="440" stroke="#8c5e34" strokeWidth="1.2" />
          <ellipse cx="540" cy="415" rx="18" ry="6" fill="#e9d5ff" opacity="0.85" />
          {/* 貓咪軟墊 */}
          <ellipse cx="614" cy="444" rx="26" ry="11" fill="#f472b6" fillOpacity="0.5" stroke="#fbcfe8" strokeWidth="1.2" />
          {/* 溫馨植栽 */}
          <rect x="692" y="422" width="28" height="28" rx="5" fill="#b45309" stroke="#fcd34d" strokeWidth="1.2" />
          <ellipse cx="696" cy="410" rx="10" ry="16" fill="#34d399" transform="rotate(-24 696 410)" />
          <ellipse cx="716" cy="410" rx="10" ry="16" fill="#10b981" transform="rotate(24 716 410)" />
          <ellipse cx="706" cy="400" rx="9" ry="16" fill="#6ee7b7" />

          {/* 可互動物件：洗衣機 */}
          <g
            role="button"
            tabIndex={0}
            aria-label="洗衣機"
            aria-pressed={washerActive}
            data-object="washer"
            data-active={washerActive ? 'true' : 'false'}
            onClick={() => handleSelect('washer')}
            onKeyDown={handleKeyDown('washer')}
            className="cursor-pointer outline-none"
          >
            <rect
              data-hitbox="washer"
              x="76"
              y="324"
              width="124"
              height="152"
              rx="12"
              fill={washerActive ? 'rgba(253, 224, 71, 0.16)' : 'transparent'}
              stroke={washerActive ? '#fde047' : 'transparent'}
              strokeWidth={washerActive ? 2.5 : 1.5}
              strokeDasharray={washerActive ? '5 3' : undefined}
            />
            {/* 洗衣機上方洗衣精瓶 */}
            <rect x="150" y="330" width="18" height="22" rx="4" fill="#60a5fa" stroke="#dbeafe" strokeWidth="1" />
            <rect x="155" y="326" width="8" height="5" rx="1.5" fill="#f472b6" />
            {/* 滾筒洗衣機本體 */}
            <rect x="90" y="352" width="96" height="100" rx="12" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2" />
            {/* 控制面板 */}
            <rect x="96" y="358" width="84" height="16" rx="5" fill="#cbd5e1" />
            <rect x="102" y="362" width="24" height="8" rx="2" fill="#94a3b8" />
            <circle cx="144" cy="366" r="4.5" fill="#475569" stroke="#f8fafc" strokeWidth="1" />
            <circle cx="160" cy="366" r="2.5" fill={washerActive ? '#22c55e' : '#38bdf8'} />
            <circle cx="170" cy="366" r="2.5" fill="#f472b6" />
            {/* 滾筒玻璃門 */}
            <circle cx="138" cy="412" r="28" fill="#1e293b" stroke="#64748b" strokeWidth="4" />
            <circle cx="138" cy="412" r="21" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.5" />
            {/* 滾筒內水波與衣物 */}
            <path d="M120 416 Q129 410 138 416 T156 416 A20 20 0 0 1 120 416 Z" fill="#38bdf8" fillOpacity="0.65" />
            <circle cx="132" cy="420" r="6" fill="#f9a8d4" opacity="0.85" />
            <circle cx="145" cy="421" r="5" fill="#c4b5fd" opacity="0.85" />
            {/* 啟動時滾筒泡泡 */}
            {washerActive && (
              <g pointerEvents="none">
                <circle cx="128" cy="404" r="3.5" fill="#f0f9ff" opacity="0.9" />
                <circle cx="142" cy="399" r="4.5" fill="#e0f2fe" opacity="0.92" />
                <circle cx="150" cy="408" r="3" fill="#fef08a" opacity="0.9" />
                <path d="M124 398 A16 16 0 0 1 151 398" fill="none" stroke="#fde047" strokeWidth="2" strokeLinecap="round" />
              </g>
            )}
            {/* 物件標籤 */}
            <rect
              x="110"
              y="456"
              width="56"
              height="16"
              rx="8"
              fill={washerActive ? '#f59e0b' : '#14332b'}
              fillOpacity="0.92"
              stroke={washerActive ? '#fef08a' : '#6ee7b7'}
              strokeWidth="1"
            />
            <text x="138" y="467" textAnchor="middle" fill={washerActive ? '#1e1b2e' : '#d1fae5'} fontSize="10" fontWeight="600">
              洗衣機
            </text>
          </g>

          {/* 可互動物件：曬衣架 */}
          <g
            role="button"
            tabIndex={0}
            aria-label="曬衣架"
            aria-pressed={clotheslineActive}
            data-object="clothesline"
            data-active={clotheslineActive ? 'true' : 'false'}
            onClick={() => handleSelect('clothesline')}
            onKeyDown={handleKeyDown('clothesline')}
            className="cursor-pointer outline-none"
          >
            <rect
              data-hitbox="clothesline"
              x="234"
              y="326"
              width="256"
              height="120"
              rx="12"
              fill={clotheslineActive ? 'rgba(253, 224, 71, 0.14)' : 'transparent'}
              stroke={clotheslineActive ? '#fde047' : 'transparent'}
              strokeWidth={clotheslineActive ? 2.5 : 1.5}
              strokeDasharray={clotheslineActive ? '5 3' : undefined}
            />
            {/* 晾衣桿與支架 */}
            <line x1="248" y1="348" x2="476" y2="348" stroke="#d1fae5" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="254" y1="348" x2="254" y2="446" stroke="#a7f3d0" strokeOpacity="0.7" strokeWidth="2.5" />
            <line x1="470" y1="348" x2="470" y2="446" stroke="#a7f3d0" strokeOpacity="0.7" strokeWidth="2.5" />

            {/* 粉色上衣 */}
            <path d="M276 356 L292 350 L308 356 L316 372 L306 376 L304 404 L280 404 L278 376 L268 372 Z" fill="#f9a8d4" stroke="#fdf2f8" strokeWidth="1.2" />
            {/* 薰衣草色貓耳帽T */}
            <path d="M342 356 L358 350 L374 356 L382 374 L372 378 L370 410 L346 410 L344 378 L334 374 Z" fill="#c4b5fd" stroke="#f5f3ff" strokeWidth="1.2" />
            <polygon points="348,351 352,343 356,351" fill="#c4b5fd" />
            <polygon points="360,351 364,343 368,351" fill="#c4b5fd" />
            {/* 天藍色毛衣與小襪子 */}
            <path d="M406 356 L422 350 L438 356 L444 374 L435 378 L433 406 L411 406 L409 378 L400 374 Z" fill="#93c5fd" stroke="#eff6ff" strokeWidth="1.2" />
            <rect x="452" y="356" width="10" height="22" rx="4" fill="#fde68a" stroke="#fffbeb" strokeWidth="1" />

            {/* 啟動微風閃光 */}
            {clotheslineActive && (
              <g pointerEvents="none">
                <path d="M262 396 Q274 390 286 396" fill="none" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
                <path d="M388 386 Q400 380 412 386" fill="none" stroke="#fef08a" strokeWidth="2" strokeLinecap="round" />
                <circle cx="326" cy="364" r="3" fill="#fde047" />
                <circle cx="446" cy="396" r="2.5" fill="#fbcfe8" />
              </g>
            )}
            {/* 物件標籤 */}
            <rect
              x="334"
              y="424"
              width="56"
              height="16"
              rx="8"
              fill={clotheslineActive ? '#f59e0b' : '#14332b'}
              fillOpacity="0.92"
              stroke={clotheslineActive ? '#fef08a' : '#6ee7b7'}
              strokeWidth="1"
            />
            <text x="362" y="435" textAnchor="middle" fill={clotheslineActive ? '#1e1b2e' : '#d1fae5'} fontSize="10" fontWeight="600">
              曬衣架
            </text>
          </g>
        </g>
      </svg>
    </div>
  );
};
