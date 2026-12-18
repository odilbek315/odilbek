import { Toaster as Sonner } from 'sonner';
import { useTheme } from '@/lib/theme';

/** Glass-styled toasts; colours come from the theme tokens (see `.pa-toast` in index.css). */
export function Toaster() {
  const { resolvedTheme } = useTheme();
  return <Sonner theme={resolvedTheme} position="bottom-right" closeButton toastOptions={{ className: 'pa-toast' }} />;
}
