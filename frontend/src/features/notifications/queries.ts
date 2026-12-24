import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCurrentWorkspace } from '@/context/workspace';
import { api } from '@/lib/api';
import type { AppNotification } from '@/lib/types';

export const notificationsKey = (workspaceId: string) => ['notifications', workspaceId] as const;

/** Tidak dimuat berkala: UploadsProvider memuatnya ulang setiap kali ada dokumen yang selesai dibaca. */
export function useNotifications() {
  const { id } = useCurrentWorkspace();
  return useQuery({
    queryKey: notificationsKey(id),
    queryFn: () => api.get<{ items: AppNotification[]; unread: number }>(`/workspaces/${id}/notifications`),
  });
}

export function useMarkAllRead() {
  const { id } = useCurrentWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post(`/workspaces/${id}/notifications/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationsKey(id) }),
  });
}
