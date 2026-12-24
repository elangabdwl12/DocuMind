// Terapkan tema sebelum halaman tampil agar tidak "berkedip".
// Tanpa pilihan tersimpan, ikuti pengaturan sistem operasi.
(function () {
  var saved = localStorage.getItem('documind-theme');
  var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (dark) document.documentElement.classList.add('dark');
})();
