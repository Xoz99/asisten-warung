import { bulanLabel, rupiah, tampilHp, tgl, waktuRelatif } from '../lib/format.js';
import GrafikKas from '../komponen/GrafikKas.jsx';
import { Gagal, Kosong, Memuat, useData } from '../komponen/Ui.jsx';
import { NAMA_AKSI, ringkasDetail } from './Admin.jsx';

// Dashboard: satu layar buat mutusin "apa yang perlu diurus hari ini". Titik fokusnya pemasukan bulan ini; di
// bawahnya arus kas & pipeline, terus yang butuh tindakan (trial habis, tagihan belum dibayar), baru aktivitas.
const NAMA_TAHAP_CRM = { awareness: 'Awareness', trial: 'Trial 7 hari', konversi: 'Konversi', repeat_order: 'Repeat order', stuck: 'Stuck' };

export default function Dashboard({ api }) {
  const { data: d, error, muat } = useData(api, '/dashboard');
  const bulanIni = new Date().toISOString().slice(0, 7);

  if (error) return <Gagal apa="dashboard" pesan={error} onUlang={muat} />;
  if (!d) return <Memuat apa="dashboard" />;

  const kasIni = d.kas.find((k) => k.bulan === bulanIni) || { masuk: 0, keluar: 0 };
  const t = d.warung.tahap;
  const pipelineTerbuka = d.crm.reduce((a, c) => a + c.nilai, 0);
  const leadTerbuka = d.crm.reduce((a, c) => a + c.n, 0);
  // Bulan lalu udah sebulan penuh, bulan ini belum tentu: ditulis jelas di sebelah persennya biar nggak salah baca.
  const kasLalu = d.kas[d.kas.findIndex((k) => k.bulan === bulanIni) - 1];
  const ubah = kasLalu?.masuk > 0 ? Math.round(((kasIni.masuk - kasLalu.masuk) / kasLalu.masuk) * 100) : null;

  return (
    <>
      <h1 className="db-judul">Dashboard</h1>

      <section className="adm-dashboard-atas" aria-label="Ringkasan">
        <a href="#/keuangan" className="adm-kartu adm-stat fokus">
          <span className="adm-label">Pemasukan {bulanLabel(bulanIni)}</span>
          <span className="nilai p-num">{rupiah(kasIni.masuk)}</span>
          <span className="adm-redup">Keluar {rupiah(kasIni.keluar)}</span>
        </a>
        <a href="#/leads/warung" className="adm-kartu adm-stat">
          <span className="adm-label">Warung berlangganan</span>
          <span className="nilai p-num">{t.langganan || 0}</span>
          <span className="adm-redup">
            {t.trial || 0} lagi trial, {d.warung.baru30} daftar 30 hari terakhir
          </span>
        </a>
        <a href="#/keuangan/pembayaran" className="adm-kartu adm-stat">
          <span className="adm-label">Tagihan menunggu</span>
          <span className="nilai p-num">{d.tagihan.n}</span>
          <span className="adm-redup">{rupiah(d.tagihan.total)} belum dibayar</span>
        </a>
        <a href="#/leads/crm" className="adm-kartu adm-stat">
          <span className="adm-label">Pipeline CRM</span>
          <span className="nilai p-num">{rupiah(pipelineTerbuka)}</span>
          <span className="adm-redup">{leadTerbuka} lead masih jalan</span>
        </a>
      </section>

      {!d.produkAktif && (
        <Gagal apa="data Warung Pintar" pesan="Database produk belum disambungin (WARUNG_PINTAR_DATABASE_URL di .env manajemen)." />
      )}

      <div className="db-baris">
        <section className="adm-kartu db-kas" aria-label="Uang masuk vs keluar, 6 bulan terakhir">
          <div className="db-kas-atas">
            <div>
              <span className="adm-label">Saldo kas</span>
              <div className="db-angka">
                <span className="db-besar p-num">{rupiah(d.saldo)}</span>
                {ubah !== null && (
                  <span className={'db-ubah' + (ubah >= 0 ? ' naik' : '')}>
                    Pemasukan{' '}
                    <b>
                      {ubah >= 0 ? 'naik' : 'turun'} {Math.abs(ubah)}%
                    </b>{' '}
                    dari {bulanLabel(kasLalu.bulan)} (sebulan penuh)
                  </span>
                )}
              </div>
            </div>
            <a className="adm-link" href="#/keuangan" style={{ whiteSpace: 'nowrap' }}>
              Detail keuangan
            </a>
          </div>
          <GrafikKas kas={d.kas} />
        </section>

        <section className="adm-kartu">
          <div className="adm-kartu-kepala">
            <h2>Pipeline CRM per tahap</h2>
            <a className="adm-link" href="#/leads/crm">
              Buka CRM
            </a>
          </div>
          {leadTerbuka === 0 ? (
            <Kosong judul="Belum ada lead CRM" aksi={<a className="btn kecil utama" href="#/leads/crm">Tambah lead</a>}>
              Lead CRM diisi manual sama tim (prospek perusahaan, nilai deal, tahapnya).
            </Kosong>
          ) : (
            <>
              <div className="db-porsi" aria-hidden="true">
                {d.crm.map((c) => c.n > 0 && <i key={c.tahap} className={'tahap-' + c.tahap} style={{ flex: c.n }} />)}
              </div>
              <ul className="db-tahap">
                {d.crm.map((c) => (
                  <li key={c.tahap} className={'tahap-' + c.tahap}>
                    <i aria-hidden="true" />
                    <div>
                      {NAMA_TAHAP_CRM[c.tahap]}
                      <div className="adm-redup">{c.n} lead</div>
                    </div>
                    <span className="p-num">{rupiah(c.nilai)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <div className="db-baris rata">
        <section className="adm-kartu">
          <div className="adm-kartu-kepala">
            <h2>Perlu ditindaklanjuti</h2>
          </div>
          <h3 className="db-sub">
            Trial habis, belum bayar ({t.trial_habis || 0})
          </h3>
          {d.trialHabis.length === 0 ? (
            <p className="adm-redup" style={{ margin: '0 0 16px' }}>
              Nggak ada warung yang trial-nya habis tanpa bayar.
            </p>
          ) : (
            <ul className="adm-daftar">
              {d.trialHabis.map((w) => (
                <li key={w.id}>
                  <div>
                    <b>{w.nama}</b> <span className="adm-redup">@{w.username}</span>
                    <div className="adm-redup">
                      Trial habis {tgl(w.lisensi_berlaku_sampai)}
                      {w.sales_kode ? ` · sales ${w.sales_kode}` : ''}
                    </div>
                  </div>
                  <div className="adm-kanan">
                    {w.no_hp ? (
                      <a className="btn kecil" href={`https://wa.me/${w.no_hp}`} target="_blank" rel="noopener noreferrer">
                        WA {tampilHp(w.no_hp)}
                      </a>
                    ) : (
                      <span className="adm-redup">Nomor belum diisi</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <h3 className="db-sub">
            Tagihan belum dibayar ({d.tagihan.n})
          </h3>
          {d.menunggu.length === 0 ? (
            <p className="adm-redup" style={{ margin: 0 }}>
              Semua tagihan udah beres.
            </p>
          ) : (
            <ul className="adm-daftar">
              {d.menunggu.map((p) => (
                <li key={p.order_id}>
                  <div>
                    <b>{p.nama}</b> <span className="adm-redup">@{p.username}</span>
                    <div className="adm-redup">
                      Paket {p.plan} · dibuat {waktuRelatif(p.created_at)}
                    </div>
                  </div>
                  <div className="adm-kanan">
                    <b className="p-num">{rupiah(p.jumlah)}</b>
                    <span className="adm-chip kuning">Menunggu</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="adm-kartu">
          <div className="adm-kartu-kepala">
            <h2>Sales bulan ini</h2>
          </div>
          {d.sales.length === 0 ? (
            <Kosong judul="Belum ada sales aktif" aksi={<a className="btn kecil" href="#/leads/sales">Tambah sales</a>}>
              Sales yang ditambah bakal punya link daftar sendiri.
            </Kosong>
          ) : (
            <ul className="adm-daftar">
              {d.sales.map((s, i) => (
                <li key={s.kode}>
                  <div>
                    <b>
                      {i + 1}. {s.nama}
                    </b>{' '}
                    <span className="adm-redup">{s.kode}</span>
                    <div className="adm-redup">
                      {s.warung} warung · {s.bayar} pernah bayar
                    </div>
                  </div>
                  <b className="p-num">{rupiah(s.omzet_bulan_ini)}</b>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="adm-kartu">
        <div className="adm-kartu-kepala">
          <h2>Aktivitas tim terbaru</h2>
          <a className="adm-link" href="#/pengaturan/tim">
            Semua aktivitas
          </a>
        </div>
        {d.log.length === 0 ? (
          <p className="adm-redup" style={{ margin: 0 }}>
            Belum ada aktivitas admin yang kecatat.
          </p>
        ) : (
          <ul className="adm-daftar">
            {d.log.map((l) => (
              <li key={l.id}>
                <div>
                  <b>{l.admin_nama || '(terminal)'}</b> {NAMA_AKSI[l.aksi] || l.aksi}
                  <div className="adm-redup">{ringkasDetail(l.detail)}</div>
                </div>
                <span className="adm-redup" style={{ whiteSpace: 'nowrap' }}>
                  {waktuRelatif(l.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
