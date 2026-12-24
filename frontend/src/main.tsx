import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router';
import { Toaster } from 'sonner';
import { MotionConfig } from 'motion/react';
import { SmoothScroll } from '@/components/motion';
import { AuthProvider } from '@/context/auth';
import { WorkspaceProvider } from '@/context/workspace';
import App from './App';
import './index.css';

/** QueryClient (TanStack Query) mengelola data dari API: cache, status loading, dan muat ulang. */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* reducedMotion="user": animasi Motion diperhalus jika pengguna memilih "kurangi gerakan" */}
    <MotionConfig reducedMotion="user">
      <SmoothScroll>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <AuthProvider>
              <WorkspaceProvider>
                <App />
              </WorkspaceProvider>
            </AuthProvider>
            <Toaster
              position="top-right"
              closeButton
              toastOptions={{
                classNames: {
                  toast: '!rounded-xl !border-border !bg-card !text-foreground !shadow-lift !font-sans !gap-2.5',
                  description: '!text-muted-foreground',
                  success: '[&_[data-icon]]:!text-primary !border-l-4 !border-l-primary',
                  error: '[&_[data-icon]]:!text-danger !border-l-4 !border-l-danger',
                },
              }}
            />
          </BrowserRouter>
        </QueryClientProvider>
      </SmoothScroll>
    </MotionConfig>
  </StrictMode>,
);
