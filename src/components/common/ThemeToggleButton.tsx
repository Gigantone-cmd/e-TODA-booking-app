import { Moon, Sun } from 'lucide-react';
import { useTheme } from './ThemeContext';

interface ThemeToggleButtonProps {
  compactOnMobile?: boolean;
  className?: string;
}

export function ThemeToggleButton({
  compactOnMobile = false,
  className = '',
}: ThemeToggleButtonProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded-lg transition-colors whitespace-nowrap shrink-0 ${className}`}
    >
      {isDark ? (
        <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
      ) : (
        <Moon className="w-3.5 h-3.5 text-zinc-600 shrink-0" aria-hidden="true" />
      )}
      <span className={compactOnMobile ? 'hidden sm:inline' : ''}>
        {isDark ? 'Light Mode' : 'Dark Mode'}
      </span>
    </button>
  );
}
