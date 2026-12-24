import { t } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { ScanSearch, Search } from 'lucide-react';
import { DocumentIcon } from '@/features/documents/document-icon';
import { readerPath, searchPath, useDocuments } from '@/features/documents/queries';
import { NAV } from '@/lib/navigation';
import { cn } from '@/lib/utils';

/**
 * Pencarian cepat di topbar (Ctrl+K atau Cmd+K): nama dokumen dan halaman.
 * Mencari di data yang sudah dimuat browser, jadi hasilnya langsung muncul tanpa request baru.
 */
export function QuickSearch() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger className="flex h-10 w-full min-w-0 max-w-sm items-center gap-2.5 rounded-xl border border-border bg-card px-3 text-sm text-muted-foreground transition-colors hover:border-muted-foreground/40">
        <Search className="size-4 shrink-0" />
        <span className="flex-1 truncate text-left">{t('Search documents')}</span>
        <kbd className="hidden rounded-md bg-muted px-1.5 py-0.5 font-sans text-[11px] font-semibold sm:block">
          Ctrl K
        </kbd>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="anim-overlay fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
        <DialogPrimitive.Content
          data-lenis-prevent
          aria-describedby={undefined}
          className="anim-pop fixed left-1/2 top-[14vh] z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-2xl border border-border bg-card shadow-lift focus:outline-none"
        >
          <DialogPrimitive.Title className="sr-only">{t('Search')}</DialogPrimitive.Title>
          <Results onClose={() => setOpen(false)} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Results({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const documents = useDocuments();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);

  const q = query.trim().toLowerCase();
  const items = [
    ...(documents.data ?? [])
      .filter((d) => d.name.toLowerCase().includes(q))
      .slice(0, 6)
      .map((d) => ({
        id: d.id,
        to: readerPath(d.id),
        label: d.name,
        hint: t('Document'),
        icon: <DocumentIcon className="h-8 w-8" />,
      })),
    // Namanya tidak ketemu bukan berarti isinya tidak ada, jadi pencarian isi selalu ditawarkan.
    ...(q.length > 1
      ? [
          {
            id: 'inside',
            to: searchPath(query.trim()),
            label: t('Search inside documents for “{query}”', { query: query.trim() }),
            hint: t('Text'),
            icon: (
              <span className="flex size-8 items-center justify-center rounded-[10px] bg-primary-soft text-primary">
                <ScanSearch className="size-4" />
              </span>
            ),
          },
        ]
      : []),
    ...NAV.filter((n) => t(n.label).toLowerCase().includes(q)).map(({ to, label, icon: Icon }) => ({
      id: to,
      to,
      label: t(label),
      hint: t('Page'),
      icon: (
        <span className="flex size-8 items-center justify-center rounded-[10px] bg-muted text-muted-foreground">
          <Icon className="size-4" />
        </span>
      ),
    })),
  ];
  const active = Math.min(index, items.length - 1);

  const open = (to: string) => {
    onClose();
    navigate(to);
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          role="combobox"
          aria-label={t('Search documents and pages')}
          aria-expanded="true"
          aria-controls="search-results"
          aria-activedescendant={items[active] && `search-${active}`}
          placeholder={t('Search documents and pages')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              const step = e.key === 'ArrowDown' ? 1 : -1;
              if (items.length) setIndex((active + step + items.length) % items.length);
            } else if (e.key === 'Enter' && items[active]) {
              open(items[active].to);
            }
          }}
          className="h-14 w-full bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
        />
      </div>
      <ul id="search-results" role="listbox" aria-label={t('Results')} className="max-h-[50vh] overflow-y-auto p-2">
        {items.map((item, i) => (
          <li
            key={item.id}
            id={`search-${i}`}
            role="option"
            aria-selected={i === active}
            onClick={() => open(item.to)}
            onMouseMove={() => setIndex(i)}
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium',
              i === active && 'bg-primary-soft',
            )}
          >
            {item.icon}
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            <span className="text-xs text-muted-foreground">{item.hint}</span>
          </li>
        ))}
      </ul>
      {items.length === 0 && (
        <p className="px-4 pb-6 pt-4 text-center text-sm text-muted-foreground">
          {t('Nothing matches “{query}”.', { query })}
        </p>
      )}
    </>
  );
}
