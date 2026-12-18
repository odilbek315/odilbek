import { useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/lib/auth';
import { ThemeProvider } from '@/lib/theme';
import { useLocale } from '@/i18n/useLocale';
import { createQueryClient } from '@/lib/queryClient';
import { Toaster } from '@/components/ui/sonner';
import { AppRoutes } from '@/routes';

export default function App() {
  // Subscribing at the root re-renders the whole tree on a language switch, so every t() call updates in place
  // (nothing remounts: form state, focus and cached queries survive).
  useLocale();
  const [queryClient] = useState(createQueryClient);
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <AppRoutes />
            <Toaster />
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
