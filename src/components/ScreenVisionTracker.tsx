import { titleOrName } from '../persona';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Monitor,
  Play,
  Square,
  RefreshCw,
  Eye,
  ImagePlus,
  Zap,
  Clock,
  XCircle,
} from 'lucide-react';
import { ScreenActivity, PersonalityConfig, MemoryKeyword, GeminiModelOption } from '../types';
import { getClientTime } from '../utils/clientTime';
import { setLiveFrameGetter } from '../liveFrame';

const GAME_COOLDOWN_KEY = 'gemini_twin_cat_game_cooldown';
const LIVE_MODE_KEY = 'gemini_twin_cat_live_commentary';
const SCREEN_COOLDOWN_KEY = 'gemini_twin_cat_screen_cooldown';
const VISION_V2_KEY = 'gemini_twin_cat_vision_v2';
/** 實況模式生效的畫面：遊戲、影片（11/10） */
const isLiveActivity = (a: ScreenActivity | null) => isGamingActivity(a) || a?.category === 'video';
const isGamingActivity = (a: ScreenActivity | null) =>
  a?.category === 'gaming' || a?.appContext === 'gaming';

/**
 * 畫面變化偵測（借 dsh-see-now 的想法，程式自己寫）：
 * 每秒把畫面縮成 64×36 打一個「變化分數」（0～255，靜止畫面 0、滑鼠移動不到 1、換一張圖幾十分）。
 *  - 重大時刻：分數超過門檻，而且比「最近的平均」高很多 → 換地圖、Boss 出場、死掉…
 *    聲光很強的遊戲平均本來就高，一直閃不會被當成重大時刻；觸發後 3 秒內不重複算。
 *  - 慢慢變：小變化一直累加，超過一定量就存一格，慢慢走的畫面也不會漏。
 * 打遊戲時：冷卻到了，有重大時刻才搭話；一直沒有的話，等到「保底時間」才看一次。
 * 送圖：只拼有變化的那幾格（格數不固定），只有一個重大時刻時改送那一刻的完整大圖（場景模式）。
 */
const PACE_KEY = 'gemini_twin_cat_vision_pace';
type VisionPace = 'calm' | 'normal' | 'dense';
const PACE: Record<VisionPace, { cutAbs: number; spike: number; drift: number; fallbackMul: number; label: string }> = {
  // 11/15：保底時間縮短（普通：遊戲冷卻 2 分鐘 × 1.25 ≈ 2.5 分鐘；以前 × 2.5 ＝ 5 分鐘，POE 這種一直在動的畫面常常等到保底才看）
  calm: { cutAbs: 20, spike: 3, drift: 90, fallbackMul: 2, label: '安靜' },
  normal: { cutAbs: 12, spike: 2.5, drift: 60, fallbackMul: 1.25, label: '普通' },
  dense: { cutAbs: 7, spike: 2, drift: 36, fallbackMul: 1, label: '密集' },
};
const SAMPLE_MS = 1000;
// 12/7：打遊戲時（後端省電模式，或她看出是遊戲畫面）改成 3 秒拍一張，讓顯卡留給遊戲
const GAME_SAMPLE_MS = 3000;
// 每次拍的照片長寬不超過這個（送去分析的圖本來就最大 768）
const SNAP_MAX = 768;
const CUT_REFRACTORY_MS = 3000;
// 11/15 另外兩種重大時刻（畫面一直在動的遊戲，「這一秒比平常動很多」很難成立）：
// 1. 畫面變暗又亮回來（讀圖、傳送、死亡）：亮度掉到 DARK_LUMA 以下，再回到 BRIGHT_LUMA 以上
const DARK_LUMA = 24;
const BRIGHT_LUMA = 45;
// 2. 整體換了樣子（新地圖、新場景）：最近 5 秒和 15～25 秒前的 3×3 格平均顏色差很多
const SHIFT_DIST = 18;
const SHIFT_REFRACTORY_MS = 30_000;
const WARMUP_SAMPLES = 4;
const MAX_KEPT = 9;
const SKIP_RETRY_MS = 30_000;

interface KeptFrame {
  canvas: HTMLCanvasElement;
  at: number;
  cut: boolean;
}

interface VisualPack {
  image: string;
  kind: 'grid' | 'scene';
  frames: number;
  note: string;
}

interface ScreenVisionTrackerProps {
  personality: PersonalityConfig;
  permanentMemories: MemoryKeyword[];
  onActivityDetected: (activity: ScreenActivity) => void;
  isAutoTracking: boolean;
  onToggleAutoTracking: (enabled: boolean) => void;
  interruptSignal?: number; // Increments whenever user interrupts or sends a chat message
  preferredModel?: GeminiModelOption;
}

export const ScreenVisionTracker: React.FC<ScreenVisionTrackerProps> = ({
  personality,
  permanentMemories,
  onActivityDetected,
  isAutoTracking,
  onToggleAutoTracking,
  interruptSignal = 0,
  preferredModel = 'auto',
}) => {
  // 12/7：stream 只代表「螢幕共享開著」；畫面改成每次取樣時拍一張（snapNow），不再開擷取串流
  const [stream, setStream] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastActivity, setLastActivity] = useState<ScreenActivity | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [lastUsedModel, setLastUsedModel] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  // 一般畫面多久最多聊一次（11/10：記住設定，以前每次重開都回到 5 分鐘）
  // 11/21 主人（省額度）：預設改成一般 10 分鐘、遊戲 5 分鐘；以前存的是舊預設（5 分鐘／2 分鐘以下）就跟著改一次
  const [cooldownSec, setCooldownSec] = useState<number>(() => {
    try {
      if (!localStorage.getItem(VISION_V2_KEY)) {
        localStorage.setItem(VISION_V2_KEY, '1');
        if ((Number(localStorage.getItem(SCREEN_COOLDOWN_KEY)) || 300) <= 300) localStorage.setItem(SCREEN_COOLDOWN_KEY, '600');
        if ((Number(localStorage.getItem(GAME_COOLDOWN_KEY)) || 120) <= 120) localStorage.setItem(GAME_COOLDOWN_KEY, '300');
      }
      return Number(localStorage.getItem(SCREEN_COOLDOWN_KEY)) || 600;
    } catch {
      return 600;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(SCREEN_COOLDOWN_KEY, String(cooldownSec));
    } catch {
      // ignore
    }
  }, [cooldownSec]);
  const cooldownRef = useRef({ normal: cooldownSec, game: 300 });
  // 打遊戲時當遊戲夥伴：聊得比較勤（預設 2 分鐘），可以另外設定
  const [gameCooldownSec, setGameCooldownSec] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(GAME_COOLDOWN_KEY)) || 300;
    } catch {
      return 300;
    }
  });
  const [isGamingNow, setIsGamingNow] = useState(false);
  // 實況模式：遊戲畫面時不等主人回應也會吐槽（頻率照遊戲冷卻時間）
  const [liveMode, setLiveMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LIVE_MODE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const liveModeRef = useRef(liveMode);
  useEffect(() => {
    liveModeRef.current = liveMode;
    try {
      localStorage.setItem(LIVE_MODE_KEY, liveMode ? '1' : '0');
    } catch {
      // ignore
    }
  }, [liveMode]);
  const [pace, setPace] = useState<VisionPace>(() => {
    try {
      const v = localStorage.getItem(PACE_KEY);
      return v === 'calm' || v === 'dense' ? v : 'normal';
    } catch {
      return 'normal';
    }
  });
  const paceRef = useRef<VisionPace>(pace);
  useEffect(() => {
    paceRef.current = pace;
    try {
      localStorage.setItem(PACE_KEY, pace);
    } catch {
      // ignore
    }
  }, [pace]);
  const [waitingHighlight, setWaitingHighlight] = useState(false);
  useEffect(() => {
    cooldownRef.current = { normal: cooldownSec, game: gameCooldownSec };
  }, [cooldownSec, gameCooldownSec]);
  useEffect(() => {
    try {
      localStorage.setItem(GAME_COOLDOWN_KEY, String(gameCooldownSec));
    } catch {
      // ignore
    }
  }, [gameCooldownSec]);
  const [remainingCooldownSec, setRemainingCooldownSec] = useState<number>(0);

  // 最新拍到的螢幕照片畫在這張 canvas 上（也是面板裡的預覽）
  const previewRef = useRef<HTMLCanvasElement>(null);
  const snapReadyRef = useRef(false);
  const snapBusyRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const diffCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isAnalyzingRef = useRef(false);
  const lastAnalyzeTimeRef = useRef<number>(0);
  const hasDoneFirstTriggerRef = useRef<boolean>(false);
  const lastThumbPixelsRef = useRef<Uint8ClampedArray | null>(null);
  const lastActivityRef = useRef<ScreenActivity | null>(null);
  const personalityRef = useRef<PersonalityConfig>(personality);
  const permanentMemoriesRef = useRef<MemoryKeyword[]>(permanentMemories);
  const onActivityDetectedRef = useRef(onActivityDetected);
  const preferredModelRef = useRef<GeminiModelOption>(preferredModel);
  const visionAbortRef = useRef<AbortController | null>(null);
  // 變化偵測（見檔案開頭的說明）：上一次取樣的小圖、最近的平均分數、存下來的格子
  const scoreCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevScorePixelsRef = useRef<Uint8ClampedArray | null>(null);
  const baselineRef = useRef<number>(0);
  const sampleCountRef = useRef<number>(0);
  const driftAccRef = useRef<number>(0);
  const lastCutAtRef = useRef<number>(0);
  // 11/15：亮度和 3×3 格平均顏色（偵測變暗又亮回來、整體換場景）
  const lumaRef = useRef<number>(0);
  const lumaBaseRef = useRef<number>(0);
  const darkSinceRef = useRef<number>(0);
  const gridHistRef = useRef<Array<{ at: number; grid: Float32Array }>>([]);
  const lastShiftAtRef = useRef<number>(0);
  const keptRef = useRef<KeptFrame[]>([]);
  const lastCutFullRef = useRef<{ at: number; data: string } | null>(null);
  const retryAtRef = useRef<number>(0);
  // 用 ref 存串流，讓 onended 這類事件回呼永遠拿到最新的串流（避免抓到舊的 null）
  const streamRef = useRef<boolean>(false);
  const onToggleAutoTrackingRef = useRef(onToggleAutoTracking);

  useEffect(() => {
    onToggleAutoTrackingRef.current = onToggleAutoTracking;
  }, [onToggleAutoTracking]);

  useEffect(() => {
    personalityRef.current = personality;
  }, [personality]);

  useEffect(() => {
    permanentMemoriesRef.current = permanentMemories;
  }, [permanentMemories]);

  useEffect(() => {
    onActivityDetectedRef.current = onActivityDetected;
  }, [onActivityDetected]);

  useEffect(() => {
    preferredModelRef.current = preferredModel;
  }, [preferredModel]);

  // Immediately abort any in-flight vision analysis if the user interrupts or sends a chat message
  useEffect(() => {
    if (interruptSignal > 0 && visionAbortRef.current) {
      visionAbortRef.current.abort();
      visionAbortRef.current = null;
      isAnalyzingRef.current = false;
      setIsAnalyzing(false);
    }
  }, [interruptSignal]);

  const abortCurrentAnalysis = () => {
    if (visionAbortRef.current) {
      visionAbortRef.current.abort();
      visionAbortRef.current = null;
    }
    isAnalyzingRef.current = false;
    setIsAnalyzing(false);
  };

  /** 最新拍到的照片（還沒拍到回傳 null） */
  const frameSrc = (): { el: HTMLCanvasElement; w: number; h: number } | null => {
    const c = previewRef.current;
    if (!c || !snapReadyRef.current || !c.width || !c.height) return null;
    return { el: c, w: c.width, h: c.height };
  };

  /** 跟主程式要一張現在的螢幕照片，畫到 previewRef 上；成功回傳 true */
  const snapNow = useCallback(async (): Promise<boolean> => {
    const api = (window as any).electronAPI;
    const c = previewRef.current;
    if (!api?.snapScreen || !c || snapBusyRef.current) return false;
    snapBusyRef.current = true;
    try {
      const buf = await api.snapScreen(SNAP_MAX, SNAP_MAX);
      if (!buf) return false;
      const bmp = await createImageBitmap(new Blob([buf], { type: 'image/jpeg' }));
      if (c.width !== bmp.width || c.height !== bmp.height) {
        c.width = bmp.width;
        c.height = bmp.height;
      }
      c.getContext('2d')?.drawImage(bmp, 0, 0);
      bmp.close();
      snapReadyRef.current = true;
      return true;
    } catch (e) {
      console.warn('[螢幕] 拍照失敗：', e);
      return false;
    } finally {
      snapBusyRef.current = false;
    }
  }, []);

  const captureFrame = useCallback((): string | null => {
    const src = frameSrc();
    if (!src || !canvasRef.current) return null;
    const video = src.el;
    const canvas = canvasRef.current;

    const vw = src.w;
    const vh = src.h;
    if (!vw || !vh) return null;

    const maxDim = 768;
    let width = vw;
    let height = vh;

    if (width > maxDim || height > maxDim) {
      if (width > height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.75);
  }, []);

  // 讓聊天送出時可以當場抓一張現在的畫面（只在共享＋自動觀察開著時）
  useEffect(() => {
    if (!stream || !isAutoTracking) {
      setLiveFrameGetter(null);
      return;
    }
    setLiveFrameGetter(() => captureFrame());
    return () => setLiveFrameGetter(null);
  }, [stream, isAutoTracking, captureFrame]);

  const resetChangeTracking = useCallback(() => {
    prevScorePixelsRef.current = null;
    lumaBaseRef.current = 0;
    darkSinceRef.current = 0;
    gridHistRef.current = [];
    lastShiftAtRef.current = 0;
    baselineRef.current = 0;
    sampleCountRef.current = 0;
    driftAccRef.current = 0;
    lastCutAtRef.current = 0;
    keptRef.current = [];
    lastCutFullRef.current = null;
    retryAtRef.current = 0;
  }, []);

  /** 跟上一秒比，算畫面變化分數（0～255）；畫面還沒準備好回傳 null */
  const scoreFrame = useCallback((): number | null => {
    const src = frameSrc();
    if (!src) return null;
    const video = src.el;
    if (!scoreCanvasRef.current) scoreCanvasRef.current = document.createElement('canvas');
    const c = scoreCanvasRef.current;
    const w = 64;
    const h = 36;
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, w, h);
    const cur = ctx.getImageData(0, 0, w, h).data;
    const prev = prevScorePixelsRef.current;
    prevScorePixelsRef.current = new Uint8ClampedArray(cur);
    if (!prev) return null;
    // 亮度和 3×3 格平均顏色（這一格就算，跟上一格無關）
    {
      const grid = new Float32Array(27);
      const cnt = new Float32Array(9);
      let lum = 0;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const g = Math.min(2, Math.floor((y * 3) / h)) * 3 + Math.min(2, Math.floor((x * 3) / w));
          grid[g * 3] += cur[i];
          grid[g * 3 + 1] += cur[i + 1];
          grid[g * 3 + 2] += cur[i + 2];
          cnt[g]++;
          lum += 0.299 * cur[i] + 0.587 * cur[i + 1] + 0.114 * cur[i + 2];
        }
      for (let g = 0; g < 9; g++) for (let k = 0; k < 3; k++) grid[g * 3 + k] /= Math.max(1, cnt[g]);
      lumaRef.current = lum / (w * h);
      const hist = gridHistRef.current;
      hist.push({ at: Date.now(), grid });
      while (hist.length && Date.now() - hist[0].at > 30_000) hist.shift();
    }
    let sum = 0;
    for (let i = 0; i < cur.length; i += 4) {
      const dr = Math.abs(cur[i] - prev[i]);
      const dg = Math.abs(cur[i + 1] - prev[i + 1]);
      const db = Math.abs(cur[i + 2] - prev[i + 2]);
      const dy = Math.abs(0.299 * (cur[i] - prev[i]) + 0.587 * (cur[i + 1] - prev[i + 1]) + 0.114 * (cur[i + 2] - prev[i + 2]));
      // 亮度變化佔一半、顏色變化佔一半
      sum += 0.5 * dy + (dr + dg + db) / 6;
    }
    return sum / (w * h);
  }, []);

  /** 存一格（384 寬的小圖）；超過 9 格先丟最舊的「慢慢變」格子，重大時刻盡量留著 */
  const keepFrame = useCallback((cut: boolean) => {
    const src = frameSrc();
    if (!src) return;
    const video = src.el;
    const w = 384;
    const h = Math.round((src.h * w) / src.w);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const list = [...keptRef.current, { canvas: c, at: Date.now(), cut }];
    while (list.length > MAX_KEPT) {
      const i = list.findIndex((f) => !f.cut);
      list.splice(i >= 0 ? i : 0, 1);
    }
    keptRef.current = list;
  }, []);

  /** 把上次分析之後存下來的格子打包：3 格以上拼圖（格數不固定）；只有一個重大時刻就送那一刻的大圖 */
  const buildVisual = useCallback((): VisualPack | null => {
    const now = Date.now();
    const kept = keptRef.current;
    if (kept.length >= 3) {
      const n = kept.length;
      const cols = n <= 4 ? 2 : 3;
      const rows = Math.ceil(n / cols);
      const cw = kept[0].canvas.width;
      const ch = kept[0].canvas.height;
      const canvas = document.createElement('canvas');
      canvas.width = cw * cols;
      canvas.height = ch * rows;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const notes: string[] = [];
      kept.forEach((f, i) => {
        const x = (i % cols) * cw;
        const y = Math.floor(i / cols) * ch;
        ctx.drawImage(f.canvas, x, y, cw, ch);
        const ago = Math.max(0, Math.round((now - f.at) / 1000));
        const label = `${i + 1}${f.cut ? '★' : ''} ${ago}秒前`;
        ctx.font = 'bold 16px sans-serif';
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = f.cut ? 'rgba(180,30,60,0.8)' : 'rgba(0,0,0,0.6)';
        ctx.fillRect(x + 4, y + 4, tw + 12, 22);
        ctx.fillStyle = '#fff';
        ctx.fillText(label, x + 10, y + 21);
        notes.push(`${i + 1}${f.cut ? '★' : ''}＝${ago}秒前`);
      });
      return { image: canvas.toDataURL('image/jpeg', 0.7), kind: 'grid', frames: n, note: notes.join('、') };
    }
    const full = lastCutFullRef.current;
    if (full) {
      const ago = Math.max(0, Math.round((now - full.at) / 1000));
      return { image: full.data, kind: 'scene', frames: 1, note: `${ago}秒前` };
    }
    return null;
  }, []);

  /** 分析成功後，把已經送出去的格子清掉（分析途中新存的留著） */
  const clearSentFrames = useCallback((sentAt: number) => {
    keptRef.current = keptRef.current.filter((f) => f.at > sentAt);
    if (lastCutFullRef.current && lastCutFullRef.current.at <= sentAt) lastCutFullRef.current = null;
  }, []);

  const computeFrameDiff = useCallback((updateReference: boolean = false): number => {
    const src = frameSrc();
    if (!src || !diffCanvasRef.current) return 0;
    const video = src.el;

    const w = 32;
    const h = 18;
    const canvas = diffCanvasRef.current;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;

    ctx.drawImage(video, 0, 0, w, h);
    const currentPixels = ctx.getImageData(0, 0, w, h).data;

    if (!lastThumbPixelsRef.current) {
      if (updateReference) {
        lastThumbPixelsRef.current = new Uint8ClampedArray(currentPixels);
      }
      return 100;
    }

    const prevPixels = lastThumbPixelsRef.current;
    let totalDiff = 0;
    const pixelCount = w * h;

    for (let i = 0; i < currentPixels.length; i += 4) {
      const rDiff = Math.abs(currentPixels[i] - prevPixels[i]);
      const gDiff = Math.abs(currentPixels[i + 1] - prevPixels[i + 1]);
      const bDiff = Math.abs(currentPixels[i + 2] - prevPixels[i + 2]);
      if (rDiff + gDiff + bDiff > 45) {
        totalDiff++;
      }
    }

    if (updateReference) {
      lastThumbPixelsRef.current = new Uint8ClampedArray(currentPixels);
    }

    return Math.round((totalDiff / pixelCount) * 100);
  }, []);

  // Send screenshot to backend Gemini Vision API
  const analyzeScreenshot = useCallback(
    async (
      base64Img: string,
      opts: { scenarioHint?: string; visual?: VisualPack | null; manual?: boolean } = {}
    ) => {
      const { scenarioHint, visual, manual = false } = opts;
      const sentAt = Date.now();
      const prevAnalyzeTime = lastAnalyzeTimeRef.current;
      const wasFirst = !hasDoneFirstTriggerRef.current;
      if (visionAbortRef.current) {
        visionAbortRef.current.abort();
      }
      const controller = new AbortController();
      visionAbortRef.current = controller;

      isAnalyzingRef.current = true;
      setIsAnalyzing(true);
      setStatusNotice(null);
      lastAnalyzeTimeRef.current = Date.now();
      hasDoneFirstTriggerRef.current = true;
      computeFrameDiff(true);

      const t0 = Date.now();
      try {
        const res = await fetch('/api/vision-track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            screenshot: base64Img,
            personality: personalityRef.current,
            permanentMemories: permanentMemoriesRef.current,
            recentActivity: lastActivityRef.current?.title,
            recentObservation: lastActivityRef.current?.observation,
            scenarioHint,
            mosaic: visual?.image || undefined,
            mosaicKind: visual?.kind,
            mosaicFrames: visual?.frames,
            mosaicNote: visual?.note,
            manual,
            liveCommentary: !manual && liveModeRef.current && isLiveActivity(lastActivityRef.current),
            // 後端的最短間隔跟著這裡的冷卻時間（11/10）
            cooldownSec: isGamingActivity(lastActivityRef.current) ? cooldownRef.current.game : cooldownRef.current.normal,
            preferredModel: preferredModelRef.current,
            clientTime: getClientTime(),
          }),
          signal: controller.signal,
        });

        const data = await res.json().catch(() => null);
        if (!res.ok || !data || data.error) {
          throw new Error(data?.error || `HTTP ${res.status}`);
        }
        // 後端說先不說（她在忙、主人剛講完話…）：沒花 Gemini 額度，30 秒後再試，存下來的格子留著
        if (data.skipped) {
          lastAnalyzeTimeRef.current = prevAnalyzeTime;
          if (wasFirst) hasDoneFirstTriggerRef.current = false;
          retryAtRef.current = Date.now() + SKIP_RETRY_MS;
          setStatusNotice(`她先不搭話：${data.reason || '時機不對'}`);
          return;
        }
        clearSentFrames(sentAt);

        const elapsed = data.latencyMs || Date.now() - t0;
        setLastLatencyMs(elapsed);
        if (data.usedModel) {
          setLastUsedModel(data.usedModel);
        }

        const activity: ScreenActivity = {
          category: data.activityCategory || 'video',
          appContext: data.appContext,
          title: data.activityTitle || '螢幕畫面分析',
          observation: data.observation || '已識別當前畫面細節',
          catComment: data.catComment,
          timestamp: new Date().toLocaleTimeString('zh-TW', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          screenshotUrl: base64Img,
          capturedAt: t0,
          usedModel: data.usedModel,
        };

        lastActivityRef.current = activity;
        setLastActivity(activity);
        setIsGamingNow(isGamingActivity(activity));
        onActivityDetectedRef.current(activity);
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          // User interrupted analysis cleanly
          return;
        }
        console.warn('Vision API error:', err);
        setStatusNotice(`Gemini 視覺分析提示：${err?.message || '請稍後重試'}`);
      } finally {
        if (visionAbortRef.current === controller) {
          visionAbortRef.current = null;
          isAnalyzingRef.current = false;
          setIsAnalyzing(false);
        }
      }
    },
    [computeFrameDiff, clearSentFrames]
  );

  // 自動觸發規則：
  // 1. 開始共享後，畫面一就緒就先看一次
  // 2. 之後每秒打變化分數、存格子；冷卻時間（一般 5 分鐘／遊戲 2 分鐘）是最快的頻率，不會更勤
  //    - 一般畫面：冷卻到了、而且跟上次看的時候差 10% 以上才看
  //    - 打遊戲：冷卻到了、這段時間有重大時刻才看；一直沒有就等到保底時間（冷卻 × 節奏倍數）
  useEffect(() => {
    if (!stream || !isAutoTracking) {
      setRemainingCooldownSec(0);
      setWaitingHighlight(false);
      return;
    }

    const tick = () => {
      const now = Date.now();
      const p = PACE[paceRef.current];

      // 每秒打分數（分析中也照打，才不會漏掉畫面）
      const score = scoreFrame();
      if (score !== null) {
        sampleCountRef.current++;
        const base = baselineRef.current;
        const warmedUp = sampleCountRef.current > WARMUP_SAMPLES;
        const isCut =
          warmedUp &&
          score >= p.cutAbs &&
          score >= base * p.spike + 2 &&
          now - lastCutAtRef.current >= CUT_REFRACTORY_MS;
        // 最近的平均（突然的大跳動只算一部分，免得一次換場就把平均拉太高）
        baselineRef.current = sampleCountRef.current === 1 ? score : base * 0.9 + Math.min(score, base * 3 + 10) * 0.1;
        // 另外兩種重大時刻（11/15）
        let extraCut = '';
        if (warmedUp) {
          const luma = lumaRef.current;
          if (!darkSinceRef.current && luma < DARK_LUMA && lumaBaseRef.current > BRIGHT_LUMA + 5) darkSinceRef.current = now;
          else if (darkSinceRef.current && luma > BRIGHT_LUMA) {
            const darkMs = now - darkSinceRef.current;
            darkSinceRef.current = 0;
            if (darkMs >= 700 && darkMs <= 90_000) extraCut = 'dark';
          }
          if (!darkSinceRef.current) lumaBaseRef.current = lumaBaseRef.current ? lumaBaseRef.current * 0.9 + luma * 0.1 : luma;
          if (!extraCut && !darkSinceRef.current && now - lastShiftAtRef.current >= SHIFT_REFRACTORY_MS) {
            const hist = gridHistRef.current;
            const avg = (from: number, to: number) => {
              const rows = hist.filter((x) => now - x.at >= from && now - x.at <= to);
              if (rows.length < 2) return null;
              const out = new Float32Array(27);
              for (const r of rows) for (let k = 0; k < 27; k++) out[k] += r.grid[k] / rows.length;
              return out;
            };
            const recent = avg(0, 5_000);
            const before = avg(15_000, 25_000);
            if (recent && before) {
              let d = 0;
              for (let k = 0; k < 27; k++) d += Math.abs(recent[k] - before[k]);
              if (d / 27 >= SHIFT_DIST) extraCut = 'shift';
            }
          }
          if (extraCut && now - lastCutAtRef.current < CUT_REFRACTORY_MS) extraCut = '';
          // 變暗又亮回來通常也換了場景：之後 30 秒不再算一次「整體換樣子」，免得同一件事算兩次
          if (extraCut) lastShiftAtRef.current = now;
        }
        if (isCut || extraCut) {
          lastCutAtRef.current = now;
          driftAccRef.current = 0;
          keepFrame(true);
          const full = captureFrame();
          if (full) lastCutFullRef.current = { at: now, data: full };
        } else {
          driftAccRef.current += score;
          if (driftAccRef.current >= p.drift) {
            driftAccRef.current = 0;
            keepFrame(false);
          }
        }
      }

      if (isAnalyzingRef.current) return;
      if (now < retryAtRef.current) return;

      const gaming = isGamingActivity(lastActivityRef.current);
      const effectiveCooldown = gaming ? gameCooldownSec : cooldownSec;
      const elapsedSec = Math.floor((now - lastAnalyzeTimeRef.current) / 1000);
      const remaining = Math.max(0, effectiveCooldown - elapsedSec);
      setRemainingCooldownSec(remaining);

      // First time after sharing starts: trigger immediately once video frames are ready
      if (!hasDoneFirstTriggerRef.current) {
        setWaitingHighlight(false);
        const frame = captureFrame();
        if (frame) {
          analyzeScreenshot(frame);
        }
        return;
      }

      if (elapsedSec < effectiveCooldown) {
        setWaitingHighlight(false);
        return;
      }

      if (gaming) {
        const hasHighlight = keptRef.current.some((f) => f.cut);
        const fallbackSec = Math.round(effectiveCooldown * p.fallbackMul);
        const due = elapsedSec >= fallbackSec && keptRef.current.length > 0;
        if (!hasHighlight && !due) {
          setWaitingHighlight(true);
          setRemainingCooldownSec(Math.max(0, fallbackSec - elapsedSec));
          return;
        }
        setWaitingHighlight(false);
        const frame = captureFrame();
        if (frame) analyzeScreenshot(frame, { visual: buildVisual() });
        return;
      }

      setWaitingHighlight(false);
      const diff = computeFrameDiff(false);
      if (diff >= 10) {
        const frame = captureFrame();
        if (frame) analyzeScreenshot(frame);
      }
    };

    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wasSlow = false;
    const slowSampling = () =>
      document.documentElement.classList.contains('seia-low-power') || isGamingActivity(lastActivityRef.current);
    const loop = async () => {
      if (stopped) return;
      const slow = slowSampling();
      if (slow !== wasSlow) {
        wasSlow = slow;
        console.log(slow ? '[螢幕] 打遊戲中：改成 3 秒拍一張' : '[螢幕] 恢復每秒拍一張');
      }
      await snapNow();
      if (stopped) return;
      try {
        tick();
      } catch (e) {
        console.warn('[螢幕] 取樣出錯：', e);
      }
      timer = setTimeout(loop, slow ? GAME_SAMPLE_MS : SAMPLE_MS);
    };
    timer = setTimeout(loop, 0);

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [stream, isAutoTracking, cooldownSec, gameCooldownSec, computeFrameDiff, captureFrame, analyzeScreenshot, scoreFrame, keepFrame, buildVisual, snapNow]);

  // Listen for global Ctrl+V image paste
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                analyzeScreenshot(reader.result, { manual: true });
              }
            };
            reader.readAsDataURL(blob);
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [analyzeScreenshot]);

  const handleManualCapture = () => {
    if (!stream) {
      setStatusNotice('請先點擊「授權螢幕共享」或使用「貼上/傳圖」喵～');
      return;
    }
    const frame = captureFrame();
    if (frame) {
      analyzeScreenshot(frame, { manual: true });
    }
  };

  // Start real screen sharing (the monitor interval triggers the first analysis within ~2s)
  const startScreenShare = async () => {
    setStatusNotice(null);
    const electronAPI = (window as any).electronAPI;
    if (!electronAPI?.snapScreen) {
      setStatusNotice('螢幕共享只能在桌寵（Electron）視窗裡使用；瀏覽器裡可以用「貼上/傳圖」喵～');
      return;
    }
    try {
      // 12/7：不再開擷取串流（Windows 會在螢幕每更新一次就複製整個畫面，打遊戲時很吃顯卡），
      // 改成每次取樣時拍一張（snapNow）。先拍一張確認拍得到。
      snapReadyRef.current = false;
      const ok = await snapNow();
      if (!ok) throw new Error('拍不到螢幕');

      hasDoneFirstTriggerRef.current = false;
      lastThumbPixelsRef.current = null;
      resetChangeTracking();
      streamRef.current = true;
      setStream(true);

      // 首次分析交給下方的監控 interval（畫面就緒後立即觸發），不再另外 setTimeout，避免重複呼叫 API
      onToggleAutoTracking(true);
    } catch (err: any) {
      console.warn('Screen share aborted or blocked:', err);
      setStatusNotice('無法取得螢幕權限，請確認系統設定');
    }
  };

  // 只讀 ref，所以從任何舊的閉包（例如 track.onended）呼叫都能正確清乾淨
  const stopScreenShare = () => {
    abortCurrentAnalysis();
    streamRef.current = false;
    setStream(false);
    snapReadyRef.current = false;
    hasDoneFirstTriggerRef.current = false;
    lastThumbPixelsRef.current = null;
    resetChangeTracking();
    setRemainingCooldownSec(0);
    onToggleAutoTrackingRef.current(false);
  };

  // 元件卸載時（例如收起側邊面板）停止串流，避免背景一直佔用螢幕擷取
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current = false;
        onToggleAutoTrackingRef.current(false);
      }
    };
  }, []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        analyzeScreenshot(reader.result, { manual: true });
      }
    };
    reader.readAsDataURL(file);
  };

  const formatCooldown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}分${s < 10 ? '0' : ''}${s}秒`;
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 text-slate-200 backdrop-blur-md">
      <canvas ref={canvasRef} className="hidden" />
      <canvas ref={diffCanvasRef} className="hidden" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageUpload}
        className="hidden"
      />

      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Monitor className="w-5 h-5 text-purple-400" />
          <h3 className="font-semibold text-slate-100 text-sm">螢幕即時工作追蹤 (Screen Vision)</h3>
          {lastLatencyMs !== null && (
            <span className="flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-700/40">
              <Zap className="w-2.5 h-2.5" /> {(lastLatencyMs / 1000).toFixed(1)}s
              {lastUsedModel ? ` · ${lastUsedModel}` : ''}
            </span>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5">
          {isAnalyzing && (
            <button
              onClick={abortCurrentAnalysis}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white transition-all shadow-sm"
              title="立即打斷畫面分析"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>打斷分析</span>
            </button>
          )}

          {stream ? (
            <button
              onClick={stopScreenShare}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-rose-600/90 hover:bg-rose-500 text-white transition-all shadow-sm"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>停止共享</span>
            </button>
          ) : (
            <button
              onClick={startScreenShare}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white transition-all shadow-md"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>授權螢幕共享</span>
            </button>
          )}

          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all"
            title="上傳螢幕截圖或直接按 Ctrl+V 貼上截圖"
          >
            <ImagePlus className="w-3.5 h-3.5 text-amber-400" />
            <span>貼上/傳圖</span>
          </button>

          {stream && (
            <button
              onClick={handleManualCapture}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-purple-600 hover:bg-purple-500 text-white transition-all shadow-sm"
              title="手動立即讓貓貓看一眼當前畫面（不受5分鐘冷卻限制）"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
              <span>立即看畫面</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Video Stream Monitor & 5-Minute Cooldown Indicator */}
      <div
        className={`mb-3 rounded-xl border border-indigo-500/30 bg-slate-950/80 p-2.5 ${stream ? 'block' : 'fixed -top-96 -left-96 w-4 h-4 opacity-0 pointer-events-none'
          }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 mb-2">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="font-semibold text-emerald-300">首次切換已主動觸發</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-amber-300 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {waitingHighlight
                ? `🎮 等精彩時刻（最久再 ${formatCooldown(remainingCooldownSec)}）`
                : remainingCooldownSec > 0
                ? `下次自動觸發冷卻: ${formatCooldown(remainingCooldownSec)}`
                : '已就緒（偵測到換片即自動觸發）'}
            </span>
            <select
              value={cooldownSec}
              onChange={(e) => setCooldownSec(Number(e.target.value))}
              className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[10px] text-slate-200"
              title="一般畫面（看影片、工作…）多久最多聊一次"
            >
              <option value={300}>一般：每 5 分鐘</option>
              <option value={600}>一般：每 10 分鐘</option>
              <option value={900}>一般：每 15 分鐘</option>
            </select>
            <select
              value={gameCooldownSec}
              onChange={(e) => setGameCooldownSec(Number(e.target.value))}
              className={`border rounded px-1.5 py-0.5 text-[10px] ${
                isGamingNow ? 'bg-rose-950/70 border-rose-500/60 text-rose-100' : 'bg-slate-900 border-slate-700 text-slate-200'
              }`}
              title="打遊戲時當遊戲夥伴，多久最多聊一次遊戲內容（越短越熱鬧，也越耗 Gemini 額度）"
            >
              <option value={60}>🎮 遊戲：每 1 分鐘</option>
              <option value={120}>🎮 遊戲：每 2 分鐘</option>
              <option value={180}>🎮 遊戲：每 3 分鐘</option>
              <option value={300}>🎮 遊戲：每 5 分鐘</option>
            </select>
            <select
              value={pace}
              onChange={(e) => setPace(e.target.value as VisionPace)}
              className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[10px] text-slate-200"
              title="打遊戲時，畫面要變多大才算「精彩時刻」：安靜＝只有大事才講、密集＝小事也講。沒有精彩時刻時，最久等冷卻時間的 3／2.5／1.5 倍才看一次"
            >
              {(Object.keys(PACE) as VisionPace[]).map((k) => (
                <option key={k} value={k}>
                  節奏：{PACE[k].label}
                </option>
              ))}
            </select>
            <label
              className={`flex items-center gap-1 border rounded px-1.5 py-0.5 text-[10px] cursor-pointer ${
                liveMode ? 'bg-rose-950/70 border-rose-500/60 text-rose-100' : 'bg-slate-900 border-slate-700 text-slate-300'
              }`}
              title="遊戲和看影片時生效：你沒回她也會照冷卻時間繼續吐槽（像實況旁白）；你剛講完話 1 分鐘內還是不插嘴。越勤越耗 Gemini 額度"
            >
              <input
                type="checkbox"
                checked={liveMode}
                onChange={(e) => setLiveMode(e.target.checked)}
                className="w-3 h-3 accent-rose-500"
              />
              🎙️ 實況模式
            </label>
          </div>
        </div>
        <canvas
          ref={previewRef}
          className="w-full h-28 object-contain rounded-lg bg-black border border-slate-800"
        />
      </div>

      {statusNotice && (
        <p className="text-xs text-amber-300 mb-2.5 font-medium bg-amber-950/40 border border-amber-800/40 p-2 rounded-lg">
          💡 {statusNotice}
        </p>
      )}

      {/* Status & Current Detected Activity */}
      {lastActivity ? (
        <div className="bg-slate-950/70 border border-purple-900/40 rounded-xl p-3 mb-3">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-semibold text-purple-300">{lastActivity.title}</span>
              <span className="text-slate-500">· {lastActivity.category}</span>
            </div>
            <span className="font-mono text-[11px]">{lastActivity.timestamp}</span>
          </div>

          <div className="flex gap-3 items-start">
            {lastActivity.screenshotUrl && (
              <img
                src={lastActivity.screenshotUrl}
                alt="畫面截圖"
                className="w-20 h-12 object-cover rounded border border-slate-700 shrink-0 mt-0.5"
              />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-[11px] text-slate-400 mb-1">
                🔍 畫面識別：{lastActivity.observation}
              </p>
              <p className="text-xs font-medium text-pink-200 bg-purple-950/50 border border-pink-500/30 px-2.5 py-1.5 rounded-lg leading-relaxed">
                ✦ {titleOrName()}：「{lastActivity.catComment}」
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="text-xs text-slate-400 bg-slate-950/40 border border-slate-800/60 rounded-xl p-3 mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-purple-400 shrink-0" />
            <span>
              按「授權螢幕共享」開始；換畫面時她會看一眼，不會一直打擾。
            </span>
          </div>
        </div>
      )}

    </div>
  );
};
