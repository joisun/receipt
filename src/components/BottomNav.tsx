import { BarChart3, Mic, Settings2 } from 'lucide-react';
import type { AppTab } from '../types';

interface BottomNavProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
}

const ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'record', label: '记账' },
  { id: 'analytics', label: '账单' },
  { id: 'settings', label: '设置' },
];

export function BottomNav({ activeTab, onChange }: BottomNavProps) {
  return (
    <nav
      aria-label="主导航"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-900/[0.06] bg-white/88 backdrop-blur-xl"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto grid h-[58px] max-w-[480px] grid-cols-3 items-center px-3">
        {ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 transition-colors ${
                active ? 'text-[#1677FF]' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              {item.id === 'record' && <Mic size={20} strokeWidth={active ? 2.3 : 1.9} />}
              {item.id === 'analytics' && <BarChart3 size={20} strokeWidth={active ? 2.3 : 1.9} />}
              {item.id === 'settings' && <Settings2 size={20} strokeWidth={active ? 2.3 : 1.9} />}
              <span className={`text-[11px] leading-none ${active ? 'font-semibold' : 'font-medium'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
