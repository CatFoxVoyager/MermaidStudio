import { builtinThemes } from '@/constants/themes';
import type { MermaidTheme } from '@/types';

interface ThemeSelectorProps {
  onSelect: (theme: MermaidTheme) => void;
  selectedId?: string;
}

export function ThemeSelector({ onSelect, selectedId }: ThemeSelectorProps) {
  return (
    <div className="grid grid-cols-1 gap-3">
      {builtinThemes.map(theme => (
        <button
          key={theme.id}
          onClick={() => onSelect(theme)}
          className={`p-4 rounded-lg border-2 transition-all text-left ${
            selectedId === theme.id
              ? 'border-[var(--accent)] bg-[var(--accent-dim)]'
              : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
          }`}
        >
          <h3 className="font-semibold mb-1 text-[var(--text-primary)]">{theme.name}</h3>
          <p className="text-sm text-[var(--text-secondary)] mb-3">{theme.description}</p>
          <div className="flex gap-2">
            <div
              className="w-6 h-6 rounded-sm border border-[var(--border-strong)]"
              style={{ backgroundColor: theme.coreColors.primaryColor }}
              title="Primary Color"
            />
            <div
              className="w-6 h-6 rounded-sm border border-[var(--border-strong)]"
              style={{ backgroundColor: theme.coreColors.background }}
              title="Background"
            />
          </div>
        </button>
      ))}
    </div>
  );
}
