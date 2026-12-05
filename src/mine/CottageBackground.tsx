import React, { useState } from 'react';

export type CottageRoomId = 'bedroom' | 'bathroom' | 'study' | 'laundry';
export type CottageObjectId =
  | 'bed'
  | 'wallet'
  | 'bathtub'
  | 'hairdryer'
  | 'desk'
  | 'desk-game'
  | 'washer'
  | 'clothesline';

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
  bed: {
    id: 'bed',
    label: '臥室的床',
    roomId: 'bedroom',
    roomLabel: '臥室',
    hint: '蓬鬆暖暖的雙人床，適合一起窩著小憩',
    seiaLine: '臥室的床好軟好暖和，要不要一起靠著休息一下喵～',
  },
  wallet: {
    id: 'wallet',
    label: '錢包',
    roomId: 'bedroom',
    roomLabel: '臥室',
    hint: '看看床頭櫃上錢包裡的零用錢與小收據',
    seiaLine: '我去床頭櫃看看錢包裡還剩多少零用錢喵～',
  },
  desk: {
    id: 'desk',
    label: '書桌',
    roomId: 'study',
    roomLabel: '書房',
    hint: '點亮桌燈，一起看書寫筆記',
    seiaLine: '來到書桌前點亮暖暖的桌燈，陪主人一起專心一下喵～',
  },
  'desk-game': {
    id: 'desk-game',
    label: '書桌遊戲選項',
    roomId: 'study',
    roomLabel: '書房',
    hint: '拿起書桌上的遊戲手把，一起開局放鬆',
    seiaLine: '耶！拿起書桌上的遊戲手把，跟主人一起玩一局喵！',
  },
  bathtub: {
    id: 'bathtub',
    label: '浴室的浴缸',
    roomId: 'bathroom',
    roomLabel: '浴室',
    hint: '暖呼呼的小黃鴨泡泡浴缸',
    seiaLine: '小黃鴨浴缸裡裝滿暖呼呼的泡泡，泡個澡超舒服的喵～',
  },
  hairdryer: {
    id: 'hairdryer',
    label: '吹風機',
    roomId: 'bathroom',
    roomLabel: '浴室',
    hint: '用暖呼呼的微風吹乾頭髮',
    seiaLine: '在浴室拿吹風機把毛吹得蓬鬆暖呼呼的喵！',
  },
  washer: {
    id: 'washer',
    label: '洗衣機',
    roomId: 'laundry',
    roomLabel: '曬衣間',
    hint: '滾筒轉啊轉，散發淡淡柔軟精香氣',
    seiaLine: '在陽台啟動洗衣機，把衣服洗得香香的喵！',
  },
  clothesline: {
    id: 'clothesline',
    label: '曬衣架',
    roomId: 'laundry',
    roomLabel: '曬衣間',
    hint: '洗好的衣服在陽光下輕輕搖晃',
    seiaLine: '把剛洗好的衣服晾在陽光灑落的曬衣間喵～',
  },
};

const ROOM_ILLUSTRATION_SRC = '/mine/scenes/a-20261203-021954.png';

const PERSPECTIVE_CAMERA: Record<CottageRoomId | 'default', string> = {
  default: 'rotateX(1.2deg) rotateY(0deg) scale(1)',
  bedroom: 'rotateX(2.2deg) rotateY(2deg) scale(1.014)',
  study: 'rotateX(2.4deg) rotateY(1.1deg) scale(1.016)',
  bathroom: 'rotateX(2.2deg) rotateY(-1.5deg) scale(1.016)',
  laundry: 'rotateX(1.8deg) rotateY(-2.2deg) scale(1.014)',
};

/**
 * 第 3 階段「透視房間插畫與立體感改造」：
 * - 以畫室繪製之暖色立繪風透視房間插畫為底，外層包覆有框木質視窗與 3D 透視景深層次
 * - 依 16:9 鎖定比例精準疊加透視多邊形點擊熱區（臥室的床、錢包、書桌、書桌遊戲手把、浴室小黃鴨浴缸、吹風機、洗衣機、曬衣架）
 * - 房間場景與所有互動介面僅以圖片、向量圖標與光影高亮呈現，不直接顯示任何可見文字
 * - 支援受控（App）與非受控模式，並在有／無 window.seia 環境下皆能穩定運作
 */
export const CottageBackground: React.FC<CottageBackgroundProps> = ({
  open,
  activeObjectId: controlledActiveId,
  onObjectInteract,
}) => {
  const [internalActiveId, setInternalActiveId] = useState<CottageObjectId | null>(null);
  const [hoveredId, setHoveredId] = useState<CottageObjectId | null>(null);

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
  const studyActive = activeRoomId === 'study';
  const bathroomActive = activeRoomId === 'bathroom';
  const laundryActive = activeRoomId === 'laundry';

  const bedActive = activeId === 'bed';
  const walletActive = activeId === 'wallet';
  const deskActive = activeId === 'desk';
  const deskGameActive = activeId === 'desk-game';
  const bathtubActive = activeId === 'bathtub';
  const hairdryerActive = activeId === 'hairdryer';
  const washerActive = activeId === 'washer';
  const clotheslineActive = activeId === 'clothesline';

  const bedHover = hoveredId === 'bed';
  const walletHover = hoveredId === 'wallet';
  const deskHover = hoveredId === 'desk';
  const deskGameHover = hoveredId === 'desk-game';
  const bathtubHover = hoveredId === 'bathtub';
  const hairdryerHover = hoveredId === 'hairdryer';
  const washerHover = hoveredId === 'washer';
  const clotheslineHover = hoveredId === 'clothesline';

  const cameraTransform = activeRoomId
    ? PERSPECTIVE_CAMERA[activeRoomId]
    : PERSPECTIVE_CAMERA.default;

  return (
    <div
      data-testid="cottage-background"
      data-cottage-open="true"
      data-perspective="true"
      data-active-object={activeObj?.id ?? ''}
      data-active-room={activeRoomId ?? ''}
      aria-label="愛的小屋透視房間背景"
      className="absolute inset-0 z-10 w-full h-full min-w-0 pointer-events-auto select-none rounded-2xl overflow-hidden bg-[#1e151d]/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-3.5"
      style={{ perspective: '1200px' }}
    >
      {/* 有框立體透視房間視窗容器（16:9 比例與房間插畫精準對齊） */}
      <div
        data-testid="cottage-room-frame"
        data-active-room-frame={activeRoomId ?? 'idle'}
        className="relative rounded-2xl overflow-hidden border-[5px] border-[#d8a173]/90 bg-[#2d1e17]"
        style={{
          width: 'min(100%, calc((100vh - 36px) * 16 / 9))',
          aspectRatio: '16 / 9',
          transformStyle: 'preserve-3d',
          transform: cameraTransform,
          transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 360ms ease',
          boxShadow: activeRoomId
            ? '0 26px 64px rgba(18, 9, 4, 0.78), 0 0 28px rgba(253, 211, 134, 0.28), inset 0 0 0 2px rgba(255, 241, 220, 0.55)'
            : '0 22px 54px rgba(18, 9, 4, 0.72), inset 0 0 0 2px rgba(255, 236, 208, 0.42)',
        }}
      >
        {/* 底層：畫室繪製之立繪風透視房間插畫 */}
        <img
          src={ROOM_ILLUSTRATION_SRC}
          alt="愛的小屋透視房間插畫"
          data-testid="cottage-room-illustration"
          draggable={false}
          className="absolute inset-0 w-full h-full object-fill select-none pointer-events-none"
        />

        {/* 中層：暖陽景深與木窗框內陰影，使立繪與空間光影自然融合 */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse at 52% 48%, rgba(255, 244, 218, 0.04) 38%, rgba(45, 24, 14, 0.34) 100%)',
            boxShadow: 'inset 0 0 36px rgba(66, 33, 16, 0.32)',
          }}
        />

        {/* 四角細緻木窗金屬角飾（純幾何裝飾，無文字） */}
        <div
          aria-hidden="true"
          className="absolute inset-2 rounded-xl border border-amber-100/30 pointer-events-none"
        />

        {/* 上層：透視多邊形點擊熱區、純圖標物件與高亮效果層（零可見文字） */}
        <svg
          viewBox="0 0 1600 900"
          preserveAspectRatio="none"
          aria-label="透視房間互動物件圖層"
          className="absolute inset-0 w-full h-full"
        >
          <defs>
            <linearGradient id="cottage-bed-glow" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f9a8d4" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#fde68a" stopOpacity="0.18" />
            </linearGradient>
            <linearGradient id="cottage-study-glow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fde047" stopOpacity="0.36" />
              <stop offset="100%" stopColor="#fb923c" stopOpacity="0.14" />
            </linearGradient>
            <linearGradient id="cottage-bath-glow" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#fef08a" stopOpacity="0.22" />
            </linearGradient>
            <linearGradient id="cottage-laundry-glow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#fde68a" stopOpacity="0.16" />
            </linearGradient>
            <radialGradient id="cottage-lamp-beam" cx="50%" cy="15%" r="85%">
              <stop offset="0%" stopColor="#fef08a" stopOpacity="0.62" />
              <stop offset="65%" stopColor="#fde68a" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="cottage-game-aura" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.72" />
              <stop offset="65%" stopColor="#f472b6" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#f472b6" stopOpacity="0" />
            </radialGradient>
            <filter id="cottage-soft-glow" x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="cottage-icon-shadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#4a2816" floodOpacity="0.4" />
            </filter>
          </defs>

          {/* ==================== 區域 1：臥室（床 + 錢包） ==================== */}
          <g data-room="bedroom" data-highlighted={bedroomActive ? 'true' : 'false'}>
            {/* 臥室區域透視高亮框 */}
            <polygon
              points="0,248 338,242 504,454 696,592 668,722 252,854 0,664"
              fill={bedroomActive ? 'url(#cottage-bed-glow)' : 'none'}
              stroke={bedroomActive ? '#fbcfe8' : 'transparent'}
              strokeWidth={bedroomActive ? 4 : 0}
              strokeDasharray={bedroomActive ? '12 8' : undefined}
              pointerEvents="none"
            />

            {/* 核心互動物件：臥室的床 */}
            <g
              role="button"
              tabIndex={0}
              aria-label="臥室的床"
              aria-pressed={bedActive}
              data-object="bed"
              data-active={bedActive ? 'true' : 'false'}
              onClick={() => handleSelect('bed')}
              onKeyDown={handleKeyDown('bed')}
              onMouseEnter={() => setHoveredId('bed')}
              onMouseLeave={() => setHoveredId((h) => (h === 'bed' ? null : h))}
              className="cursor-pointer outline-none"
            >
              <polygon
                data-hitbox="bed"
                points="0,308 330,256 346,368 682,584 654,656 266,794 0,602"
                fill={
                  bedActive
                    ? 'rgba(251, 207, 232, 0.24)'
                    : bedHover
                      ? 'rgba(254, 243, 199, 0.14)'
                      : 'rgba(255, 255, 255, 0.001)'
                }
                stroke={bedActive ? '#fde047' : bedHover ? '#fef3c7' : 'transparent'}
                strokeWidth={bedActive ? 5 : bedHover ? 3 : 0}
                strokeLinejoin="round"
                filter={bedActive ? 'url(#cottage-soft-glow)' : undefined}
              />

              {/* 純圖標指示徽章：彎月與小星星（無文字） */}
              <g
                transform="translate(218, 466)"
                filter="url(#cottage-icon-shadow)"
                opacity={bedActive ? 1 : bedHover ? 0.96 : 0.84}
              >
                <circle
                  cx="0"
                  cy="0"
                  r={bedActive ? 30 : 25}
                  fill={bedActive ? '#fff7ed' : '#fff8ee'}
                  fillOpacity={bedActive ? 0.96 : 0.86}
                  stroke={bedActive ? '#f472b6' : '#8c5a3c'}
                  strokeWidth={bedActive ? 3.5 : 2.5}
                />
                {/* 彎月圖標 */}
                <path
                  d="M4 -12 A12 12 0 1 0 12 8 A9.5 9.5 0 1 1 4 -12 Z"
                  fill={bedActive ? '#f59e0b' : '#e08e45'}
                  stroke="#6b3f2b"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                {/* 小星星 */}
                <path
                  d="M9 -10 L11 -6 L15 -4 L11 -2 L9 2 L7 -2 L3 -4 L7 -6 Z"
                  fill="#f472b6"
                />
              </g>

              {/* 點擊臥室的床後的視覺高亮特效：星塵與暖色光暈 */}
              {bedActive && (
                <g pointerEvents="none" filter="url(#cottage-soft-glow)">
                  <ellipse cx="320" cy="540" rx="190" ry="90" fill="#f9a8d4" fillOpacity="0.16" />
                  <path
                    d="M118 338 L124 352 L138 358 L124 364 L118 378 L112 364 L98 358 L112 352 Z"
                    fill="#fef08a"
                  />
                  <path
                    d="M446 492 L451 504 L463 509 L451 514 L446 526 L441 514 L429 509 L441 504 Z"
                    fill="#fbcfe8"
                  />
                  <circle cx="282" cy="404" r="6" fill="#fef08a" opacity="0.92" />
                  <circle cx="386" cy="574" r="5" fill="#fbcfe8" opacity="0.9" />
                  <path
                    d="M520 554 C510 544 506 534 514 530 C518 528 521 531 523 534 C525 531 528 528 532 530 C540 534 536 544 523 554 Z"
                    fill="#f472b6"
                    opacity="0.92"
                  />
                </g>
              )}
            </g>

            {/* 互動物件：錢包（置於床頭櫃上，手繪風格純圖標） */}
            <g
              role="button"
              tabIndex={0}
              aria-label="錢包"
              aria-pressed={walletActive}
              data-object="wallet"
              data-active={walletActive ? 'true' : 'false'}
              onClick={() => handleSelect('wallet')}
              onKeyDown={handleKeyDown('wallet')}
              onMouseEnter={() => setHoveredId('wallet')}
              onMouseLeave={() => setHoveredId((h) => (h === 'wallet' ? null : h))}
              className="cursor-pointer outline-none"
            >
              <polygon
                data-hitbox="wallet"
                points="348,308 492,292 492,438 352,436"
                fill={
                  walletActive
                    ? 'rgba(253, 224, 71, 0.24)'
                    : walletHover
                      ? 'rgba(254, 243, 199, 0.16)'
                      : 'rgba(255, 255, 255, 0.001)'
                }
                stroke={walletActive ? '#fde047' : walletHover ? '#fde68a' : 'transparent'}
                strokeWidth={walletActive ? 4 : walletHover ? 2.5 : 0}
                strokeLinejoin="round"
              />
              {/* 融合房間畫風的可愛小皮革錢包圖標 */}
              <g transform="translate(422, 376)" filter="url(#cottage-icon-shadow)">
                <rect
                  x="-26"
                  y="-17"
                  width="52"
                  height="34"
                  rx="8"
                  fill={walletActive ? '#f59e0b' : '#c97b42'}
                  stroke="#6b3f2b"
                  strokeWidth="2.4"
                />
                {/* 粉色小卡片探頭 */}
                <rect
                  x="-16"
                  y="-24"
                  width="24"
                  height="11"
                  rx="3"
                  fill="#f9a8d4"
                  stroke="#6b3f2b"
                  strokeWidth="1.8"
                />
                {/* 縫線與金扣 */}
                <rect
                  x="-21"
                  y="-12"
                  width="42"
                  height="24"
                  rx="5"
                  fill="none"
                  stroke="#fde68a"
                  strokeOpacity="0.65"
                  strokeDasharray="4 3"
                  strokeWidth="1.4"
                />
                <rect
                  x="7"
                  y="-6"
                  width="20"
                  height="12"
                  rx="5"
                  fill="#eab308"
                  stroke="#6b3f2b"
                  strokeWidth="2"
                />
                <circle cx="15" cy="0" r="2.8" fill="#fef9c3" />
              </g>
              {walletActive && (
                <g pointerEvents="none" filter="url(#cottage-soft-glow)">
                  <path
                    d="M422 328 L426 338 L436 342 L426 346 L422 356 L418 346 L408 342 L418 338 Z"
                    fill="#fef08a"
                  />
                  <circle cx="384" cy="354" r="5" fill="#fde047" />
                  <circle cx="462" cy="350" r="4.5" fill="#fbcfe8" />
                </g>
              )}
            </g>
          </g>

          {/* ==================== 區域 2：書房（書桌 + 書桌遊戲選項） ==================== */}
          <g data-room="study" data-highlighted={studyActive ? 'true' : 'false'}>
            {/* 書房區域透視高亮框 */}
            <polygon
              points="434,244 822,208 818,414 558,484 438,402"
              fill={studyActive ? 'url(#cottage-study-glow)' : 'none'}
              stroke={studyActive ? '#fde047' : 'transparent'}
              strokeWidth={studyActive ? 4 : 0}
              strokeDasharray={studyActive ? '12 8' : undefined}
              pointerEvents="none"
            />

            {/* 互動物件：書桌 */}
            <g
              role="button"
              tabIndex={0}
              aria-label="書桌"
              aria-pressed={deskActive}
              data-object="desk"
              data-active={deskActive ? 'true' : 'false'}
              onClick={() => handleSelect('desk')}
              onKeyDown={handleKeyDown('desk')}
              onMouseEnter={() => setHoveredId('desk')}
              onMouseLeave={() => setHoveredId((h) => (h === 'desk' ? null : h))}
              className="cursor-pointer outline-none"
            >
              <polygon
                data-hitbox="desk"
                points="442,262 812,226 806,404 560,470 444,392"
                fill={
                  deskActive
                    ? 'rgba(253, 224, 71, 0.22)'
                    : deskHover
                      ? 'rgba(254, 243, 199, 0.14)'
                      : 'rgba(255, 255, 255, 0.001)'
                }
                stroke={deskActive ? '#fde047' : deskHover ? '#fef08a' : 'transparent'}
                strokeWidth={deskActive ? 4.5 : deskHover ? 2.5 : 0}
                strokeLinejoin="round"
                filter={deskActive ? 'url(#cottage-soft-glow)' : undefined}
              />
              {/* 桌燈開啟的柔暖光束 */}
              {deskActive && (
                <g pointerEvents="none">
                  <polygon points="658,158 538,318 764,312" fill="url(#cottage-lamp-beam)" />
                  <circle cx="654" cy="158" r="14" fill="#fef08a" opacity="0.82" filter="url(#cottage-soft-glow)" />
                  <path
                    d="M578 242 L582 250 L590 254 L582 258 L578 266 L574 258 L566 254 L574 250 Z"
                    fill="#fef08a"
                  />
                </g>
              )}
            </g>

            {/* 核心互動物件：書桌遊戲選項（純插畫風遊戲手把圖標，不顯示任何文字） */}
            <g
              role="button"
              tabIndex={0}
              aria-label="書桌遊戲選項"
              aria-pressed={deskGameActive}
              data-object="desk-game"
              data-option="game"
              data-active={deskGameActive ? 'true' : 'false'}
              onClick={() => handleSelect('desk-game')}
              onKeyDown={handleKeyDown('desk-game')}
              onMouseEnter={() => setHoveredId('desk-game')}
              onMouseLeave={() => setHoveredId((h) => (h === 'desk-game' ? null : h))}
              className="cursor-pointer outline-none"
            >
              {/* 點擊熱區 */}
              <rect
                data-hitbox="desk-game"
                x="574"
                y="196"
                width="126"
                height="98"
                rx="24"
                fill={
                  deskGameActive
                    ? 'rgba(196, 181, 253, 0.34)'
                    : deskGameHover
                      ? 'rgba(255, 247, 237, 0.28)'
                      : 'rgba(255, 255, 255, 0.001)'
                }
                stroke={deskGameActive ? '#fde047' : deskGameHover ? '#f9a8d4' : 'transparent'}
                strokeWidth={deskGameActive ? 4 : deskGameHover ? 2.5 : 0}
              />

              {/* 啟動時的發光遊戲光環 */}
              {deskGameActive && (
                <circle
                  cx="637"
                  cy="245"
                  r="58"
                  fill="url(#cottage-game-aura)"
                  pointerEvents="none"
                />
              )}

              {/* 圓潤溫馨插畫風遊戲手把／掌機圖標（完全無文字） */}
              <g
                transform={deskGameActive ? 'translate(637, 244) scale(1.1)' : deskGameHover ? 'translate(637, 245) scale(1.05)' : 'translate(637, 246)'}
                filter="url(#cottage-icon-shadow)"
              >
                {/* 柔光圓底徽章，與房間暖木色調融合 */}
                <circle
                  cx="0"
                  cy="0"
                  r="40"
                  fill={deskGameActive ? '#fff7ed' : '#fff4e6'}
                  fillOpacity={deskGameActive ? 0.98 : 0.9}
                  stroke={deskGameActive ? '#a855f7' : '#8c5a3c'}
                  strokeWidth={deskGameActive ? 3.5 : 2.6}
                />
                {/* 手把主體（粉紫奶油配色，呼應西雅立繪與暖色房間） */}
                <path
                  d="M-24 -6 C-24 -15 -16 -19 -8 -19 L8 -19 C16 -19 24 -15 24 -6 L28 11 C30 19 24 25 18 23 C14 22 11 16 8 13 L-8 13 C-11 16 -14 22 -18 23 C-24 25 -30 19 -28 11 Z"
                  fill={deskGameActive ? '#c4b5fd' : '#e9d5ff'}
                  stroke="#6b3f2b"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                {/* 中央發光迷你螢幕 */}
                <rect
                  x="-9"
                  y="-13"
                  width="18"
                  height="13"
                  rx="3.5"
                  fill={deskGameActive ? '#38bdf8' : '#7dd3fc'}
                  stroke="#6b3f2b"
                  strokeWidth="1.7"
                />
                {/* 螢幕裡的小愛心像素光點 */}
                <path
                  d="M0 -4 C-3 -6.5 -4.2 -8.8 -2.3 -10 C-1.2 -10.6 -0.3 -9.8 0 -9.1 C0.3 -9.8 1.2 -10.6 2.3 -10 C4.2 -8.8 3 -6.5 0 -4 Z"
                  fill="#fef08a"
                />
                {/* 左側十字方向鍵（純幾何矩形） */}
                <rect x="-21" y="-5" width="9" height="3.6" rx="1.4" fill="#6b3f2b" />
                <rect x="-18.3" y="-7.7" width="3.6" height="9" rx="1.4" fill="#6b3f2b" />
                {/* 右側彩色寶石圓鍵（純圓形，無英文字母） */}
                <circle cx="14.5" cy="-6.5" r="3" fill="#f472b6" stroke="#6b3f2b" strokeWidth="1.2" />
                <circle cx="20.5" cy="-1.5" r="3" fill="#fbbf24" stroke="#6b3f2b" strokeWidth="1.2" />
                <circle cx="14.5" cy="3.5" r="2.6" fill="#34d399" stroke="#6b3f2b" strokeWidth="1.2" />
              </g>

              {/* 啟動遊戲選項時的彩星與愛心特效 */}
              {deskGameActive && (
                <g pointerEvents="none" filter="url(#cottage-soft-glow)">
                  <path
                    d="M588 206 L592 215 L601 219 L592 223 L588 232 L584 223 L575 219 L584 215 Z"
                    fill="#fef08a"
                  />
                  <path
                    d="M686 200 L690 208 L698 211 L690 214 L686 222 L682 214 L674 211 L682 208 Z"
                    fill="#f472b6"
                  />
                  <path
                    d="M637 188 C629 180 626 172 632 169 C635 167.5 636.8 170 637 172 C637.2 170 639 167.5 642 169 C648 172 645 180 637 188 Z"
                    fill="#f472b6"
                  />
                  <circle cx="692" cy="272" r="4.5" fill="#7dd3fc" />
                  <circle cx="584" cy="274" r="4" fill="#c4b5fd" />
                </g>
              )}
            </g>
          </g>

          {/* ==================== 區域 3：浴室（小黃鴨浴缸 + 吹風機） ==================== */}
          <g data-room="bathroom" data-highlighted={bathroomActive ? 'true' : 'false'}>
            {/* 浴室區域透視高亮框 */}
            <polygon
              points="902,34 1146,20 1142,462 900,404"
              fill={bathroomActive ? 'url(#cottage-bath-glow)' : 'none'}
              stroke={bathroomActive ? '#7dd3fc' : 'transparent'}
              strokeWidth={bathroomActive ? 4 : 0}
              strokeDasharray={bathroomActive ? '12 8' : undefined}
              pointerEvents="none"
            />

            {/* 核心互動物件：浴室的小黃鴨浴缸 */}
            <g
              role="button"
              tabIndex={0}
              aria-label="浴室的浴缸"
              aria-pressed={bathtubActive}
              data-object="bathtub"
              data-active={bathtubActive ? 'true' : 'false'}
              onClick={() => handleSelect('bathtub')}
              onKeyDown={handleKeyDown('bathtub')}
              onMouseEnter={() => setHoveredId('bathtub')}
              onMouseLeave={() => setHoveredId((h) => (h === 'bathtub' ? null : h))}
              className="cursor-pointer outline-none"
            >
              <polygon
                data-hitbox="bathtub"
                points="1006,216 1102,212 1142,262 1134,394 1028,386 1004,302"
                fill={
                  bathtubActive
                    ? 'rgba(125, 211, 252, 0.28)'
                    : bathtubHover
                      ? 'rgba(224, 242, 254, 0.18)'
                      : 'rgba(255, 255, 255, 0.001)'
                }
                stroke={bathtubActive ? '#38bdf8' : bathtubHover ? '#bae6fd' : 'transparent'}
                strokeWidth={bathtubActive ? 5 : bathtubHover ? 3 : 0}
                strokeLinejoin="round"
                filter={bathtubActive ? 'url(#cottage-soft-glow)' : undefined}
              />

              {/* 純圖標指示：迷你泡泡群徽章（無文字） */}
              <g
                transform="translate(1078, 286)"
                filter="url(#cottage-icon-shadow)"
                opacity={bathtubActive ? 1 : bathtubHover ? 0.96 : 0.84}
              >
                <circle
                  cx="-8"
                  cy="4"
                  r="11"
                  fill="#e0f2fe"
                  fillOpacity="0.88"
                  stroke="#0284c7"
                  strokeWidth="2"
                />
                <circle cx="-11" cy="1" r="3" fill="#ffffff" />
                <circle
                  cx="10"
                  cy="-4"
                  r="8.5"
                  fill="#f0f9ff"
                  fillOpacity="0.92"
                  stroke="#38bdf8"
                  strokeWidth="1.8"
                />
                <circle cx="8" cy="-6.5" r="2.2" fill="#ffffff" />
                <circle
                  cx="4"
                  cy="12"
                  r="6"
                  fill="#fef08a"
                  fillOpacity="0.9"
                  stroke="#f59e0b"
                  strokeWidth="1.6"
                />
              </g>

              {/* 點擊浴缸後的視覺高亮特效：升騰泡泡、水氣與光暈 */}
              {bathtubActive && (
                <g pointerEvents="none" filter="url(#cottage-soft-glow)">
                  <circle cx="1046" cy="202" r="13" fill="#e0f2fe" fillOpacity="0.85" stroke="#7dd3fc" strokeWidth="2" />
                  <circle cx="1042" cy="198" r="3.5" fill="#ffffff" />
                  <circle cx="1096" cy="186" r="10" fill="#f0f9ff" fillOpacity="0.9" stroke="#38bdf8" strokeWidth="1.8" />
                  <circle cx="1076" cy="158" r="7.5" fill="#e0f2fe" fillOpacity="0.82" stroke="#bae6fd" strokeWidth="1.6" />
                  <circle cx="1122" cy="222" r="8.5" fill="#fef08a" fillOpacity="0.8" stroke="#fde047" strokeWidth="1.6" />
                  {/* 暖暖水氣曲線 */}
                  <path
                    d="M1032 238 Q1024 222 1034 208 Q1042 194 1032 178"
                    fill="none"
                    stroke="#ffffff"
                    strokeOpacity="0.78"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <path
                    d="M1114 236 Q1106 218 1116 202 Q1124 188 1114 172"
                    fill="none"
                    stroke="#bae6fd"
                    strokeOpacity="0.82"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </g>
              )}
            </g>

            {/* 互動物件：吹風機（置於浴室洗手台旁，純插畫風圖標） */}
            <g
              role="button"
              tabIndex={0}
              aria-label="吹風機"
              aria-pressed={hairdryerActive}
              data-object="hairdryer"
              data-active={hairdryerActive ? 'true' : 'false'}
              onClick={() => handleSelect('hairdryer')}
              onKeyDown={handleKeyDown('hairdryer')}
              onMouseEnter={() => setHoveredId('hairdryer')}
              onMouseLeave={() => setHoveredId((h) => (h === 'hairdryer' ? null : h))}
              className="cursor-pointer outline-none"
            >
              <polygon
                data-hitbox="hairdryer"
                points="906,184 1008,196 1006,368 906,356"
                fill={
                  hairdryerActive
                    ? 'rgba(249, 168, 212, 0.24)'
                    : hairdryerHover
                      ? 'rgba(255, 241, 242, 0.16)'
                      : 'rgba(255, 255, 255, 0.001)'
                }
                stroke={hairdryerActive ? '#f472b6' : hairdryerHover ? '#fbcfe8' : 'transparent'}
                strokeWidth={hairdryerActive ? 4 : hairdryerHover ? 2.5 : 0}
                strokeLinejoin="round"
              />
              {/* 融合畫風的可愛粉色吹風機圖標 */}
              <g transform="translate(956, 266)" filter="url(#cottage-icon-shadow)">
                <path
                  d="M-20 -11 L12 -11 C19 -11 23 -6 23 0 C23 6 19 11 12 11 L0 11 L3 27 C3.5 31 0.5 33 -3 33 L-9 33 C-12 33 -14 31 -14 27 L-15 11 L-20 11 Z"
                  fill={hairdryerActive ? '#ec4899' : '#f472b6'}
                  stroke="#6b3f2b"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                <rect x="-28" y="-9" width="8" height="18" rx="2.5" fill="#fff7ed" stroke="#6b3f2b" strokeWidth="1.8" />
                <circle cx="12" cy="0" r="5" fill="#be185d" stroke="#fbcfe8" strokeWidth="1.4" />
              </g>
              {hairdryerActive && (
                <g pointerEvents="none" filter="url(#cottage-soft-glow)">
                  <path d="M904 256 Q914 250 924 256" fill="none" stroke="#fef08a" strokeWidth="3.2" strokeLinecap="round" />
                  <path d="M898 267 Q910 261 922 267" fill="none" stroke="#bae6fd" strokeWidth="3.2" strokeLinecap="round" />
                  <path d="M904 278 Q914 272 924 278" fill="none" stroke="#fbcfe8" strokeWidth="3.2" strokeLinecap="round" />
                </g>
              )}
            </g>
          </g>

          {/* ==================== 區域 4：曬衣間／陽台（洗衣機 + 曬衣架） ==================== */}
          <g data-room="laundry" data-highlighted={laundryActive ? 'true' : 'false'}>
            {/* 曬衣間區域透視高亮框 */}
            <polygon
              points="1222,28 1580,68 1566,574 1218,518"
              fill={laundryActive ? 'url(#cottage-laundry-glow)' : 'none'}
              stroke={laundryActive ? '#6ee7b7' : 'transparent'}
              strokeWidth={laundryActive ? 4 : 0}
              strokeDasharray={laundryActive ? '12 8' : undefined}
              pointerEvents="none"
            />

            {/* 互動物件：洗衣機 */}
            <g
              role="button"
              tabIndex={0}
              aria-label="洗衣機"
              aria-pressed={washerActive}
              data-object="washer"
              data-active={washerActive ? 'true' : 'false'}
              onClick={() => handleSelect('washer')}
              onKeyDown={handleKeyDown('washer')}
              onMouseEnter={() => setHoveredId('washer')}
              onMouseLeave={() => setHoveredId((h) => (h === 'washer' ? null : h))}
              className="cursor-pointer outline-none"
            >
              <polygon
                data-hitbox="washer"
                points="1230,296 1424,290 1420,480 1322,534 1230,494"
                fill={
                  washerActive
                    ? 'rgba(110, 231, 183, 0.24)'
                    : washerHover
                      ? 'rgba(209, 250, 229, 0.16)'
                      : 'rgba(255, 255, 255, 0.001)'
                }
                stroke={washerActive ? '#34d399' : washerHover ? '#a7f3d0' : 'transparent'}
                strokeWidth={washerActive ? 4.5 : washerHover ? 2.5 : 0}
                strokeLinejoin="round"
                filter={washerActive ? 'url(#cottage-soft-glow)' : undefined}
              />
              {/* 洗衣機運轉泡泡特效 */}
              {washerActive && (
                <g pointerEvents="none" filter="url(#cottage-soft-glow)">
                  <circle cx="1376" cy="414" r="36" fill="#38bdf8" fillOpacity="0.22" stroke="#7dd3fc" strokeWidth="3" strokeDasharray="10 6" />
                  <circle cx="1364" cy="402" r="8" fill="#f0f9ff" opacity="0.92" />
                  <circle cx="1386" cy="396" r="10" fill="#e0f2fe" opacity="0.92" />
                  <circle cx="1388" cy="422" r="6" fill="#fef08a" opacity="0.9" />
                </g>
              )}
            </g>

            {/* 互動物件：曬衣架 */}
            <g
              role="button"
              tabIndex={0}
              aria-label="曬衣架"
              aria-pressed={clotheslineActive}
              data-object="clothesline"
              data-active={clotheslineActive ? 'true' : 'false'}
              onClick={() => handleSelect('clothesline')}
              onKeyDown={handleKeyDown('clothesline')}
              onMouseEnter={() => setHoveredId('clothesline')}
              onMouseLeave={() => setHoveredId((h) => (h === 'clothesline' ? null : h))}
              className="cursor-pointer outline-none"
            >
              <polygon
                data-hitbox="clothesline"
                points="1326,44 1554,78 1546,248 1348,208"
                fill={
                  clotheslineActive
                    ? 'rgba(253, 224, 71, 0.24)'
                    : clotheslineHover
                      ? 'rgba(254, 249, 195, 0.16)'
                      : 'rgba(255, 255, 255, 0.001)'
                }
                stroke={clotheslineActive ? '#fde047' : clotheslineHover ? '#fef08a' : 'transparent'}
                strokeWidth={clotheslineActive ? 4.5 : clotheslineHover ? 2.5 : 0}
                strokeLinejoin="round"
                filter={clotheslineActive ? 'url(#cottage-soft-glow)' : undefined}
              />
              {/* 陽光微風與星點 */}
              {clotheslineActive && (
                <g pointerEvents="none" filter="url(#cottage-soft-glow)">
                  <path d="M1350 132 Q1382 118 1414 132" fill="none" stroke="#fef08a" strokeWidth="3.5" strokeLinecap="round" />
                  <path d="M1446 168 Q1478 154 1510 168" fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
                  <path
                    d="M1432 94 L1436 104 L1446 108 L1436 112 L1432 122 L1428 112 L1418 108 L1428 104 Z"
                    fill="#fef08a"
                  />
                  <circle cx="1518" cy="118" r="5" fill="#fde047" />
                </g>
              )}
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
};

export default CottageBackground;
