import React from 'react';
import type { CottageObjectId } from './CottageBackground';
import './cottageAnimations.css';

export interface CottageSeiaOverlayProps {
  open: boolean;
  activeObjectId: CottageObjectId | null;
}

/**
 * 貼合西雅立繪的 2D 互動道具與姿勢視覺覆蓋層（純 SVG 圖形與動畫，零文字）。
 * - 待機站立於木地板時：繪製柔和腳底接觸陰影，融入 3D 透視地板光影
 * - 與房內 8 大物件互動時：疊加對應 2D 道具與即時動態特效（蓋棉被、泡泡浴小黃鴨、
 *   遊戲愛心連擊、書桌星光、錢包跳動金幣、吹風機暖風、洗衣泡泡、曬衣微風陽光）
 */
export const CottageSeiaOverlay: React.FC<CottageSeiaOverlayProps> = ({ open, activeObjectId }) => {
  if (!open) return null;

  const poseKey = activeObjectId ?? 'idle';

  return (
    <div
      data-testid="cottage-seia-overlay"
      data-cottage-pose={poseKey}
      data-seia-pose={poseKey}
      data-cottage-interaction={activeObjectId ?? 'none'}
      className="absolute inset-0 z-30 pointer-events-none select-none overflow-visible"
    >
      <svg
        viewBox="0 0 220 300"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="seia-floor-shadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#4a2511" stopOpacity="0.42" />
            <stop offset="68%" stopColor="#5a2e16" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#5a2e16" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="seia-duvet-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff3e6" />
            <stop offset="55%" stopColor="#fce1d4" />
            <stop offset="100%" stopColor="#f4bfd0" />
          </linearGradient>
          <linearGradient id="seia-bath-foam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#e0f2fe" stopOpacity="0.88" />
          </linearGradient>
          <radialGradient id="seia-game-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#f472b6" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* 腳底透視木地板接觸陰影 */}
        <ellipse cx="110" cy="289" rx="64" ry="13" fill="url(#seia-floor-shadow)" />

        {/* 1. 臥室的床：蓋上蓬鬆暖色小棉被 + 漂浮彎月與夢境星光 */}
        {activeObjectId === 'bed' && (
          <g data-interaction-scene="bed">
            {/* 柔和蓬鬆棉被蓋住下半身 */}
            <path
              d="M28 214 Q68 188 110 198 Q154 208 192 192 L202 276 Q156 292 110 288 Q62 292 18 274 Z"
              fill="url(#seia-duvet-grad)"
              stroke="#7c4a32"
              strokeWidth="3"
              strokeLinejoin="round"
            >
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 0; 0 -3; 0 0"
                dur="2.8s"
                repeatCount="indefinite"
              />
            </path>
            {/* 棉被折邊花紋 */}
            <path
              d="M32 224 Q70 202 110 212 Q152 220 190 206"
              fill="none"
              stroke="#f9a8d4"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.85"
            />
            {/* 夢境彎月與漂浮星星（零文字） */}
            <g className="cottage-anim-star-pulse">
              <path
                d="M174 52 A14 14 0 1 0 186 74 A11 11 0 1 1 174 52 Z"
                fill="#fef08a"
                stroke="#854d0e"
                strokeWidth="1.8"
              />
            </g>
            <g className="cottage-anim-bubble-float">
              <path
                d="M150 38 L153 45 L160 48 L153 51 L150 58 L147 51 L140 48 L147 45 Z"
                fill="#fbcfe8"
              />
              <circle cx="192" cy="40" r="4.5" fill="#fef08a" />
            </g>
            <g className="cottage-anim-heart-pop">
              <path
                d="M44 82 C36 74 33 66 39 62 C42 60 44 63 44 65 C44 63 46 60 49 62 C55 66 52 74 44 82 Z"
                fill="#f472b6"
              />
            </g>
          </g>
        )}

        {/* 2. 浴室的浴缸：暖呼呼泡泡雲朵、漂浮小黃鴨與上升水氣 */}
        {activeObjectId === 'bathtub' && (
          <g data-interaction-scene="bathtub">
            {/* 浴缸泡泡覆蓋前景 */}
            <g>
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 0; 0 -4; 0 0"
                dur="2.1s"
                repeatCount="indefinite"
              />
              <ellipse cx="110" cy="246" rx="88" ry="30" fill="url(#seia-bath-foam)" stroke="#7dd3fc" strokeWidth="2.5" />
              <circle cx="48" cy="232" r="22" fill="#ffffff" stroke="#bae6fd" strokeWidth="2" />
              <circle cx="84" cy="222" r="24" fill="#f0f9ff" stroke="#bae6fd" strokeWidth="2" />
              <circle cx="128" cy="224" r="25" fill="#ffffff" stroke="#bae6fd" strokeWidth="2" />
              <circle cx="168" cy="232" r="21" fill="#f0f9ff" stroke="#bae6fd" strokeWidth="2" />
              {/* 漂浮迷你小黃鴨 */}
              <g transform="translate(154, 212)">
                <ellipse cx="0" cy="9" rx="14" ry="9" fill="#fde047" stroke="#854d0e" strokeWidth="2" />
                <circle cx="-6" cy="-2" r="9" fill="#facc15" stroke="#854d0e" strokeWidth="2" />
                <polygon points="-14,-2 -21,1 -14,4" fill="#fb923c" stroke="#854d0e" strokeWidth="1.4" />
                <circle cx="-9" cy="-4" r="1.6" fill="#422006" />
              </g>
            </g>
            {/* 飄升七彩泡泡 */}
            <g className="cottage-anim-bubble-float">
              <circle cx="38" cy="116" r="11" fill="#e0f2fe" fillOpacity="0.82" stroke="#38bdf8" strokeWidth="2" />
              <circle cx="35" cy="112" r="3" fill="#ffffff" />
              <circle cx="182" cy="92" r="13" fill="#f0f9ff" fillOpacity="0.86" stroke="#7dd3fc" strokeWidth="2" />
              <circle cx="178" cy="88" r="3.5" fill="#ffffff" />
              <circle cx="166" cy="56" r="7.5" fill="#fef08a" fillOpacity="0.78" stroke="#facc15" strokeWidth="1.6" />
            </g>
            {/* 暖暖水氣曲線 */}
            <g className="cottage-anim-steam-rise">
              <path d="M52 78 Q45 64 54 50" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
              <path d="M174 146 Q182 130 172 114" fill="none" stroke="#bae6fd" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
            </g>
          </g>
        )}

        {/* 3. 書桌遊戲選項：全息電玩光環、像素愛心與節奏火花 */}
        {activeObjectId === 'desk-game' && (
          <g data-interaction-scene="desk-game">
            <circle cx="110" cy="150" r="88" fill="url(#seia-game-glow)" className="cottage-anim-glow-breathe" />
            {/* 彩色幾何按鍵氣泡與像素愛心 */}
            <g className="cottage-anim-heart-pop">
              <path
                d="M42 74 C33 65 30 57 36 53 C39 51 41.5 54 42 56 C42.5 54 45 51 48 53 C54 57 51 65 42 74 Z"
                fill="#f472b6"
                stroke="#fff1f2"
                strokeWidth="1.5"
              />
              <path
                d="M178 68 C170 60 168 53 173 49 C176 47 177.8 50 178 52 C178.2 50 180 47 183 49 C188 53 186 60 178 68 Z"
                fill="#c084fc"
                stroke="#faf5ff"
                strokeWidth="1.5"
              />
            </g>
            <g className="cottage-anim-star-pulse">
              <path
                d="M188 128 L192 138 L202 142 L192 146 L188 156 L184 146 L174 142 L184 138 Z"
                fill="#fef08a"
              />
              <path
                d="M28 142 L31 150 L39 153 L31 156 L28 164 L25 156 L17 153 L25 150 Z"
                fill="#38bdf8"
              />
            </g>
            {/* 漂浮迷你遊戲寶石圓鍵 */}
            <g>
              <animateTransform
                attributeName="transform"
                type="translate"
                values="0 0; 0 -6; 0 0"
                dur="0.8s"
                repeatCount="indefinite"
              />
              <circle cx="34" cy="196" r="7" fill="#f472b6" stroke="#ffffff" strokeWidth="2" />
              <circle cx="190" cy="192" r="7" fill="#34d399" stroke="#ffffff" strokeWidth="2" />
              <circle cx="176" cy="212" r="6" fill="#fbbf24" stroke="#ffffff" strokeWidth="2" />
            </g>
          </g>
        )}

        {/* 4. 書桌：暖燈讀書光環與閃爍筆記星點 */}
        {activeObjectId === 'desk' && (
          <g data-interaction-scene="desk">
            <ellipse cx="110" cy="118" rx="92" ry="74" fill="#fef08a" fillOpacity="0.16" className="cottage-anim-glow-breathe" />
            <g className="cottage-anim-star-pulse">
              <path d="M40 72 L44 82 L54 86 L44 90 L40 100 L36 90 L26 86 L36 82 Z" fill="#fde047" />
              <path d="M180 86 L183 94 L191 97 L183 100 L180 108 L177 100 L169 97 L177 94 Z" fill="#fed7aa" />
            </g>
            {/* 漂浮小書本圖標 */}
            <g transform="translate(174, 178)">
              <animateTransform
                attributeName="transform"
                type="translate"
                values="174 178; 174 170; 174 178"
                dur="2s"
                repeatCount="indefinite"
              />
              <path
                d="M-18 -8 Q-9 -14 0 -8 Q9 -14 18 -8 L18 10 Q9 4 0 10 Q-9 4 -18 10 Z"
                fill="#fffbeb"
                stroke="#78350f"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <line x1="0" y1="-8" x2="0" y2="10" stroke="#92400e" strokeWidth="1.8" />
            </g>
          </g>
        )}

        {/* 5. 錢包：開合皮革小錢包與跳躍發光金幣 */}
        {activeObjectId === 'wallet' && (
          <g data-interaction-scene="wallet">
            {/* 手邊皮革錢包道具 */}
            <g transform="translate(168, 190)">
              <g>
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  values="-6 0 0; 8 0 0; -6 0 0"
                  dur="1.5s"
                  repeatCount="indefinite"
                />
                <rect x="-24" y="-15" width="48" height="30" rx="7" fill="#d97706" stroke="#6b3f2b" strokeWidth="2.4" />
                <rect x="-14" y="-22" width="22" height="10" rx="3" fill="#f9a8d4" stroke="#6b3f2b" strokeWidth="1.8" />
                <rect x="6" y="-5" width="18" height="10" rx="4" fill="#facc15" stroke="#6b3f2b" strokeWidth="1.8" />
                <circle cx="14" cy="0" r="2.5" fill="#fef9c3" />
              </g>
            </g>
            {/* 跳躍閃亮金幣與星光 */}
            <g className="cottage-anim-coin-hop">
              <circle cx="164" cy="144" r="10" fill="#fde047" stroke="#b45309" strokeWidth="2" />
              <circle cx="164" cy="144" r="5.5" fill="none" stroke="#fef9c3" strokeWidth="1.6" />
              <circle cx="188" cy="126" r="7.5" fill="#facc15" stroke="#b45309" strokeWidth="1.8" />
              <circle cx="144" cy="122" r="6.5" fill="#fef08a" stroke="#d97706" strokeWidth="1.6" />
            </g>
            <g className="cottage-anim-star-pulse">
              <path d="M44 90 L47 98 L55 101 L47 104 L44 112 L41 104 L33 101 L41 98 Z" fill="#fef08a" />
            </g>
          </g>
        )}

        {/* 6. 吹風機：可愛粉色吹風機與暖呼呼氣流波紋 */}
        {activeObjectId === 'hairdryer' && (
          <g data-interaction-scene="hairdryer">
            {/* 懸浮運作中的粉色吹風機 */}
            <g transform="translate(182, 134)">
              <g>
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  values="-5 0 0; 4 0 0; -5 0 0"
                  dur="0.45s"
                  repeatCount="indefinite"
                />
                <path
                  d="M-18 -10 L10 -10 C16 -10 20 -5 20 0 C20 5 16 10 10 10 L0 10 L2 24 C2.5 28 0 30 -3 30 L-8 30 C-11 30 -12.5 28 -12.5 24 L-13 10 L-18 10 Z"
                  fill="#ec4899"
                  stroke="#6b3f2b"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                <rect x="-25" y="-8" width="7" height="16" rx="2.5" fill="#fff7ed" stroke="#6b3f2b" strokeWidth="1.8" />
                <circle cx="10" cy="0" r="4.5" fill="#be185d" stroke="#fbcfe8" strokeWidth="1.4" />
              </g>
            </g>
            {/* 暖風波紋吹拂頭髮 */}
            <g className="cottage-anim-wind-flow">
              <path d="M148 118 Q130 110 112 118 Q96 124 82 116" fill="none" stroke="#fef08a" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M150 134 Q130 126 108 134 Q88 140 72 132" fill="none" stroke="#bae6fd" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M146 150 Q128 142 110 150 Q94 156 80 148" fill="none" stroke="#fbcfe8" strokeWidth="3" strokeLinecap="round" />
              <circle cx="64" cy="124" r="4.5" fill="#fef08a" />
              <circle cx="52" cy="142" r="3.5" fill="#fbcfe8" />
            </g>
          </g>
        )}

        {/* 7. 洗衣機：旋轉香氛泡泡環與潔淨星芒 */}
        {activeObjectId === 'washer' && (
          <g data-interaction-scene="washer">
            <g className="cottage-anim-drum-spin">
              <circle
                cx="110"
                cy="160"
                r="76"
                fill="none"
                stroke="#7dd3fc"
                strokeWidth="3.5"
                strokeDasharray="16 14"
                opacity="0.72"
              />
              <circle cx="110" cy="84" r="7" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.8" />
              <circle cx="186" cy="160" r="6" fill="#a7f3d0" stroke="#10b981" strokeWidth="1.8" />
              <circle cx="34" cy="160" r="6.5" fill="#fef08a" stroke="#f59e0b" strokeWidth="1.8" />
            </g>
            <g className="cottage-anim-bubble-float">
              <circle cx="44" cy="96" r="10" fill="#e0f2fe" fillOpacity="0.88" stroke="#38bdf8" strokeWidth="2" />
              <circle cx="176" cy="108" r="11" fill="#d1fae5" fillOpacity="0.88" stroke="#34d399" strokeWidth="2" />
              <circle cx="164" cy="70" r="6.5" fill="#ffffff" stroke="#7dd3fc" strokeWidth="1.6" />
            </g>
          </g>
        )}

        {/* 8. 曬衣架：陽光光束、柔和微風絲帶與清爽衣夾星光 */}
        {activeObjectId === 'clothesline' && (
          <g data-interaction-scene="clothesline">
            <g className="cottage-anim-glow-breathe">
              <polygon points="150,8 214,26 176,178 106,158" fill="#fef08a" fillOpacity="0.24" />
            </g>
            {/* 飄盪微風線條 */}
            <g className="cottage-anim-clothes-sway">
              <path d="M24 94 Q52 80 82 94" fill="none" stroke="#fef08a" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M138 78 Q166 64 196 78" fill="none" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
              {/* 可愛迷你衣夾小掛飾 */}
              <rect x="36" y="106" width="8" height="18" rx="3" fill="#f59e0b" stroke="#78350f" strokeWidth="1.6" />
              <rect x="176" y="92" width="8" height="18" rx="3" fill="#fb7185" stroke="#881337" strokeWidth="1.6" />
            </g>
            <g className="cottage-anim-star-pulse">
              <path d="M180 48 L184 58 L194 62 L184 66 L180 76 L176 66 L166 62 L176 58 Z" fill="#fef08a" />
              <path d="M44 62 L47 70 L55 73 L47 76 L44 84 L41 76 L33 73 L41 70 Z" fill="#ffffff" />
            </g>
          </g>
        )}
      </svg>
    </div>
  );
};

export default CottageSeiaOverlay;
