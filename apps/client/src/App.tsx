import { useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/lib/auth';
import { ThemeProvider } from '@/lib/theme';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { createQueryClient } from '@/lib/queryClient';
import { Toaster } from '@/components/ui/sonner';
import { AppRoutes } from '@/routes';

export default function App() {
  const [queryClient] = useState(createQueryClient);
  // LocaleProvider re-renders the whole tree on a language switch, so every t() call updates in place.
  return (
    <LocaleProvider>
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
    </LocaleProvider>
  );
}
