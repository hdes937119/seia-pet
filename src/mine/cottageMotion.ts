import type { PetStateId } from '../components/pet/petStates';
import type { CottageObjectId } from './CottageBackground';

export interface CottageInteractionMotion {
  /** 1600x900 透視房間地板目標座標（用於腳步星點軌跡與陰影對齊） */
  floorPoint: { x: number; y: number };
  /** 角色水平定位：距離舞台右側的百分比（100 - xPct） */
  rightPct: number;
  /** 角色垂直定位：距離舞台底部的百分比 */
  bottomPct: number;
  /** 3D 透視景深縮放（前排物件較大、浴室與陽台深處較小） */
  scale: number;
  /** 對話框展開時同步微調之縮放比例 */
  chatScale: number;
  /** 互動姿勢微幅傾角（度） */
  rotateDeg: number;
  /** 對應西雅真實分圖層立繪表情與姿勢狀態 */
  petState: PetStateId;
  /** 專屬互動身體律動 CSS class */
  poseClass: string;
}

export interface CottageCharacterPlacement {
  right: string;
  bottom: string;
  scale: number;
  rotate: number;
  poseId: CottageObjectId | 'idle' | 'default';
  petState: PetStateId | null;
  poseClass: string;
}

/** 對應 a-20261203-021954.boxes.json 的 standAnchor (0.53, 0.86) */
export const COTTAGE_STAND_ANCHOR = {
  x: 848,
  y: 774,
  rightPct: 47,
  chatRightPct: 50,
  bottomPct: 8,
} as const;

export const COTTAGE_INTERACTION_MOTIONS: Record<CottageObjectId, CottageInteractionMotion> = {
  bed: {
    floorPoint: { x: 356, y: 656 },
    rightPct: 79,
    bottomPct: 24,
    scale: 0.78,
    chatScale: 0.7,
    rotateDeg: -6,
    petState: 'exhausted',
    poseClass: 'cottage-anim-pose-bed',
  },
  wallet: {
    floorPoint: { x: 468, y: 508 },
    rightPct: 71,
    bottomPct: 36,
    scale: 0.68,
    chatScale: 0.62,
    rotateDeg: -2,
    petState: 'confused',
    poseClass: 'cottage-anim-pose-wallet',
  },
  desk: {
    floorPoint: { x: 618, y: 472 },
    rightPct: 61,
    bottomPct: 39,
    scale: 0.66,
    chatScale: 0.6,
    rotateDeg: 1,
    petState: 'gemini_web',
    poseClass: 'cottage-anim-pose-desk',
  },
  'desk-game': {
    floorPoint: { x: 678, y: 526 },
    rightPct: 57,
    bottomPct: 34,
    scale: 0.71,
    chatScale: 0.64,
    rotateDeg: -2,
    petState: 'gaming',
    poseClass: 'cottage-anim-pose-desk-game',
  },
  hairdryer: {
    floorPoint: { x: 944, y: 448 },
    rightPct: 41,
    bottomPct: 43,
    scale: 0.61,
    chatScale: 0.56,
    rotateDeg: 3,
    petState: 'shy',
    poseClass: 'cottage-anim-pose-hairdryer',
  },
  bathtub: {
    floorPoint: { x: 1072, y: 434 },
    rightPct: 33,
    bottomPct: 45,
    scale: 0.58,
    chatScale: 0.53,
    rotateDeg: -1,
    petState: 'loving',
    poseClass: 'cottage-anim-pose-bathtub',
  },
  washer: {
    floorPoint: { x: 1276, y: 558 },
    rightPct: 20,
    bottomPct: 32,
    scale: 0.67,
    chatScale: 0.61,
    rotateDeg: 2,
    petState: 'happy',
    poseClass: 'cottage-anim-pose-washer',
  },
  clothesline: {
    floorPoint: { x: 1396, y: 422 },
    rightPct: 13,
    bottomPct: 46,
    scale: 0.63,
    chatScale: 0.57,
    rotateDeg: -3,
    petState: 'proud',
    poseClass: 'cottage-anim-pose-clothesline',
  },
};

function makeClampedRight(rightPct: number): string {
  return `clamp(4px, calc(${rightPct}% - var(--pet-w) / 2), calc(100% - var(--pet-w) - 4px))`;
}

/**
 * 計算西雅桌寵本體在透視房間內的平滑定位、景深縮放與互動姿勢。
 */
export function getCottageCharacterPlacement(
  cottageOpen: boolean,
  activeObjectId: CottageObjectId | null,
  isChatOpen: boolean,
): CottageCharacterPlacement {
  if (!cottageOpen) {
    return {
      right: '8px',
      bottom: '8px',
      scale: 1,
      rotate: 0,
      poseId: 'default',
      petState: null,
      poseClass: '',
    };
  }

  if (!activeObjectId) {
    const idleRightPct = isChatOpen ? COTTAGE_STAND_ANCHOR.chatRightPct : COTTAGE_STAND_ANCHOR.rightPct;
    return {
      right: makeClampedRight(idleRightPct),
      bottom: `${COTTAGE_STAND_ANCHOR.bottomPct}%`,
      scale: isChatOpen ? 0.76 : 0.82,
      rotate: 0,
      poseId: 'idle',
      petState: null,
      poseClass: '',
    };
  }

  const cfg = COTTAGE_INTERACTION_MOTIONS[activeObjectId];
  return {
    right: makeClampedRight(cfg.rightPct),
    bottom: `${cfg.bottomPct}%`,
    scale: isChatOpen ? cfg.chatScale : cfg.scale,
    rotate: cfg.rotateDeg,
    poseId: activeObjectId,
    petState: cfg.petState,
    poseClass: cfg.poseClass,
  };
}
