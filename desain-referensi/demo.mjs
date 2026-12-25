// Pratinjau tampilan tanpa backend: sajikan hasil build dengan data contoh. Jalankan: node desain-referensi/demo.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../warung-pintar-react/dist/', import.meta.url));
const lalu = (hari) => new Date(Date.now() - hari * 86400000).toISOString();
const deretDemo = (q) => {
  const n = Number(q.get('n')), o = Number(q.get('offset'));
  const hari = (i) => new Date(Date.now() - (o * n + i) * 864e5).toISOString();
  const v = (i) => 38000 + ((i * 37 + o * 11) % 53) * 900 - o * 4000;
  const isi = [...Array(n).keys()];
  return { awal: hari(n - 1), akhir: new Date(Date.now() + 864e5 - o * n * 864e5).toISOString(), deret: isi.map((i) => ({ hari: hari(i), untung: v(i), omzet: v(i) * 6 })), target: isi.map((i) => ({ tanggal: hari(i), jumlah: 380000 })) };
};
const data = {
  '/api/auth/pin': { dibuat: true, demo: true }, // demo: detail barang langsung kebuka tanpa PIN
  '/api/lisensi/status': { aktif: true, plan: 'permanen' },
  '/api/auth/profil-usaha': { profil: { jenis: 'kelontong', penjaga: 'keluarga', kebutuhan: ['harga', 'stok'] } },
  '/api/penjaga': [{ id: 1, nama: 'Pak Budi', aktif: true }],
  '/api/produk': [['Telur ayam (kg)', 1], ['Minyak goreng 1L', 2], ['Mie instan goreng', 3], ['Teh gelas', 40]].map(
    ([nama, stok], i) => ({ id: i + 1, nama, stok, harga: 5000, modal: 4000, kategori: 'sembako', laku_per_hari: 5 }),
  ),
  '/api/laporan/ringkasan': { deret: [6,5,4,3,2,1,0].map((h,i)=>({ hari: new Date(Date.now()-h*864e5).toISOString(), untung: [42000,58000,36000,71000,49000,83000,61000][i], omzet: [260000,340000,230000,420000,300000,510000,610000][i] })), target: [] },
  '/api/jaga/ringkasan': { penjualanTunai: 420000, penjualanNonTunai: 68000, totalTransaksi: 38, labaGiliran: 61000, stokHabis: [{ nama: 'Telur ayam (kg)', stok: 1 }], utangBaru: [{ nama: 'Bu Sri', jumlah: 85000 }], lanjutanGiliran: false },
  '/api/katalog': { barang: [['Aqua 600ml','minuman'],['Teh pucuk 350ml','minuman'],['Indomie goreng','mie instan'],['Gula pasir 1kg','sembako'],['Kopi Kapal Api sachet','minuman'],['Sabun Lifebuoy','lainnya']].map(([nama,kategori],i)=>({ id: i+1, nama, kategori, satuan: 'pcs' })), kategori: [{ kategori: 'minuman', n: 3 },{ kategori: 'mie instan', n: 1 },{ kategori: 'sembako', n: 1 },{ kategori: 'lainnya', n: 1 }], adaLagi: false },
  '/api/pelanggan': [{ id: 1, nama: 'Bu Sri', wa: '081234567890', total_utang: 85000 }, { id: 2, nama: 'Pak Jaya', wa: '', total_utang: 47000 }],
  '/api/jaga/riwayat': [{ waktu: lalu(1), dari: 'Pak Budi', ke: 'Istri', uang_laci: 410000, penjualan_tunai: 420000, selisih: -10000, total_transaksi: 38, stok_habis: [{ nama: 'Telur ayam (kg)' }], utang_baru: [{ nama: 'Bu Sri', jumlah: 85000 }] }],
  '/api/kasbon': [
    { id: 1, nama: 'Bu Sri', jumlah: 85000, dibuat_pada: lalu(5), lunas: false },
    { id: 2, nama: 'Pak Jaya', jumlah: 47000, dibuat_pada: lalu(2), lunas: false },
  ],
  '/api/komunitas': [
    { id: 'p1', warung_id: 2, warung_nama: 'Warung Bu Tini', created_at: lalu(0.08), tag: 'Dagangan', cerita: 'Telur di tempat kalian sekarang jual berapa sekilo? Di sini agen udah naik lagi, bingung mau ikut naikin apa nahan dulu.', jumlah_suka: 6, jumlah_komentar: 2, disukai: true },
    { id: 'p2', warung_id: 3, warung_nama: 'Toko Maju', created_at: lalu(0.4), tag: 'Supplier', cerita: 'Ada yang tau agen minyak goreng yang bisa kirim ke daerah Ciputat?', jumlah_suka: 2, jumlah_komentar: 0, disukai: false },
    { id: 'p3', warung_id: 1, warung_nama: 'Warung Berkah', created_at: lalu(2), tag: 'Kasbon', cerita: 'Cara nagih kasbon yang enak gimana ya biar nggak jadi nggak enakan sama tetangga?', jumlah_suka: 11, jumlah_komentar: 5, disukai: false },
  ],
  '/api/komunitas/p1/komentar': [
    { id: 'k1', warung_id: 3, warung_nama: 'Toko Maju', created_at: lalu(0.05), teks: 'Saya naikin seribu, pembeli masih ngerti kok.' },
    { id: 'k2', warung_id: 1, warung_nama: 'Warung Berkah', created_at: lalu(0.03), teks: 'Sama, dibilang dari awal aja.', balas_ke: 'k1' },
  ],
  '/api/komunitas/p1/suka': ['Toko Maju', 'Warung Berkah'],
  '/api/komunitas/notif': { daftar: [{ id: 'n1', jenis: 'komentar', dari_nama: 'Toko Maju', post_id: 'p3', teks: 'Dicatat depan orangnya aja, Pak.', created_at: lalu(0.1), dibaca: false }] },
  '/api/komunitas/notif/jumlah': { belumDibaca: 1 },
  '/api/komunitas/warung/cari': [{ id: 2, nama: 'Warung Bu Tini', jenis: 'kelontong', jumlah_pengikut: 14, diikuti: false }],
  '/api/komunitas/warung/2': { id: 2, nama: 'Warung Bu Tini', jenis: 'kelontong', bergabung: lalu(120), jumlah_postingan: 1, jumlah_pengikut: 14, jumlah_mengikuti: 9, diikuti: false },
  '/api/transaksi': [
    { id: 1, waktu: lalu(0), total: 68000, laba: 6000, mode: 'bayar', metode: 'QRIS', penjaga_nama: 'Pak Budi', items: [{ qty: 1, nama_produk: 'Beras 5 kg' }] },
    { id: 2, waktu: lalu(0.01), total: 11000, laba: 2400, mode: 'bayar', metode: 'Tunai', penjaga_nama: 'Pak Budi', items: [{ qty: 3, nama_produk: 'Teh gelas' }, { qty: 2, nama_produk: 'Mie instan' }] },
    { id: 3, waktu: lalu(0.02), total: 541000, laba: 176100, mode: 'bayar', metode: 'Tunai', penjaga_nama: 'Pak Budi', items: [{ qty: 8, nama_produk: 'Minyak goreng 1L' }] },
  ],
};
const tipe = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const masuk = `<script>localStorage.setItem('warungpintar_token','contoh');localStorage.setItem('warungpintar_warung',JSON.stringify({id:1,nama:'Warung Berkah',username:'contoh'}))</script>`;

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.startsWith('/api')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    const dari = new URL(req.url, 'http://x').searchParams.get('dari'); // dari/sampai: hari lama dikasih 2 contoh
    if (path === '/api/transaksi' && dari && Date.now() - new Date(dari) > 864e5) return res.end(JSON.stringify(data[path].slice(0, 2).map((t, i) => ({ ...t, id: 90 + i, waktu: new Date(+new Date(dari) + (9 + i) * 36e5).toISOString() }))));
    if (path === '/api/laporan/ringkasan') return res.end(JSON.stringify(deretDemo(new URL(req.url, 'http://x').searchParams)));
    if (req.method === 'POST' && /^\/api\/komunitas\/p\d\/suka$/.test(path)) {
      const p = data['/api/komunitas'].find((x) => path.includes(x.id));
      p.disukai = !p.disukai;
      p.jumlah_suka += p.disukai ? 1 : -1;
      return res.end(JSON.stringify({ disukai: p.disukai, jumlahSuka: p.jumlah_suka }));
    }
    if (path === '/api/asisten/tanya') {
      let isi = '';
      for await (const c of req) isi += c;
      const teks = JSON.parse(isi || '{}').teks || '';
      if (/modal/i.test(teks)) return res.end(JSON.stringify({ jawaban: 'Oke, cek dulu ya sebelum disimpan.', aksi: { tipe: 'catat_modal', data: { jumlah: 250000, catatan: 'Belanja' } } }));
      return res.end(JSON.stringify({ jawaban: /stok/i.test(teks) ? 'Ada 3 barang yang hampir habis:\n- **Telur ayam (kg)** sisa 1\n- **Minyak goreng 1L** sisa 2\n- **Mie instan goreng** sisa 3' : 'Untung hari ini **Rp 184.500** dari penjualan Rp 620.000. Paling gede dari minyak goreng.' }));
    }
    return res.end(JSON.stringify(data[path] ?? []));
  }
  const berkas = normalize(join(dist, path === '/' ? 'index.html' : path));
  if (!berkas.startsWith(normalize(dist)) || path === '/sw.js') return res.writeHead(404).end();
  try {
    let isi = await readFile(berkas);
    if (berkas.endsWith('index.html') && !req.url.includes('keluar')) isi = isi.toString().replace('<head>', '<head>' + masuk);
    res.writeHead(200, { 'Content-Type': tipe[extname(berkas)] || 'application/octet-stream' });
    res.end(isi);
  } catch {
    res.writeHead(404).end();
  }
}).listen(4173, '127.0.0.1', () => console.log('Demo jalan di http://localhost:4173'));
