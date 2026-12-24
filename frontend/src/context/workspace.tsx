import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Workspace } from '@/lib/types';
import { useAuth } from './auth';

const STORAGE_KEY = 'documind-workspace';

interface WorkspaceState {
  workspaces: Workspace[];
  current: Workspace | null;
  loading: boolean;
  select: (id: string) => void;
  refresh: () => Promise<unknown>;
}

const WorkspaceContext = createContext<WorkspaceState | null>(null);

// eslint-disable-next-line react-refresh/only-export-components
export const workspacesKey = ['workspaces'] as const;

/**
 * Daftar workspace milik user dan workspace yang sedang aktif.
 * Pilihan terakhir disimpan di localStorage; jika sudah tidak valid
 * (misalnya user dikeluarkan), otomatis kembali ke workspace pertama.
 */
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem(STORAGE_KEY));

  const query = useQuery({
    queryKey: workspacesKey,
    queryFn: () => api.get<Workspace[]>('/workspaces'),
    enabled: !!user,
  });

  const workspaces = useMemo(() => query.data ?? [], [query.data]);
  const current = workspaces.find((w) => w.id === selectedId) ?? workspaces[0] ?? null;

  const select = useCallback((id: string) => {
    localStorage.setItem(STORAGE_KEY, id);
    setSelectedId(id);
  }, []);

  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: workspacesKey }), [queryClient]);

  return (
    <WorkspaceContext.Provider value={{ workspaces, current, loading: query.isPending && !!user, select, refresh }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside <WorkspaceProvider>');
  return ctx;
}

/** Untuk halaman di dalam RequireWorkspace: workspace aktif pasti ada. */
// eslint-disable-next-line react-refresh/only-export-components
export function useCurrentWorkspace() {
  const { current } = useWorkspace();
  if (!current) throw new Error('No active workspace');
  return current;
}
