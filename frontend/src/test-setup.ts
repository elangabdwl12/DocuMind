import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';

// Halaman memuat data berantai (sesi → workspace → isi halaman). Saat semua file test berjalan
// paralel, batas tunggu bawaan 1 detik kadang terlalu singkat. Layout dan halaman dimuat lazy,
// jadi test pertama di tiap file juga menunggu modulnya ditransformasi pertama kali.
configure({ asyncUtilTimeout: 20_000 });

/**
 * jsdom tidak punya matchMedia. Test memakai mode "kurangi gerakan" sehingga animasi
 * GSAP/Lenis tidak berjalan: animasi bukan yang diuji, dan timeline GSAP di jsdom
 * bisa mengganggu fokus input saat user-event mengetik.
 * Lebar layar dianggap desktop (min-width cocok).
 */
window.matchMedia = (query: string) =>
  ({
    matches: query.includes('prefers-reduced-motion') || query.includes('min-width'),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }) as MediaQueryList;

/** jsdom juga tidak punya ResizeObserver, yang dibutuhkan React Flow. */
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
