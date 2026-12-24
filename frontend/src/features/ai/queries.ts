import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentWorkspace } from '@/context/workspace';
import { api } from '@/lib/api';
import type { AiStatus } from '@/lib/types';

const aiKey = (workspaceId: string) => ['ai', workspaceId] as const;

/** Potongan teks yang belum punya vektor, jadi belum bisa ditemukan lewat maknanya. */
export const isPreparing = ({ connection, passages }: AiStatus) =>
  !!connection && !connection.error && passages.ready < passages.total;
const POLL_MS = 2000;

export function useAi() {
  const { id } = useCurrentWorkspace();
  return useQuery({
    queryKey: aiKey(id),
    queryFn: () => api.get<AiStatus>(`/workspaces/${id}/ai`),
    // Jumlah potongan berubah setiap ada unggahan, jadi selalu dimuat ulang saat halaman dibuka.
    staleTime: 0,
    refetchInterval: ({ state }) => !!state.data && isPreparing(state.data) && POLL_MS,
  });
}

export function useAiMutations() {
  const { id } = useCurrentWorkspace();
  const queryClient = useQueryClient();
  const onSuccess = () => queryClient.invalidateQueries({ queryKey: aiKey(id) });
  return {
    connect: useMutation({ mutationFn: (key: string) => api.put(`/workspaces/${id}/ai`, { key }), onSuccess }),
    disconnect: useMutation({ mutationFn: () => api.delete(`/workspaces/${id}/ai`), onSuccess }),
  };
}
