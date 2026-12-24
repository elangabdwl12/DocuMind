import { useQuery } from '@tanstack/react-query';
import { useCurrentWorkspace } from '@/context/workspace';
import { api } from '@/lib/api';
import type { Insights } from '@/lib/types';

/** Angka tanya jawab seluruh workspace, 14 hari terakhir menurut zona waktu perangkat. */
export function useInsights() {
  const { id } = useCurrentWorkspace();
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return useQuery({
    queryKey: ['insights', id, timeZone],
    queryFn: () => api.get<Insights>(`/workspaces/${id}/insights?${new URLSearchParams({ timeZone })}`),
    // Berubah setiap ada yang bertanya, jadi selalu dimuat ulang saat dashboard dibuka.
    staleTime: 0,
  });
}
