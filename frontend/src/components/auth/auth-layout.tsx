import { LanguageMenu } from '@/components/language-menu';
import { t } from '@/lib/i18n';
import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Logo, LogoMark } from '@/components/logo';
import { Glow } from '@/components/glow';
import { prefersReducedMotion } from '@/components/motion';

/**
 * Kerangka halaman login dan daftar: form di kiri, panel plum di kanan.
 * Di HP panel kanan disembunyikan dan diganti pita judul di atas form.
 */
export function AuthLayout({ children }: { children: React.ReactNode }) {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      gsap
        .timeline({ defaults: { ease: 'power3.out' } })
        .from('.auth-in', { y: 18, opacity: 0, duration: 0.55, stagger: 0.07 })
        .from('.panel-title', { y: 28, opacity: 0, duration: 0.8 }, 0.1)
        .from('.panel-page', { y: 40, opacity: 0, duration: 0.8 }, 0.25)
        // Stabilo menyapu kalimat sumber, lalu jawabannya muncul.
        .from('.panel-mark', { backgroundSize: '0% 100%', duration: 0.9, ease: 'power1.inOut' }, 0.95)
        .from('.panel-answer', { y: 34, scale: 0.94, opacity: 0, duration: 0.7 }, 1.6);
    },
    { scope },
  );

  return (
    <div ref={scope} className="grid min-h-screen bg-background lg:grid-cols-[1fr_1.15fr]">
      <div className="relative flex flex-col">
        <LanguageMenu className="absolute right-4 top-4 z-10 max-lg:text-white max-lg:hover:bg-white/15 max-lg:hover:text-white max-lg:[&_svg]:text-white" />
        <div className="auth-in relative overflow-hidden bg-[#7a2e7e] px-6 pb-7 pt-6 text-white lg:hidden">
          <Glow tone="vivid" />
          <div className="relative flex items-center gap-2.5">
            <LogoMark className="rounded-[10px] ring-1 ring-white/40" />
            <span className="text-lg font-extrabold tracking-tight">DocuMind</span>
          </div>
          <p className="relative mt-4 text-xl font-extrabold leading-tight tracking-tight">
            {t('Every answer shows you the page it came from.')}
          </p>
        </div>
        <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-[400px]">
            <div className="auth-in mb-8 hidden lg:block">
              <Logo />
            </div>
            {children}
          </div>
        </div>
      </div>

      <aside className="relative hidden flex-col items-center justify-center gap-10 overflow-hidden bg-[#7a2e7e] p-10 text-white lg:flex">
        <Glow tone="vivid" />
        <h2 className="panel-title relative max-w-[540px] text-balance text-center text-[38px] font-extrabold leading-[1.12] tracking-tight">
          {t('Every answer shows you the page it came from.')}
        </h2>
        {/* Halaman dan jawaban selalu terang, seperti kertas, juga saat mode gelap. */}
        <div aria-hidden="true" className="relative w-full max-w-[540px] text-[#1b161d]">
          <div className="panel-page w-[84%] bg-white px-10 pb-28 pt-9 font-serif text-base leading-relaxed text-[#231e26] shadow-[0_30px_60px_-24px_rgb(40_5_45/0.65)]">
            <p className="text-[13px] text-[#6b636f]">{t('Office lease agreement, page 4')}</p>
            <p className="mb-3.5 mt-1.5 text-2xl font-semibold leading-tight">{t('Ending the lease early')}</p>
            <p className="mb-3.5">
              <span className="panel-mark bg-linear-to-r from-mark to-mark bg-[length:100%_100%] bg-no-repeat box-decoration-clone py-0.5">
                {t(
                  'The Tenant may end this lease early, after the first 12 months, by giving 60 days’ written notice.',
                )}
              </span>
            </p>
            <p>{t('An early termination fee equal to one month’s rent is due on the last day of the lease.')}</p>
          </div>
          <div className="panel-answer relative -mt-20 ml-auto w-[78%] rounded-2xl bg-white px-5 py-[18px] shadow-[0_24px_50px_-20px_rgb(40_5_45/0.7)]">
            <p className="text-[13.5px] text-[#625a66]">{t('Can we leave before the lease ends?')}</p>
            <p className="mt-1.5 text-[15.5px] font-medium leading-relaxed">
              {t('Yes, once the first 12 months are over, with 60 days’ written notice')}{' '}
              <span className="inline-flex size-[22px] items-center justify-center rounded-md bg-mark text-xs font-bold">
                1
              </span>
            </p>
          </div>
        </div>
      </aside>
    </div>
  );
}

/** Kotak pesan error dari server di atas form. */
export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-3 text-sm text-danger">
      {message}
    </div>
  );
}
