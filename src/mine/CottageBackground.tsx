import React, { useState } from 'react';
import { COTTAGE_INTERACTION_MOTIONS, COTTAGE_STAND_ANCHOR } from './cottageMotion';
import './cottageAnimations.css';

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
  onReturnToCenter?: () => void;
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
 * 第 4 階段「角色移動與互動動畫」透視房間背景與 2D 物件互動圖層：
 * - 以畫室繪製之 16:9 暖色立繪風透視房間插畫為底，搭配有框木質視窗與 3D 透視景深
 * - 8 大互動物件具備精準透視多邊形點擊熱區與專屬 2D 動態互動動畫（躺床、泡澡、玩遊戲、讀書、拿錢包、吹頭髮、洗衣服、曬衣）
 * - 互動進行中顯示木地板腳步星點軌跡、中央木地板返回熱區與純圖標返回按鈕，點擊即可讓西雅平滑走回房間中央木地板
 * - 全場景與互動控制維持純圖片／純圖標介面，不顯示任何可見文字
 */
export const CottageBackground: React.FC<CottageBackgroundProps> = ({
  open,
  activeObjectId: controlledActiveId,
  onObjectInteract,
  onReturnToCenter,
}) => {
  const [internalActiveId, setInternalActiveId] = useState<CottageObjectId | null>(null);
  const [hoveredId, setHoveredId] = useState<CottageObjectId | null>(null);

  if (!open) return null;

  const activeId = controlledActiveId !== undefined ? controlledActiveId : internalActiveId;
  const activeObj = activeId ? COTTAGE_OBJECTS[activeId] : null;
  const activeRoomId = activeObj?.roomId ?? null;
  const activeMotion = activeId ? COTTAGE_INTERACTION_MOTIONS[activeId] : null;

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

  const handleReturnToCenter = () => {
    if (!activeId) return;
    if (controlledActiveId === undefined) {
      setInternalActiveId(null);
    }
    if (onReturnToCenter) {
      onReturnToCenter();
    } else if (onObjectInteract && activeObj) {
      onObjectInteract(activeObj);
    } else {
      const seiaApi =
        typeof window !== 'undefined'
          ? (window as { seia?: { say?: (text: string) => Promise<unknown> } }).seia
          : undefined;
      if (typeof seiaApi?.say === 'function') {
        void seiaApi.say('走回房間中央的木地板囉喵～');
      }
    }
  };

  const handleKeyDown = (id: CottageObjectId) => (e: React.KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleSelect(id);
    }
  };

  const handleReturnKeyDown = (e: React.KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleReturnToCenter();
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

  // 計算從中央木地板前往目前互動物件的柔和腳步星點路徑
  const trailDots = activeMotion
    ? [0.22, 0.44, 0.66, 0.85].map((t, idx) => ({
        cx: Math.round(COTTAGE_STAND_ANCHOR.x + (activeMotion.floorPoint.x - COTTAGE_STAND_ANCHOR.x) * t),
        cy: Math.round(COTTAGE_STAND_ANCHOR.y + (activeMotion.floorPoint.y - COTTAGE_STAND_ANCHOR.y) * t),
        r: 7 - idx * 0.9,
        delay: `${(idx * 0.14).toFixed(2)}s`,
      }))
    : [];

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

        {/* 上層：透視多邊形點擊熱區、2D 真實互動動畫與純圖標返回熱區（零可見文字） */}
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
              <stop offset="0%" stopColor="#fef08a" stopOpacity="0.65" />
              <stop offset="65%" stopColor="#fde68a" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="cottage-game-aura" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.74" />
              <stop offset="65%" stopColor="#f472b6" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#f472b6" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="cottage-floor-home-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.6" />
              <stop offset="70%" stopColor="#f59e0b" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="cottage-sun-ray" x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
            </linearGradient>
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

          {/* 互動移動時的暖木地板腳步星點軌跡與目標光環 */}
          {activeMotion && (
            <g pointerEvents="none" data-cottage-effect="walk-trail">
              {trailDots.map((dot, idx) => (
                <circle
                  key={`trail-${idx}`}
                  cx={dot.cx}
                  cy={dot.cy}
                  r={dot.r}
                  fill="#fef3c7"
                  fillOpacity="0.82"
                  stroke="#f59e0b"
                  strokeWidth="1.8"
                  className="cottage-anim-glow-breathe"
                  style={{ animationDelay: dot.delay }}
                />
              ))}
              <ellipse
                cx={activeMotion.floorPoint.x}
                cy={activeMotion.floorPoint.y}
                rx="46"
                ry="15"
                fill="none"
                stroke="#fef08a"
                strokeWidth="3"
                strokeDasharray="10 7"
                opacity="0.72"
              >
                <animate attributeName="rx" values="40;50;40" dur="1.8s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.45;0.88;0.45" dur="1.8s" repeatCount="indefinite" />
              </ellipse>
            </g>
          )}

          {/* 中央木地板返回熱區（互動中顯示溫柔貓掌歸位光環，點擊走回原位） */}
          {activeId && (
            <g
              role="button"
              tabIndex={0}
              data-floor="center-floor"
              data-return="true"
              data-action="return"
              aria-label="回到中央木地板"
              onClick={handleReturnToCenter}
              onKeyDown={handleReturnKeyDown}
              className="cursor-pointer outline-none"
            >
              <ellipse
                data-hitbox="center-floor"
                cx={COTTAGE_STAND_ANCHOR.x}
                cy={COTTAGE_STAND_ANCHOR.y - 8}
                rx="82"
                ry="34"
                fill="url(#cottage-floor-home-glow)"
                stroke="#fde68a"
                strokeWidth="3"
                strokeDasharray="10 6"
              >
                <animate attributeName="opacity" values="0.65;1;0.65" dur="1.9s" repeatCount="indefinite" />
              </ellipse>
              {/* 純圖標小貓掌歸位記號（無文字） */}
              <g
                transform={`translate(${COTTAGE_STAND_ANCHOR.x}, ${COTTAGE_STAND_ANCHOR.y - 10})`}
                filter="url(#cottage-icon-shadow)"
              >
                <ellipse cx="0" cy="5" rx="11" ry="8" fill="#fff7ed" stroke="#8c5a3c" strokeWidth="2" />
                <circle cx="-11" cy="-6" r="4.2" fill="#fff7ed" stroke="#8c5a3c" strokeWidth="1.8" />
                <circle cx="-3.5" cy="-10" r="4.5" fill="#fff7ed" stroke="#8c5a3c" strokeWidth="1.8" />
                <circle cx="5.5" cy="-9.5" r="4.5" fill="#fff7ed" stroke="#8c5a3c" strokeWidth="1.8" />
                <circle cx="12.5" cy="-4.5" r="4" fill="#fff7ed" stroke="#8c5a3c" strokeWidth="1.8" />
              </g>
            </g>
          )}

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
                <path
                  d="M4 -12 A12 12 0 1 0 12 8 A9.5 9.5 0 1 1 4 -12 Z"
                  fill={bedActive ? '#f59e0b' : '#e08e45'}
                  stroke="#6b3f2b"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <path
                  d="M9 -10 L11 -6 L15 -4 L11 -2 L9 2 L7 -2 L3 -4 L7 -6 Z"
                  fill="#f472b6"
                />
              </g>

              {/* 2D 真實互動動畫：躺床小憩（柔和被窩起伏、飄升彎月夢泡、床頭暖燈光暈與愛心） */}
              {bedActive && (
                <g
                  pointerEvents="none"
                  data-interaction-anim="bed"
                  data-cottage-animation="bed"
                  filter="url(#cottage-soft-glow)"
                >
                  {/* 床頭暖燈呼吸光暈 */}
                  <circle cx="402" cy="316" r="62" fill="#fef08a" fillOpacity="0.28" className="cottage-anim-glow-breathe" />
                  {/* 被窩暖色呼吸光場 */}
                  <ellipse cx="320" cy="540" rx="200" ry="96" fill="#f9a8d4" fillOpacity="0.2">
                    <animate attributeName="ry" values="90;102;90" dur="2.8s" repeatCount="indefinite" />
                  </ellipse>
                  {/* 漂浮夢境大彎月與星星氣泡 */}
                  <g className="cottage-anim-bubble-float">
                    <circle cx="192" cy="376" r="24" fill="#fffbeb" fillOpacity="0.82" stroke="#f9a8d4" strokeWidth="2.5" />
                    <path
                      d="M196 364 A11 11 0 1 0 203 383 A8.5 8.5 0 1 1 196 364 Z"
                      fill="#f59e0b"
                    />
                    <circle cx="242" cy="404" r="10" fill="#fff7ed" fillOpacity="0.78" stroke="#fbcfe8" strokeWidth="2" />
                    <circle cx="272" cy="430" r="6" fill="#fef08a" />
                  </g>
                  {/* 閃爍夢境星塵 */}
                  <g className="cottage-anim-star-pulse">
                    <path
                      d="M118 338 L124 352 L138 358 L124 364 L118 378 L112 364 L98 358 L112 352 Z"
                      fill="#fef08a"
                    />
                    <path
                      d="M446 492 L451 504 L463 509 L451 514 L446 526 L441 514 L429 509 L441 504 Z"
                      fill="#fbcfe8"
                    />
                  </g>
                  {/* 飄動小愛心 */}
                  <g className="cottage-anim-heart-pop">
                    <path
                      d="M520 554 C510 544 506 534 514 530 C518 528 521 531 523 534 C525 531 528 528 532 530 C540 534 536 544 523 554 Z"
                      fill="#f472b6"
                      opacity="0.95"
                    />
                    <path
                      d="M352 464 C344 456 342 448 348 445 C351 443.5 352.5 446 353 448 C353.5 446 355 443.5 358 445 C364 448 362 456 353 464 Z"
                      fill="#fda4af"
                    />
                  </g>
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

              {/* 2D 真實互動動畫：拿錢包數零用錢（金幣跳躍、卡片探出與閃亮星輝） */}
              {walletActive && (
                <g
                  pointerEvents="none"
                  data-interaction-anim="wallet"
                  data-cottage-animation="wallet"
                  filter="url(#cottage-soft-glow)"
                >
                  {/* 向上躍起旋轉的金幣群 */}
                  <g className="cottage-anim-coin-hop">
                    <circle cx="394" cy="330" r="13" fill="#fde047" stroke="#92400e" strokeWidth="2.4" />
                    <circle cx="394" cy="330" r="7" fill="none" stroke="#fef9c3" strokeWidth="1.8" />
                    <circle cx="436" cy="316" r="15" fill="#facc15" stroke="#92400e" strokeWidth="2.4" />
                    <path
                      d="M436 308 L438.5 313.5 L444 316 L438.5 318.5 L436 324 L433.5 318.5 L428 316 L433.5 313.5 Z"
                      fill="#fef9c3"
                    />
                    <circle cx="468" cy="338" r="10.5" fill="#fef08a" stroke="#b45309" strokeWidth="2" />
                  </g>
                  {/* 探出閃亮的粉色小卡 */}
                  <rect x="404" y="340" width="28" height="15" rx="4" fill="#f472b6" stroke="#6b3f2b" strokeWidth="2">
                    <animateTransform
                      attributeName="transform"
                      type="translate"
                      values="0 0; 0 -10; 0 0"
                      dur="1.2s"
                      repeatCount="indefinite"
                    />
                  </rect>
                  <g className="cottage-anim-star-pulse">
                    <path
                      d="M368 312 L372 322 L382 326 L372 330 L368 340 L364 330 L354 326 L364 322 Z"
                      fill="#fef08a"
                    />
                    <path
                      d="M478 300 L481 308 L489 311 L481 314 L478 322 L475 314 L467 311 L475 308 Z"
                      fill="#fbcfe8"
                    />
                  </g>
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
              {/* 2D 真實互動動畫：點亮桌燈讀書（呼吸暖光束、翻頁亮光與馬克杯熱氣） */}
              {deskActive && (
                <g pointerEvents="none" data-interaction-anim="desk" data-cottage-animation="desk">
                  <polygon
                    points="658,158 524,332 778,324"
                    fill="url(#cottage-lamp-beam)"
                    className="cottage-anim-glow-breathe"
                  />
                  <circle cx="654" cy="158" r="16" fill="#fef08a" opacity="0.88" filter="url(#cottage-soft-glow)">
                    <animate attributeName="r" values="14;20;14" dur="1.8s" repeatCount="indefinite" />
                  </circle>
                  {/* 咖啡馬克杯嫋嫋熱氣 */}
                  <g className="cottage-anim-steam-rise">
                    <path d="M572 258 Q566 244 574 232" fill="none" stroke="#fff7ed" strokeWidth="3" strokeLinecap="round" />
                    <path d="M584 254 Q578 240 586 226" fill="none" stroke="#fef08a" strokeWidth="2.6" strokeLinecap="round" />
                  </g>
                  {/* 筆記本閃耀星塵 */}
                  <g className="cottage-anim-star-pulse">
                    <path
                      d="M642 266 L646 276 L656 280 L646 284 L642 294 L638 284 L628 280 L638 276 Z"
                      fill="#fef08a"
                    />
                    <circle cx="688" cy="252" r="5" fill="#fed7aa" />
                  </g>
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
                  r="64"
                  fill="url(#cottage-game-aura)"
                  className="cottage-anim-glow-breathe"
                  pointerEvents="none"
                />
              )}

              {/* 圓潤溫馨插畫風遊戲手把／掌機圖標（完全無文字） */}
              <g
                transform={
                  deskGameActive
                    ? 'translate(637, 244) scale(1.1)'
                    : deskGameHover
                      ? 'translate(637, 245) scale(1.05)'
                      : 'translate(637, 246)'
                }
                filter="url(#cottage-icon-shadow)"
              >
                <circle
                  cx="0"
                  cy="0"
                  r="40"
                  fill={deskGameActive ? '#fff7ed' : '#fff4e6'}
                  fillOpacity={deskGameActive ? 0.98 : 0.9}
                  stroke={deskGameActive ? '#a855f7' : '#8c5a3c'}
                  strokeWidth={deskGameActive ? 3.5 : 2.6}
                />
                <path
                  d="M-24 -6 C-24 -15 -16 -19 -8 -19 L8 -19 C16 -19 24 -15 24 -6 L28 11 C30 19 24 25 18 23 C14 22 11 16 8 13 L-8 13 C-11 16 -14 22 -18 23 C-24 25 -30 19 -28 11 Z"
                  fill={deskGameActive ? '#c4b5fd' : '#e9d5ff'}
                  stroke="#6b3f2b"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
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
                <path
                  d="M0 -4 C-3 -6.5 -4.2 -8.8 -2.3 -10 C-1.2 -10.6 -0.3 -9.8 0 -9.1 C0.3 -9.8 1.2 -10.6 2.3 -10 C4.2 -8.8 3 -6.5 0 -4 Z"
                  fill="#fef08a"
                />
                <rect x="-21" y="-5" width="9" height="3.6" rx="1.4" fill="#6b3f2b" />
                <rect x="-18.3" y="-7.7" width="3.6" height="9" rx="1.4" fill="#6b3f2b" />
                <circle cx="14.5" cy="-6.5" r="3" fill="#f472b6" stroke="#6b3f2b" strokeWidth="1.2" />
                <circle cx="20.5" cy="-1.5" r="3" fill="#fbbf24" stroke="#6b3f2b" strokeWidth="1.2" />
                <circle cx="14.5" cy="3.5" r="2.6" fill="#34d399" stroke="#6b3f2b" strokeWidth="1.2" />
              </g>

              {/* 2D 真實互動動畫：玩遊戲（全息浮空螢幕波紋、跳動愛心、彩星連擊與能量圈） */}
              {deskGameActive && (
                <g
                  pointerEvents="none"
                  data-interaction-anim="desk-game"
                  data-cottage-animation="desk-game"
                  filter="url(#cottage-soft-glow)"
                >
                  {/* 浮空脈動電玩能量光圈 */}
                  <ellipse cx="637" cy="245" rx="68" ry="52" fill="none" stroke="#c084fc" strokeWidth="3.2" strokeDasharray="14 10">
                    <animateTransform
                      attributeName="transform"
                      type="rotate"
                      from="0 637 245"
                      to="360 637 245"
                      dur="6s"
                      repeatCount="indefinite"
                    />
                  </ellipse>
                  {/* 迷你浮空遊戲投影畫面（純幾何星星方塊，零文字） */}
                  <g>
                    <animateTransform
                      attributeName="transform"
                      type="translate"
                      values="0 0; 0 -8; 0 0"
                      dur="1.1s"
                      repeatCount="indefinite"
                    />
                    <rect x="602" y="138" width="70" height="44" rx="10" fill="#1e1b4b" fillOpacity="0.72" stroke="#a855f7" strokeWidth="2.6" />
                    <rect x="612" y="150" width="12" height="12" rx="2.5" fill="#f472b6" />
                    <rect x="630" y="148" width="12" height="12" rx="2.5" fill="#38bdf8" />
                    <rect x="648" y="154" width="12" height="12" rx="2.5" fill="#fde047" />
                    <line x1="612" y1="172" x2="660" y2="172" stroke="#34d399" strokeWidth="3.5" strokeLinecap="round" />
                  </g>
                  {/* 彈出彩星與愛心 */}
                  <g className="cottage-anim-star-pulse">
                    <path
                      d="M582 200 L586 209 L595 213 L586 217 L582 226 L578 217 L569 213 L578 209 Z"
                      fill="#fef08a"
                    />
                    <path
                      d="M694 196 L698 204 L706 207 L698 210 L694 218 L690 210 L682 207 L690 204 Z"
                      fill="#f472b6"
                    />
                  </g>
                  <g className="cottage-anim-heart-pop">
                    <path
                      d="M637 124 C628 115 625 107 631 103 C634 101 636.8 104 637 106 C637.2 104 640 101 643 103 C649 107 646 115 637 124 Z"
                      fill="#f472b6"
                    />
                    <circle cx="696" cy="272" r="5.5" fill="#7dd3fc" />
                    <circle cx="578" cy="274" r="5" fill="#c4b5fd" />
                  </g>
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

              {/* 2D 真實互動動畫：泡泡浴（水面波紋擴散、成串飄升泡泡、搖曳小黃鴨與暖氣蒸騰） */}
              {bathtubActive && (
                <g
                  pointerEvents="none"
                  data-interaction-anim="bathtub"
                  data-cottage-animation="bathtub"
                  filter="url(#cottage-soft-glow)"
                >
                  {/* 水面擴散波紋 */}
                  <ellipse cx="1078" cy="296" rx="44" ry="14" fill="none" stroke="#ffffff" strokeWidth="3" opacity="0.85">
                    <animate attributeName="rx" values="28;50;28" dur="2s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.9;0.25;0.9" dur="2s" repeatCount="indefinite" />
                  </ellipse>
                  {/* 飄升七彩泡泡群 */}
                  <g className="cottage-anim-bubble-float">
                    <circle cx="1044" cy="198" r="14" fill="#e0f2fe" fillOpacity="0.88" stroke="#38bdf8" strokeWidth="2.2" />
                    <circle cx="1040" cy="193" r="3.8" fill="#ffffff" />
                    <circle cx="1098" cy="182" r="11" fill="#f0f9ff" fillOpacity="0.92" stroke="#38bdf8" strokeWidth="2" />
                    <circle cx="1074" cy="150" r="8.5" fill="#e0f2fe" fillOpacity="0.85" stroke="#bae6fd" strokeWidth="1.8" />
                    <circle cx="1124" cy="218" r="9.5" fill="#fef08a" fillOpacity="0.86" stroke="#fde047" strokeWidth="1.8" />
                  </g>
                  {/* 漂浮搖曳迷你小黃鴨 */}
                  <g transform="translate(1056, 286)">
                    <animateTransform
                      attributeName="transform"
                      type="translate"
                      values="1056 286; 1062 280; 1056 286"
                      dur="1.6s"
                      repeatCount="indefinite"
                    />
                    <ellipse cx="0" cy="6" rx="12" ry="7" fill="#fde047" stroke="#854d0e" strokeWidth="1.8" />
                    <circle cx="-5" cy="-2" r="7" fill="#facc15" stroke="#854d0e" strokeWidth="1.8" />
                    <polygon points="-11,-2 -17,0 -11,3" fill="#fb923c" />
                  </g>
                  {/* 暖暖蒸騰水氣 */}
                  <g className="cottage-anim-steam-rise">
                    <path
                      d="M1032 238 Q1022 220 1034 204 Q1044 188 1032 170"
                      fill="none"
                      stroke="#ffffff"
                      strokeOpacity="0.86"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M1114 236 Q1104 216 1116 200 Q1126 184 1114 166"
                      fill="none"
                      stroke="#bae6fd"
                      strokeOpacity="0.88"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  </g>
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
                {hairdryerActive && (
                  <animateTransform
                    attributeName="transform"
                    type="translate"
                    values="956 266; 959 264; 956 266"
                    dur="0.28s"
                    repeatCount="indefinite"
                  />
                )}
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

              {/* 2D 真實互動動畫：吹頭髮（流動暖風波紋、鏡面閃耀光澤與蓬鬆星塵） */}
              {hairdryerActive && (
                <g
                  pointerEvents="none"
                  data-interaction-anim="hairdryer"
                  data-cottage-animation="hairdryer"
                  filter="url(#cottage-soft-glow)"
                >
                  {/* 橢圓浴室鏡面閃光掃過 */}
                  <ellipse cx="932" cy="128" rx="34" ry="56" fill="#fff7ed" fillOpacity="0.22" className="cottage-anim-glow-breathe" />
                  <line x1="910" y1="158" x2="956" y2="96" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity="0.78">
                    <animate attributeName="opacity" values="0.2;0.95;0.2" dur="1.4s" repeatCount="indefinite" />
                  </line>
                  {/* 動態吹出之暖呼呼風流線 */}
                  <g className="cottage-anim-wind-flow">
                    <path d="M876 254 Q894 244 912 254 Q920 258 926 254" fill="none" stroke="#fef08a" strokeWidth="3.8" strokeLinecap="round" />
                    <path d="M866 268 Q888 258 908 268 Q918 272 926 268" fill="none" stroke="#bae6fd" strokeWidth="3.8" strokeLinecap="round" />
                    <path d="M878 282 Q896 272 914 282 Q920 286 926 282" fill="none" stroke="#fbcfe8" strokeWidth="3.8" strokeLinecap="round" />
                    <circle cx="860" cy="258" r="5" fill="#fef08a" />
                    <circle cx="854" cy="276" r="4.5" fill="#fbcfe8" />
                  </g>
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

              {/* 2D 真實互動動畫：洗衣服（旋轉滾筒內槽、翻滾衣物色塊、震動波紋與飄出香氛泡泡） */}
              {washerActive && (
                <g
                  pointerEvents="none"
                  data-interaction-anim="washer"
                  data-cottage-animation="washer"
                  filter="url(#cottage-soft-glow)"
                >
                  {/* 滾筒旋轉水流與翻滾衣物 */}
                  <g>
                    <animateTransform
                      attributeName="transform"
                      type="rotate"
                      from="0 1376 414"
                      to="360 1376 414"
                      dur="1.2s"
                      repeatCount="indefinite"
                    />
                    <circle
                      cx="1376"
                      cy="414"
                      r="38"
                      fill="#38bdf8"
                      fillOpacity="0.28"
                      stroke="#7dd3fc"
                      strokeWidth="3.5"
                      strokeDasharray="14 8"
                    />
                    <path d="M1354 402 Q1376 390 1396 408 Q1382 426 1358 418 Z" fill="#f9a8d4" fillOpacity="0.88" />
                    <path d="M1364 426 Q1388 438 1398 418 Q1380 412 1364 426 Z" fill="#fde047" fillOpacity="0.88" />
                    <circle cx="1364" cy="398" r="7.5" fill="#ffffff" opacity="0.92" />
                    <circle cx="1390" cy="426" r="6" fill="#e0f2fe" opacity="0.92" />
                  </g>
                  {/* 運轉震動小音波線 */}
                  <path d="M1222 362 Q1212 384 1222 406" fill="none" stroke="#6ee7b7" strokeWidth="3.5" strokeLinecap="round" className="cottage-anim-glow-breathe" />
                  <path d="M1432 356 Q1442 378 1432 400" fill="none" stroke="#7dd3fc" strokeWidth="3.5" strokeLinecap="round" className="cottage-anim-glow-breathe" />
                  {/* 飄出柔軟精香氛泡泡 */}
                  <g className="cottage-anim-bubble-float">
                    <circle cx="1312" cy="276" r="11" fill="#e0f2fe" fillOpacity="0.88" stroke="#38bdf8" strokeWidth="2" />
                    <circle cx="1352" cy="256" r="13" fill="#d1fae5" fillOpacity="0.88" stroke="#34d399" strokeWidth="2" />
                    <circle cx="1392" cy="272" r="8.5" fill="#fef08a" fillOpacity="0.86" stroke="#facc15" strokeWidth="1.8" />
                  </g>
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

              {/* 2D 真實互動動畫：曬衣服（陽光斜射光束、迎風擺盪衣物輪廓、微風絲帶與清新星芒） */}
              {clotheslineActive && (
                <g
                  pointerEvents="none"
                  data-interaction-anim="clothesline"
                  data-cottage-animation="clothesline"
                  filter="url(#cottage-soft-glow)"
                >
                  {/* 陽台暖陽斜射光束 */}
                  <polygon points="1576,20 1446,42 1326,246 1510,278" fill="url(#cottage-sun-ray)" className="cottage-anim-glow-breathe" />
                  {/* 隨微風輕輕鐘擺搖晃的衣物輪廓 */}
                  <g className="cottage-anim-clothes-sway">
                    <path
                      d="M1374 88 L1404 94 L1412 152 L1366 146 Z"
                      fill="#ffffff"
                      fillOpacity="0.34"
                      stroke="#fef08a"
                      strokeWidth="2.6"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M1426 98 L1462 104 L1468 176 L1420 168 Z"
                      fill="#fef08a"
                      fillOpacity="0.32"
                      stroke="#fde047"
                      strokeWidth="2.6"
                      strokeLinejoin="round"
                    />
                  </g>
                  {/* 流動微風波紋 */}
                  <g className="cottage-anim-wind-flow">
                    <path d="M1344 134 Q1380 116 1418 134" fill="none" stroke="#fef08a" strokeWidth="3.6" strokeLinecap="round" />
                    <path d="M1442 172 Q1478 154 1518 172" fill="none" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" />
                  </g>
                  {/* 清爽閃耀星點 */}
                  <g className="cottage-anim-star-pulse">
                    <path
                      d="M1432 90 L1436 100 L1446 104 L1436 108 L1432 118 L1428 108 L1418 104 L1428 100 Z"
                      fill="#fef08a"
                    />
                    <path
                      d="M1516 112 L1520 120 L1528 123 L1520 126 L1516 134 L1512 126 L1504 123 L1512 120 Z"
                      fill="#ffffff"
                    />
                  </g>
                </g>
              )}
            </g>
          </g>
        </svg>

        {/* 純圖標返回控制按鈕（互動中浮現於木框左下角，零可見文字） */}
        {activeId && (
          <button
            type="button"
            data-testid="cottage-return-button"
            data-return="true"
            data-action="return"
            data-cottage-controls="return"
            aria-label="結束互動並返回中央木地板"
            title="回到中央木地板"
            onClick={handleReturnToCenter}
            className="no-drag absolute z-20 bottom-3.5 left-3.5 w-11 h-11 rounded-full flex items-center justify-center bg-[#fff7ed]/92 hover:bg-[#fef3c7] border-2 border-[#b7794d] shadow-[0_6px_18px_rgba(45,22,10,0.45)] transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer cottage-anim-return-pulse"
          >
            <svg viewBox="0 0 36 36" className="w-6 h-6 pointer-events-none" aria-hidden="true">
              {/* 彎曲返回箭頭圖標 */}
              <path
                d="M14 11 L7 18 L14 25"
                fill="none"
                stroke="#7c4a32"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M9 18 H22 C26.4 18 29 20.6 29 24.5 C29 27.5 27 29.5 23.5 30"
                fill="none"
                stroke="#7c4a32"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              {/* 暖色星星點綴 */}
              <circle cx="26" cy="10" r="3" fill="#f59e0b" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
};

export default CottageBackground;
