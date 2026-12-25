import { useEffect, useId, useRef, useState } from 'react';
import { bulanLabel, rupiah } from '../lib/format.js';
import { Kosong } from './Ui.jsx';

// Uang masuk vs keluar per bulan (dua garis). Dibedain dari terang-gelap DAN bentuk garis (masuk penuh, keluar
// putus-putus), jadi tetap kebaca buat yang buta warna.
const singkat = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} M` : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.0', '')} jt` : n >= 1e3 ? `${Math.round(n / 1e3)} rb` : String(n));
// Puncak sumbu dibuletin ke angka enak (1, 2, 5, 10 × 10^n) biar garis bantunya nggak 7.386.500.
const bulatkan = (n) => {
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map((x) => x * p).find((x) => x >= n);
};
const H = 250;
const KIRI = 50;
const ATAS = 12;
const BAWAH = 36;

export default function GrafikKas({ kas }) {
  const [hover, setHover] = useState(null);
  const [tabel, setTabel] = useState(false);
  const [W, setW] = useState(640);
  const wadah = useRef(null);
  const id = useId();
  const maks = Math.max(0, ...kas.flatMap((k) => [k.masuk, k.keluar]));

  // Lebar gambar ngikut wadah, bukan diskala, jadi ukuran hurufnya tetap di HP.
  useEffect(() => {
    if (!wadah.current) return;
    const o = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    o.observe(wadah.current);
    return () => o.disconnect();
  }, [maks]);

  if (!maks) {
    return (
      <Kosong judul="Belum ada uang masuk atau keluar">
        6 bulan terakhir belum ada pembayaran langganan lunas maupun transaksi yang dicatat. Catat transaksi di halaman Keuangan.
      </Kosong>
    );
  }

  const puncak = bulatkan(maks);
  const kolom = (W - KIRI) / kas.length;
  const x = (i) => KIRI + (i + 0.5) * kolom;
  const y = (v) => ATAS + (H - ATAS - BAWAH) * (1 - v / puncak);
  const garis = (jenis) => kas.map((k, i) => `${i ? 'L' : 'M'}${x(i)} ${y(k[jenis])}`).join('');
  const aktif = hover ?? kas.length - 1;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <div className="adm-legend">
          <span>
            <svg width="18" height="8" aria-hidden="true">
              <path d="M1 4h16" stroke="var(--teks)" strokeWidth="2" strokeLinecap="round" />
            </svg>
            Masuk
          </span>
          <span>
            <svg width="18" height="8" aria-hidden="true">
              <path d="M1 4h16" stroke="var(--redup)" strokeWidth="2" strokeDasharray="4 4" />
            </svg>
            Keluar
          </span>
        </div>
        <button className="adm-link" onClick={() => setTabel((v) => !v)} aria-expanded={tabel}>
          {tabel ? 'Sembunyiin angka' : 'Lihat angka'}
        </button>
      </div>
      <div style={{ position: 'relative' }} ref={wadah}>
        <svg className="adm-grafik" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Pemasukan dan pengeluaran per bulan, 6 bulan terakhir">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--teks)" stopOpacity=".2" />
              <stop offset="1" stopColor="var(--teks)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={KIRI} x2={W} y1={y(puncak * f)} y2={y(puncak * f)} stroke="var(--tepi)" strokeDasharray={f ? '3 5' : undefined} />
              <text x={KIRI - 10} y={y(puncak * f) + 4} textAnchor="end">
                {singkat(puncak * f)}
              </text>
            </g>
          ))}
          <path d={`${garis('masuk')}L${x(kas.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={`url(#${id})`} />
          <path d={garis('keluar')} fill="none" stroke="var(--redup)" strokeWidth="1.75" strokeDasharray="4 5" strokeLinejoin="round" />
          <path d={garis('masuk')} fill="none" stroke="var(--teks)" strokeWidth="1.75" strokeLinejoin="round" />
          {hover !== null && <line x1={x(aktif)} x2={x(aktif)} y1={ATAS} y2={y(0)} stroke="var(--redup)" />}
          <circle cx={x(aktif)} cy={y(kas[aktif].keluar)} r="4" fill="var(--redup)" stroke="var(--panel)" strokeWidth="2" />
          <circle cx={x(aktif)} cy={y(kas[aktif].masuk)} r="4.5" fill="var(--teks)" stroke="var(--panel)" strokeWidth="2" />
          <rect x={x(aktif) - Math.min(32, kolom / 2)} y={H - 27} width={Math.min(64, kolom)} height="25" rx="12.5" fill="var(--aksi)" />
          {kas.map((k, i) => (
            <g key={k.bulan}>
              <text className={'grafik-bulan' + (i === aktif ? ' on' : '')} x={x(i)} y={H - 10} textAnchor="middle">
                {kolom < 62 ? bulanLabel(k.bulan).split(' ')[0] : bulanLabel(k.bulan)}
              </text>
              {/* Area hover selebar kolom bulan: lebih gampang kena daripada titiknya doang. */}
              <rect
                x={KIRI + i * kolom + 1}
                y={ATAS}
                width={kolom - 2}
                height={H - ATAS}
                rx="8"
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                tabIndex={0}
                role="img"
                aria-label={`${bulanLabel(k.bulan, true)}: masuk ${rupiah(k.masuk)}, keluar ${rupiah(k.keluar)}`}
              />
            </g>
          ))}
        </svg>
        {hover !== null && (
          <div className="adm-tooltip" style={{ left: Math.min(Math.max(x(hover), 85), W - 85), top: 4 }}>
            <b>{bulanLabel(kas[hover].bulan, true)}</b>
            <br />
            Masuk {rupiah(kas[hover].masuk)}
            <br />
            Keluar {rupiah(kas[hover].keluar)}
          </div>
        )}
      </div>
      {tabel && (
        <div className="adm-gulir" style={{ marginTop: 12 }}>
          <table className="adm-tabel">
            <thead>
              <tr>
                <th>Bulan</th>
                <th className="kanan">Masuk</th>
                <th className="kanan">Keluar</th>
                <th className="kanan">Selisih</th>
              </tr>
            </thead>
            <tbody>
              {kas.map((k) => (
                <tr key={k.bulan}>
                  <td>{bulanLabel(k.bulan, true)}</td>
                  <td className="kanan">{rupiah(k.masuk)}</td>
                  <td className="kanan">{rupiah(k.keluar)}</td>
                  <td className="kanan">{rupiah(k.masuk - k.keluar)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
