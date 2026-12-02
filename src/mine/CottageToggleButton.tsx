import React from 'react';
import { Home } from 'lucide-react';

export interface CottageToggleButtonProps {
  open: boolean;
  onToggle: () => void;
}

/**
 * 桌寵介面上方的小屋背景開關切換按鈕
 * 不標記 data-passthrough，確保在 Electron 透明穿透模式下仍可穩定點擊。
 */
export const CottageToggleButton: React.FC<CottageToggleButtonProps> = ({ open, onToggle }) => {
  return (
    <button
      type="button"
      data-testid="cottage-toggle-button"
      data-state={open ? 'open' : 'closed'}
      aria-pressed={open}
      aria-label={open ? '收起小屋背景' : '展開小屋背景'}
      title={open ? '收起愛的小屋背景' : '展開愛的小屋背景'}
      onClick={onToggle}
      className={`no-drag absolute z-[35] top-3 right-12 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium shadow-lg border backdrop-blur-md transition-colors cursor-pointer ${
        open
          ? 'bg-pink-600/90 hover:bg-pink-500/95 text-white border-pink-300/60'
          : 'bg-slate-900/85 hover:bg-purple-700/90 text-purple-100 border-purple-400/50'
      }`}
    >
      <Home className="w-3.5 h-3.5 pointer-events-none" />
      <span className="pointer-events-none">{open ? '收起小屋' : '展開小屋'}</span>
    </button>
  );
};
