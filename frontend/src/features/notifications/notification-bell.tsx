import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { readerPath } from '@/features/documents/queries';
import { formatPages, relativeTime } from '@/lib/format';
import { t, translate } from '@/lib/i18n';
import { useMarkAllRead, useNotifications } from './queries';

/** Lonceng di topbar. Menutup menu menandai semuanya sudah dibaca. */
export function NotificationBell() {
  const navigate = useNavigate();
  const { data } = useNotifications();
  const markAllRead = useMarkAllRead();
  const unread = data?.unread ?? 0;

  return (
    <DropdownMenu onOpenChange={(open) => !open && unread > 0 && markAllRead.mutate()}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unread ? t('Notifications, {n} unread', { n: unread }) : t('Notifications')}
        >
          {/* key: lonceng berayun setiap kali jumlahnya berubah. */}
          <motion.span
            key={unread}
            className="origin-top"
            animate={unread ? { rotate: [0, 18, -15, 10, -6, 0] } : undefined}
            transition={{ duration: 0.8 }}
          >
            <Bell />
          </motion.span>
          {unread > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 500, damping: 16 }}
              className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-card"
            >
              {unread > 9 ? '9+' : unread}
            </motion.span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-[70vh] w-[340px] max-w-[calc(100vw-2rem)] overflow-y-auto">
        <DropdownMenuLabel className="font-bold">{t('Notifications')}</DropdownMenuLabel>
        {data?.items.length ? (
          data.items.map((n) => (
            <DropdownMenuItem
              key={n.id}
              onSelect={() => navigate(readerPath(n.document.id))}
              className="items-start gap-2.5 whitespace-normal"
            >
              <span className="flex w-2 shrink-0 pt-1.5">
                {!n.readAt && <span role="img" aria-label={t('Unread')} className="size-2 rounded-full bg-primary" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold">{n.document.name}</span>
                <span className="line-clamp-2 text-[13px] text-muted-foreground">
                  {n.document.status === 'FAILED' ? (
                    <span className="text-danger">{translate(n.document.error ?? '')}</span>
                  ) : (
                    t('Ready to open, {pages}', { pages: formatPages(n.document.pageCount ?? 0) })
                  )}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{relativeTime(n.createdAt)}</span>
              </span>
            </DropdownMenuItem>
          ))
        ) : (
          <p className="px-2.5 pb-3 pt-1 text-[13px] text-muted-foreground">
            {t('Nothing here yet. You will hear when a document you uploaded has been read.')}
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
