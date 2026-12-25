import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, normTransaksi } from '../state/AppContext.jsx';
import { ProductIcon, Ikon } from '../lib/icons.jsx';
import { rupiah, singkat, tglID, jamID } from '../lib/format';
import { api } from '../lib/api';
import Saku from '../components/Saku.jsx';

const KALENDER = 'kalender';
const hariIniAwal = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

// Jendela tanggal yang ditampilin: n hari yang berakhir di `akhir`. Kalender = satu bulan penuh (tanggal 1 s/d
// terakhir), sisanya n hari mundur dari hari ini.
function jendela(mode, offset) {
  const kini = hariIniAwal();
  if (mode === KALENDER) {
    const akhir = new Date(kini.getFullYear(), kini.getMonth() - offset + 1, 0);
    return { n: akhir.getDate(), akhir };
  }
  const akhir = new Date(kini);
  akhir.setDate(akhir.getDate() - offset * mode);
  return { n: mode, akhir };
}

// Server cuma kenal "n hari ke belakang, halaman ke-offset". Satu bulan kalender bisa nyebrang dua halaman 31 hari,
// jadi dua-duanya diambil & digabung; hari di luar bulan itu kebuang sendiri di deretPenuh.
async function ambilRingkasan(mode, offset) {
  if (mode !== KALENDER) return api.laporan.ringkasan(mode, offset);
  const { n, akhir } = jendela(mode, offset);
  const mundurAkhir = Math.max(0, Math.round((hariIniAwal() - akhir) / 864e5));
  const awal = new Date(akhir.getFullYear(), akhir.getMonth(), 1);
  const mundurAwal = Math.round((hariIniAwal() - awal) / 864e5);
  const halaman = [];
  for (let h = Math.floor(mundurAkhir / 31); h <= Math.floor(mundurAwal / 31); h++) halaman.push(api.laporan.ringkasan(31, h));
  const isi = await Promise.all(halaman);
  const sesudah = new Date(awal);
  sesudah.setDate(n + 1);
  return { awal, akhir: sesudah, deret: isi.flatMap((r) => r.deret), target: isi.flatMap((r) => r.target || []) };
}

// Lengkapin deret harian dari backend (yang cuma balikin hari-hari yang ADA transaksinya)
// jadi n-hari penuh berturut-turut, biar grafik batangnya rata kayak semula.
function deretPenuh({ n, akhir }, sparse, targetSparse = []) {
  const byTgl = new Map(sparse.map((r) => [new Date(r.hari).toDateString(), r]));
  // Target dikunci pakai toDateString() yang sama kayak deret transaksi - kolom `tanggal` di
  // database bertipe DATE (tanpa jam), jadi aman dibanding per-hari tanpa urusan zona waktu.
  const byTarget = new Map(targetSparse.map((r) => [new Date(r.tanggal).toDateString(), Number(r.jumlah)]));
  const arr = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(akhir);
    d.setDate(akhir.getDate() - i);
    const match = byTgl.get(d.toDateString());
    arr.push({
      d,
      v: match ? Number(match.untung) : 0,
      omzet: match ? Number(match.omzet) : 0,
      // 0 berarti "hari itu nggak pasang target" - dibedain dari target yang beneran diisi,
      // supaya grafiknya nggak nampilin garis target di hari yang emang nggak ditargetin.
      target: byTarget.get(d.toDateString()) || 0,
    });
  }
  return arr;
}

// Kelompokkan deret HARIAN jadi mingguan, MUNDUR dari hari paling baru - minggu terakhir selalu genap 7 hari,
// sisanya numpuk di minggu paling lama. Dipakai grafik target 1 bulan: 30 pasang batang + garis target nggak kebaca.
// a & b = indeks hari pertama/terakhirnya di deret harian, biar tap minggu & tap hari pakai bentuk pilihan yang sama.
function keMingguan(data) {
  const minggu = [];
  for (let akhir = data.length; akhir > 0; akhir -= 7) {
    const a = Math.max(0, akhir - 7);
    minggu.unshift(ringkasBaris(data, a, akhir - 1));
  }
  return minggu;
}
function ringkasBaris(data, a, b) {
  const isi = data.slice(a, b + 1);
  const jumlah = (k) => isi.reduce((n, x) => n + x[k], 0);
  return { a, b, awal: isi[0].d, akhir: isi[isi.length - 1].d, omzet: jumlah('omzet'), target: jumlah('target') };
}

const URUT_GRAFIK = ['untung', 'pie', 'target'];
const NAMA_GRAFIK = { untung: 'grafik untung', pie: 'untung vs modal', target: 'target vs jualan' };
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const tglPanjang = (d) => d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' });

export default function Laporan() {
  const { S, targetSetoran } = useApp();
  const [rngN, setRngN] = useState(7);
  const [rngOffset, setRngOffset] = useState(0);
  const [pilih, setPilih] = useState(null); // null | [a, b] = indeks hari pertama & terakhir yang ditap di grafik
  const [kasJenis, setKasJenis] = useState(null); // null | 'masuk' | 'modal'
  const [ringkasan, setRingkasan] = useState(null);
  const [untungLalu, setUntungLalu] = useState(null); // total untung periode sebelumnya; null = belum ada / nggak ada catatan
  const [grafik, setGrafik] = useState('untung');
  const [dragX, setDragX] = useState(0); // geseran jari (px) di atas posisi tampilan sekarang
  const [transisi, setTransisi] = useState(true); // mati selama jari nempel, biar geserannya 1:1
  const [trxHari, setTrxHari] = useState(null); // transaksi hari yang ditap, dari server; null = lagi dimuat / gagal
  const sentuhXRef = useRef(null);
  const barusGeserRef = useRef(false); // click yang nyusul setelah geser jangan dianggap tap grafik

  // S.trx & targetSetoran ikut jadi pemicu, bukan cuma rentang tanggal: catat jualan baru atau ganti target harus
  // langsung kelihatan di grafik. Dua-duanya angka, jadi nggak bikin fetch berulang tiap render.
  useEffect(() => {
    let hidup = true;
    ambilRingkasan(rngN, rngOffset).then((r) => hidup && setRingkasan(r));
    // Cuma pembanding: kalau gagal, baris naik/turunnya aja yang nggak tampil.
    // Bulan yang masih jalan nggak dibandingin sama bulan lalu yang udah penuh - pasti keliatan turun.
    if (rngN !== KALENDER || rngOffset > 0) {
      ambilRingkasan(rngN, rngOffset + 1)
        .then((r) => {
          const lalu = deretPenuh(jendela(rngN, rngOffset + 1), r.deret);
          if (hidup) setUntungLalu(lalu.some((x) => x.v || x.omzet) ? lalu.reduce((n, x) => n + x.v, 0) : null);
        })
        .catch(() => hidup && setUntungLalu(null));
    }
    return () => {
      hidup = false;
    };
  }, [rngN, rngOffset, S.trx, targetSetoran]);

  const data = useMemo(
    () => (ringkasan ? deretPenuh(jendela(rngN, rngOffset), ringkasan.deret, ringkasan.target || []) : []),
    [ringkasan, rngN, rngOffset]
  );
  const barisTarget = useMemo(() => (rngN !== 7 ? keMingguan(data) : data.map((_, i) => ringkasBaris(data, i, i))), [rngN, data]);

  // Transaksi di HP cuma 150 terakhir, jadi tanggal yang agak lama bisa keliatan kosong padahal ada isinya.
  // Yang ditap diambil dari server; selama belum nyampe (atau lagi offline) pakai yang ada di HP.
  const dariMs = pilih && data[pilih[0]] ? data[pilih[0]].d.getTime() : null;
  const sampaiMs = pilih && data[pilih[1]] ? new Date(data[pilih[1]].d).setHours(23, 59, 59, 999) : null;
  useEffect(() => {
    setTrxHari(null);
    if (dariMs === null) return;
    let hidup = true;
    api.transaksi
      .rentang(new Date(dariMs).toISOString(), new Date(sampaiMs).toISOString())
      .then((r) => hidup && setTrxHari(r.map(normTransaksi)))
      .catch(() => {});
    return () => {
      hidup = false;
    };
  }, [dariMs, sampaiMs, S.trx]);

  const gantiRentang = (n, offset) => {
    setRngN(n);
    setRngOffset(offset);
    setPilih(null);
    setUntungLalu(null);
  };
  // Tap yang sama sekali lagi = balik ke rentang penuh.
  const tapGrafik = (a, b = a) => {
    if (barusGeserRef.current) return;
    setPilih((p) => (p && p[0] === a && p[1] === b ? null : [a, b]));
  };

  const sentuhX = (e) => (e.changedTouches ? e.changedTouches[0].clientX : e.clientX);
  const sentuhMulai = (e) => {
    sentuhXRef.current = sentuhX(e);
    barusGeserRef.current = false;
    setTransisi(false);
  };
  const sentuhGerak = (e) => {
    if (sentuhXRef.current === null) return;
    const geser = sentuhX(e) - sentuhXRef.current;
    if (Math.abs(geser) > 8) barusGeserRef.current = true;
    const i = URUT_GRAFIK.indexOf(grafik);
    const mentok = (i === 0 && geser > 0) || (i === URUT_GRAFIK.length - 1 && geser < 0);
    setDragX(mentok ? geser / 3 : geser); // di ujung ditahan, tanda nggak ada tampilan lagi
  };
  const sentuhSelesai = (e) => {
    if (sentuhXRef.current === null) return;
    const geser = sentuhX(e) - sentuhXRef.current;
    sentuhXRef.current = null;
    setTransisi(true);
    setDragX(0);
    if (Math.abs(geser) > 40) {
      const i = URUT_GRAFIK.indexOf(grafik) + (geser < 0 ? 1 : -1);
      setGrafik(URUT_GRAFIK[Math.min(URUT_GRAFIK.length - 1, Math.max(0, i))]);
    }
  };

  if (!data.length) return null;

  const [a, b] = pilih || [0, data.length - 1];
  const terpilih = data.slice(a, b + 1);
  const untung = terpilih.reduce((n, x) => n + x.v, 0);
  const omzet = terpilih.reduce((n, x) => n + x.omzet, 0);
  const target = terpilih.reduce((n, x) => n + x.target, 0);
  const namaRentang = !pilih
    ? rngN === 7
      ? '7 hari'
      : rngN === 30
        ? '1 bulan'
        : data[0].d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
    : a === b
      ? tglPanjang(data[a].d)
      : `${tglID(data[a].d)} – ${tglID(data[b].d)}`;

  // Daftar transaksi: ikut hari yang ditap. Nggak ada yang ditap = hari ini.
  const awalTrx = pilih ? new Date(data[a].d) : new Date();
  awalTrx.setHours(0, 0, 0, 0);
  const akhirTrx = pilih ? new Date(data[b].d) : new Date();
  akhirTrx.setHours(0, 0, 0, 0);
  akhirTrx.setDate(akhirTrx.getDate() + 1);
  const labelTrx = pilih ? namaRentang : 'hari ini';
  const lampau = !pilih && rngOffset > 0; // lagi liat periode lama: daftar 'hari ini' nggak nyambung
  const trxSemua = (pilih && trxHari ? trxHari : S.transaksi).filter((t) => {
    const w = new Date(t.waktu);
    return w >= awalTrx && w < akhirTrx;
  });
  // Hari ini dibatesin 8 biar ringkas; hari yang sengaja ditap ditampilin semua.
  const trxTampil = pilih ? trxSemua : lampau ? [] : trxSemua.slice(0, 8);

  // Uang masuk & modal dari catatan kas. Default-nya rentang PENUH (bukan hari ini) biar nyambung sama angka untung.
  const rentangKas = pilih
    ? { awal: awalTrx, akhir: akhirTrx, label: namaRentang }
    : { awal: new Date(ringkasan?.awal || 0), akhir: new Date(ringkasan?.akhir || 0), label: namaRentang };
  const jumlahKas = (log) =>
    log.filter((m) => new Date(m.waktu) >= rentangKas.awal && new Date(m.waktu) < rentangKas.akhir).reduce((n, m) => n + m.jml, 0);
  const masuk = jumlahKas(S.masukLog);
  const modal = jumlahKas(S.modalLog);

  // Modal = duit keluar buat BELANJA STOK di rentang ini, belum tentu barangnya udah laku. Jadi perbandingan ini soal
  // arus kas, bukan rugi/laba akuntansi. Untung minus nggak bisa jadi potongan pie, dipatok 0.
  const selisih = untung - modal;
  const totalPie = Math.max(untung, 0) + modal;
  const persenUntung = totalPie > 0 ? (Math.max(untung, 0) / totalPie) * 100 : 0;

  // Dipatok ke yang TERBESAR antara omzet & target, biar garis target nggak nongol di luar grafik.
  const maxTarget = Math.max(1, ...barisTarget.map((x) => Math.max(x.omzet, x.target)));
  const beda = untungLalu === null ? null : untung - untungLalu;

  const laris = Object.entries(S.terjual)
    .sort((x, y) => y[1] - x[1])
    .slice(0, 3)
    .map(([id, n]) => ({ p: S.produk.find((x) => x.id === id), n }))
    .filter((x) => x.p);

  return (
    <>
      <div style={{ paddingTop: 14 }}>
        <p className="p-h1">Untung rugi</p>
      </div>

      <div className="dua-kolom">
      <div className="kol">
      <Saku
        kartu={
          <div className="rangebar">
            <button aria-label="Sebelumnya" onClick={() => gantiRentang(rngN, rngOffset + 1)}>
              &lsaquo;
            </button>
            <b>
              {rngN === KALENDER ? data[0].d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) : `${tglID(data[0].d)} – ${tglID(data[data.length - 1].d)}`}
            </b>
            <button aria-label="Sesudahnya" disabled={rngOffset === 0} onClick={() => gantiRentang(rngN, rngOffset - 1)}>
              &rsaquo;
            </button>
          </div>
        }
      >
        <div className="dompet-isi">
          <p className="lbl">Untung {namaRentang}</p>
          <p className="big p-num">{rupiah(untung)}</p>
          {pilih ? (
            <p className="delta">
              <button className="lihat-semua" onClick={() => setPilih(null)}>
                Lihat {rngN === 7 ? '7 hari' : '1 bulan'} penuh
              </button>
            </p>
          ) : (
            beda !== null && (
              <p className="delta">
                {beda === 0
                  ? 'Sama kayak periode sebelumnya'
                  : `${beda > 0 ? 'Naik' : 'Turun'} ${rupiah(Math.abs(beda))} dari ${rngN === 7 ? '7 hari' : rngN === 30 ? '30 hari' : 'bulan'} sebelumnya`}
              </p>
            )
          )}
        </div>
      </Saku>

      <div className="bento">
        <button className="tile tap" onClick={() => setKasJenis('masuk')}>
          <Ikon nama="modal" />
          <span className="k">Uang masuk</span>
          <span className="v p-num">{singkat(masuk)}</span>
        </button>
        <button className="tile tap" onClick={() => setKasJenis('modal')}>
          <Ikon nama="belanja" />
          <span className="k">Modal</span>
          <span className="v p-num">{singkat(modal)}</span>
        </button>
      </div>

      <section className="panel-beranda grafik-panel">
        {rngN === KALENDER ? (
          <Kalender data={data} pilih={pilih} onTap={(i) => setPilih((p) => (p && p[0] === i ? null : [i, i]))} />
        ) : (
        <>
        <div
          className="geser-jendela"
          onTouchStart={sentuhMulai}
          onTouchMove={sentuhGerak}
          onTouchEnd={sentuhSelesai}
          onTouchCancel={sentuhSelesai}
          onMouseDown={sentuhMulai}
          onMouseMove={sentuhGerak}
          onMouseUp={sentuhSelesai}
          onMouseLeave={sentuhSelesai}
        >
          <div
            className="geser-rel"
            style={{
              transform: `translate3d(calc(${URUT_GRAFIK.indexOf(grafik)} * (-100% - 24px) + ${dragX}px), 0, 0)`,
              transition: transisi ? undefined : 'none',
            }}
          >
            <div className="geser-slide" inert={grafik !== 'untung'}>
              <h2>Untung per hari</h2>
              {rngN === 7 ? <GrafikBatang data={data} pilih={pilih} onTap={tapGrafik} /> : <GrafikGaris data={data} pilih={pilih} onTap={tapGrafik} />}
            </div>

            <div className="geser-slide" inert={grafik !== 'pie'}>
              <h2>Untung vs modal keluar</h2>
              <div className="pie-baris">
                <div
                  className="pie"
                  style={{ background: totalPie > 0 ? `conic-gradient(var(--untung) 0 ${persenUntung}%, var(--aksen) ${persenUntung}% 100%)` : 'var(--bg)' }}
                />
                <div className="pie-ket">
                  <p>
                    <i style={{ background: 'var(--untung)' }} />
                    <span>Untung</span>
                    <b className="p-num">{rupiah(untung)}</b>
                  </p>
                  <p>
                    <i style={{ background: 'var(--aksen)' }} />
                    <span>Modal keluar</span>
                    <b className="p-num">{rupiah(modal)}</b>
                  </p>
                </div>
              </div>
              <p className="grafik-ket">
                {modal === 0
                  ? 'Belum ada belanja stok tercatat di periode ini.'
                  : selisih >= 0
                    ? `Untung udah nutup modal, lebih ${rupiah(selisih)}.`
                    : `Untung belum nutup modal, kurang ${rupiah(-selisih)}. Wajar kalau baru belanja stok banyak, belum tentu rugi.`}
              </p>
            </div>

            {/* Batangnya OMZET, bukan untung: target itu target setoran/isi laci, jadi yang adil dibandingin duit masuk. */}
            <div className="geser-slide" inert={grafik !== 'target'}>
              <h2>Target vs jualan</h2>
              <p className="grafik-ket atas">
                {rupiah(omzet)}
                {target > 0 ? ` dari target ${rupiah(target)} (${Math.round((omzet / target) * 100)}%)` : ', belum ada target dipasang'}
              </p>
              <div className="grafik rendah">
                <div className="batang-baris">
                  {barisTarget.map((h, i) => (
                    <button
                      key={h.a}
                      className={(pilih ? h.a <= a && h.b >= b : i === barisTarget.length - 1) ? 'on' : ''}
                      onClick={() => tapGrafik(h.a, h.b)}
                      aria-label={`${tglID(h.awal)}, jualan ${rupiah(h.omzet)}, target ${rupiah(h.target)}`}
                    >
                      <span className="tiang">
                        <i className={h.target > 0 && h.omzet >= h.target ? 'kekejar' : ''} style={{ height: (h.omzet / maxTarget) * 100 + '%' }} />
                        {h.target > 0 && <em style={{ bottom: (h.target / maxTarget) * 100 + '%' }} />}
                      </span>
                      <small>{rngN === 7 ? HARI[h.awal.getDay()] : tglID(h.awal)}</small>
                    </button>
                  ))}
                </div>
              </div>
              {target > 0 && <p className="grafik-ket">Garis putus-putus = target. Batang hijau = kekejar.</p>}
            </div>
          </div>
        </div>

        <div className="grafik-titik">
          {URUT_GRAFIK.map((v) => (
            <button key={v} type="button" aria-label={`Lihat ${NAMA_GRAFIK[v]}`} aria-current={grafik === v} onClick={() => setGrafik(v)}>
              <i />
            </button>
          ))}
        </div>

        </>
        )}

        <div className="segkecil">
          <button className={rngN === 7 ? 'on' : ''} onClick={() => gantiRentang(7, 0)}>
            7 hari
          </button>
          <button className={rngN === 30 ? 'on' : ''} onClick={() => gantiRentang(30, 0)}>
            1 bulan
          </button>
          <button className={rngN === KALENDER ? 'on' : ''} onClick={() => gantiRentang(KALENDER, 0)}>
            Kalender
          </button>
        </div>
      </section>

      </div>
      <div className="kol">
      <p className="p-sec">Transaksi {lampau ? '' : labelTrx}</p>
      <div className="card">
        {trxTampil.length === 0 && (
          <div className="kosong">
            {lampau ? `Tap ${rngN === KALENDER ? 'tanggal' : 'grafik'} di atas buat lihat transaksinya` : `Belum ada transaksi tercatat ${labelTrx}`}
          </div>
        )}
        {trxTampil.map((x, i) => (
          <div className="item" key={i}>
            <div style={{ flex: 1 }}>
              <div className="nama">{x.items.join(', ')}</div>
              <div className="tgl">
                {jamID(x.waktu)} · {x.oleh}
                {x.mode === 'kasbon' ? ' · kasbon ' + x.pembeli : ''}
              </div>
            </div>
            <div className="kanan p-num">{rupiah(x.total)}</div>
          </div>
        ))}
      </div>

      <p className="p-sec">Paling laris</p>
      <div className="card">
        {laris.length === 0 && <div className="kosong">Belum ada penjualan tercatat</div>}
        {laris.map(({ p, n }, i) => (
          <div className="item" key={p.id}>
            <div className="rk">{i + 1}</div>
            <ProductIcon id={p.id} foto={p.foto} />
            <div className="nama">{p.nama}</div>
            <div className="kanan">
              <span className="p-num">{n}</span>
            </div>
          </div>
        ))}
      </div>

      <p className="p-sec">Ngendap di rak</p>
      <div className="card">
        {S.ngendap.length === 0 && <div className="kosong">Tidak ada barang yang ngendap</div>}
        {S.ngendap.map((p) => (
          <div className="item" key={p.id}>
            <div className="rk dim">-</div>
            <div>
              <div className="nama">{p.nama}</div>
              <div className="tgl">{p.terakhirLaku ? `Laku terakhir ${tglID(p.terakhirLaku)}` : 'Belum pernah laku'}</div>
            </div>
            <div className="kanan">
              <span className="p-num">{p.stok}</span>
            </div>
          </div>
        ))}
      </div>

      </div>
      </div>

      {kasJenis && <SheetKas jenis={kasJenis} rentang={rentangKas} onClose={() => setKasJenis(null)} />}
    </>
  );
}

function Kalender({ data, pilih, onTap }) {
  const kini = hariIniAwal().getTime();
  const adaTarget = data.some((h) => h.target > 0);
  return (
    <div className="kalender">
      {HARI.map((h) => (
        <small key={h}>{h}</small>
      ))}
      {data.map((h, i) => {
        const ada = h.v !== 0 || h.omzet > 0;
        const kekejar = h.target > 0 && h.omzet >= h.target;
        const terpilih = !!pilih && pilih[0] === i;
        return (
          <button
            key={i}
            style={i === 0 ? { gridColumnStart: h.d.getDay() + 1 } : undefined}
            className={(terpilih ? 'on' : '') + (h.d.getTime() === kini ? ' kini' : '')}
            disabled={h.d.getTime() > kini}
            aria-pressed={terpilih}
            aria-label={`${tglPanjang(h.d)}, ${ada ? 'untung ' + rupiah(h.v) : 'nggak ada jualan'}${kekejar ? ', target kekejar' : ''}`}
            onClick={() => onTap(i)}
          >
            {h.d.getDate()}
            <i className={kekejar ? 'kekejar' : ada ? 'ada' : ''} />
          </button>
        );
      })}
      <p className="grafik-ket">
        <i className="ada" /> ada jualan
        {adaTarget && (
          <>
            <i className="kekejar" /> target kekejar
          </>
        )}
      </p>
    </div>
  );
}

// Label angka yang nempel di titik/batang terpilih. x = posisi mendatar 0..1; digeser sebanding biar nggak keluar kartu.
function LabelTitik({ x, hari }) {
  return (
    <div className="label-titik" style={{ left: x * 100 + '%', transform: `translateX(-${x * 100}%)` }}>
      <b className="p-num">{rupiah(hari.v)}</b>
      <span>{tglID(hari.d)}</span>
    </div>
  );
}

function GrafikBatang({ data, pilih, onTap }) {
  const max = Math.max(1, ...data.map((x) => x.v));
  const aktif = pilih ? pilih[0] : data.length - 1;
  return (
    <div className="grafik">
      <LabelTitik x={(aktif + 0.5) / data.length} hari={data[aktif]} />
      <div className="batang-baris">
        {data.map((h, i) => (
          <button key={i} className={i === aktif ? 'on' : ''} onClick={() => onTap(i)} aria-label={`${tglPanjang(h.d)}, untung ${rupiah(h.v)}`}>
            <span className="tiang">
              <i style={{ height: (Math.max(0, h.v) / max) * 100 + '%' }} />
            </span>
            <small>{HARI[h.d.getDay()]}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

// Garis LURUS antar hari, sengaja nggak dilengkungin: lengkungan bikin puncak/lembah yang nggak pernah ada di catatan.
function GrafikGaris({ data, pilih, onTap }) {
  const n = data.length;
  const atas = Math.max(1, ...data.map((h) => h.v));
  const bawah = Math.min(0, ...data.map((h) => h.v));
  const xOf = (i) => i / (n - 1);
  const yOf = (v) => 1 - (v - bawah) / (atas - bawah);
  const aktif = pilih ? pilih[1] : n - 1;
  const titik = data.map((h, i) => `${xOf(i) * 100},${yOf(h.v) * 100}`).join(' ');

  const tap = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    onTap(Math.min(n - 1, Math.max(0, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  };
  const tombol = (e) => {
    const ke = { ArrowLeft: aktif - 1, ArrowRight: aktif + 1 }[e.key];
    if (ke === undefined || ke < 0 || ke >= n) return;
    e.preventDefault();
    onTap(ke);
  };

  return (
    <div className="grafik">
      <LabelTitik x={xOf(aktif)} hari={data[aktif]} />
      <div
        className="garis-bidang"
        role="slider"
        tabIndex={0}
        aria-label="Untung per hari"
        aria-valuemin={0}
        aria-valuemax={n - 1}
        aria-valuenow={aktif}
        aria-valuetext={`${tglPanjang(data[aktif].d)}, untung ${rupiah(data[aktif].v)}`}
        onClick={tap}
        onKeyDown={tombol}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line className="nol" x1="0" x2="100" y1={yOf(0) * 100} y2={yOf(0) * 100} />
          <line className="penunjuk" x1={xOf(aktif) * 100} x2={xOf(aktif) * 100} y1="0" y2="100" />
          <polyline points={titik} />
        </svg>
        <i className="bulatan" style={{ left: xOf(aktif) * 100 + '%', top: yOf(data[aktif].v) * 100 + '%' }} />
      </div>
      <div className="garis-tgl">
        {[0, 1, 2, 3].map((k) => (
          <small key={k}>{tglID(data[Math.round((k * (n - 1)) / 3)].d)}</small>
        ))}
      </div>
    </div>
  );
}

// `rentang` (dari rentangTrx di Laporan()) - detail riwayat di sini SEKARANG ikut kefilter ke
// tanggal/minggu yang lagi dipilih di grafik, SAMA persis kayak angka total yang ditampilin di
// tile "Uang masuk"/"Modal" (dulu tile-nya kefilter ke rentang, tapi sheet detailnya nampilin
// SEMUA riwayat tanpa filter - angkanya nggak nyambung sama daftar yang keliatan pas dibuka).
function SheetKas({ jenis, rentang, onClose }) {
  const { S, refreshData, toast } = useApp();
  const [isiForm, setIsiForm] = useState(false);
  const [jumlah, setJumlah] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [loading, setLoading] = useState(false);

  // Catat modal MANUAL. Sebelum ini modal_log cuma keisi sebagai efek samping masuk-stok & scan
  // nota - nggak ada cara nyatet "saya nyetor duit ke warung" tanpa ngarang barang dulu.
  const simpanModal = async () => {
    const n = Number(jumlah);
    if (!Number.isFinite(n) || n <= 0) return toast('Jumlah modal harus lebih dari 0');
    setLoading(true);
    try {
      await api.laporan.catatModal(n, keterangan.trim() || 'Modal masuk');
      toast(`Modal <b>${rupiah(n)}</b> dicatat`);
      setJumlah('');
      setKeterangan('');
      setIsiForm(false);
      await refreshData();
    } catch (e) {
      toast(e.message || 'Gagal mencatat modal');
    } finally {
      setLoading(false);
    }
  };

  const baris = (jenis === 'masuk' ? S.masukLog : S.modalLog)
    .filter((b) => new Date(b.waktu) >= rentang.awal && new Date(b.waktu) < rentang.akhir)
    .slice()
    .sort((a, b) => new Date(b.waktu) - new Date(a.waktu));
  const totalSemua = baris.reduce((a, b) => a + b.jml, 0);

  return (
    <div className="sheet show">
      <div className="panel">
        <h3>{jenis === 'masuk' ? 'Riwayat uang masuk' : 'Riwayat modal'}</h3>
        <p>
          {rentang.label} · total {rupiah(totalSemua)}
        </p>
        <div className="card">
          {baris.length === 0 && <div className="kosong">Belum ada catatan</div>}
          {baris.slice(0, 40).map((b, i) => (
            <div className="item" key={i}>
              <div style={{ flex: 1 }}>
                <div className="nama">{b.ket}</div>
                <div className="tgl">
                  {tglID(b.waktu)} · {jenis === 'masuk' ? (b.metode || 'Tunai') + ' · ' + jamID(b.waktu) : jamID(b.waktu)}
                </div>
              </div>
              <div className="kanan p-num">{rupiah(b.jml)}</div>
            </div>
          ))}
        </div>
        {jenis === 'modal' && (
          isiForm ? (
            <>
              <div className="field" style={{ marginTop: 14 }}>
                <label>Jumlah modal masuk (Rp)</label>
                <input type="number" inputMode="numeric" value={jumlah} onChange={(e) => setJumlah(e.target.value)} placeholder="0" />
              </div>
              <div className="field">
                <label>Keterangan (opsional)</label>
                <input value={keterangan} onChange={(e) => setKeterangan(e.target.value)} placeholder="Modal masuk" />
              </div>
              <button className="btn utama" style={{ width: '100%' }} onClick={simpanModal} disabled={loading}>
                {loading ? 'Menyimpan…' : 'Simpan modal'}
              </button>
              <button className="btn" style={{ width: '100%', marginTop: 8 }} onClick={() => setIsiForm(false)}>
                Batal
              </button>
            </>
          ) : (
            <button className="btn utama" style={{ width: '100%', marginTop: 14 }} onClick={() => setIsiForm(true)}>
              + Catat modal masuk
            </button>
          )
        )}
        <button className="btn" style={{ width: '100%', marginTop: 8 }} onClick={onClose}>
          Tutup
        </button>
      </div>
    </div>
  );
}
