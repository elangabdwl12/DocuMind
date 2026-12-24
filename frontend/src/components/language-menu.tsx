import { Check, Languages } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { LANGUAGES, setLang, t, useLang } from '@/lib/i18n';

/** Pilihan bahasa. Tersimpan di browser ini, tampil di topbar dan di halaman sebelum login. */
export function LanguageMenu({ className }: { className?: string }) {
  const lang = useLang();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className={className} aria-label={`${t('Language')}: ${lang.toUpperCase()}`}>
          <Languages /> {lang.toUpperCase()}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {LANGUAGES.map(({ value, label }) => (
          <DropdownMenuItem key={value} lang={value} onSelect={() => setLang(value)}>
            <span className="flex-1">{label}</span>
            {lang === value && <Check className="!text-primary" aria-label={t('active')} />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
