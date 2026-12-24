/**
 * Komponen animasi DocuMind. Tiga library, masing-masing untuk tugas yang paling cocok:
 *
 * - Lenis  : smooth scroll (gulir halaman terasa halus, bukan "patah-patah").
 * - Motion : animasi komponen React secara deklaratif (masuk halaman, stagger kartu/baris,
 *            indikator menu aktif yang "meluncur").
 * - GSAP   : animasi berbasis timeline yang presisi (angka statistik berjalan, intro halaman login).
 *
 * Semua animasi menghormati pengaturan "kurangi gerakan" (prefers-reduced-motion) di sistem operasi.
 */
import { useRef } from 'react';
import { useLocation } from 'react-router';
import { motion, useReducedMotion, type Variants } from 'motion/react';
import { ReactLenis } from 'lenis/react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

/** Kurva easing "ease-out-expo": cepat di awal, mendarat lembut. */
export const EASE = [0.22, 1, 0.36, 1] as const;

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Smooth scroll untuk seluruh halaman. Dimatikan jika pengguna memilih "kurangi gerakan". */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  if (prefersReducedMotion()) return <>{children}</>;
  return (
    <ReactLenis
      root
      options={{
        lerp: 0.12,
        wheelMultiplier: 1,
        smoothWheel: true,
        // Elemen yang punya scroll sendiri (isi dialog, menu, tabel) di-scroll oleh browser, bukan Lenis.
        allowNestedScroll: true,
        prevent: (node) => node.matches?.('[role="dialog"], [role="menu"], [role="listbox"]') ?? false,
      }}
    >
      {children}
    </ReactLenis>
  );
}

/**
 * Animasi masuk setiap kali pindah halaman. Sengaja tanpa animasi keluar:
 * halaman lama langsung diganti, jadi tidak ada dua halaman tampil bersamaan.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};
export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
};

/** Pembungkus yang memunculkan anak-anaknya (StaggerItem) satu per satu. */
export function Stagger({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <motion.div className={className} variants={container} initial="hidden" animate="show">
      {children}
    </motion.div>
  );
}

export function StaggerItem({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <motion.div className={className} variants={staggerItem}>
      {children}
    </motion.div>
  );
}

/** Kartu yang sedikit terangkat saat disorot mouse. */
export function HoverLift({ className, children }: { className?: string; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={staggerItem}
      whileHover={reduce ? undefined : { y: -4, transition: { duration: 0.25, ease: EASE } }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Angka yang "berjalan" dari 0 ke nilai akhir dengan GSAP.
 * Teks akhir selalu sama dengan format(value), jadi pembaca layar dan test tetap melihat angka yang benar.
 */
export function CountUp({
  value,
  format,
  duration = 1.1,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;
      if (prefersReducedMotion()) {
        el.textContent = format(value);
        return;
      }
      const state = { n: 0 };
      gsap.to(state, {
        n: value,
        duration,
        ease: 'power3.out',
        onUpdate: () => {
          el.textContent = format(state.n);
        },
        onComplete: () => {
          el.textContent = format(value);
        },
      });
    },
    { dependencies: [value], scope: ref },
  );

  return <span ref={ref}>{format(value)}</span>;
}
