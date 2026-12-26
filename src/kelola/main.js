// Memuat versi terbaru app Kelola. GitHub Pages membolehkan browser menyimpan berkas sampai 10 menit, jadi kode app
// berada di folder yang namanya berubah di setiap versi. Berkas ini sengaja kecil dan jarang berubah.
const root = document.documentElement;
const app = document.getElementById('app');

const style = href => new Promise((done, fail) => {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.onload = done;
  link.onerror = () => fail(new Error('Gaya tidak termuat.'));
  document.head.append(link);
});

try {
  const res = await fetch(`versi.json?t=${Date.now()}`, { cache: 'no-store' });
  const { versi } = await res.json();
  if (!/^[0-9a-f]{16}$/.test(versi)) throw new Error('Versi tidak dikenal.');
  await Promise.all(['../style.css', 'vendor/prosemirror.css', 'kelola.css'].map(f => style(`${f}?v=${versi}`)));
  root.dataset.versi = versi;
  await import(`./v/${versi}/kelola/app.js`);
} catch {
  const again = document.createElement('button');
  again.textContent = 'Coba lagi';
  again.onclick = () => window.location.reload();
  app.replaceChildren('Kelola tidak bisa dimuat. Periksa koneksi internet. Draf di perangkat ini tidak berubah. ', again);
}
