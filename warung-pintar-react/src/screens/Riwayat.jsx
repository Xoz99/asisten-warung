import { useApp } from '../state/AppContext.jsx';
import { rupiah } from '../lib/format';

export default function Riwayat() {
  const { S, goTo } = useApp();

  return (
    <>
      <div className="kepala-balik">
        <button onClick={() => goTo('s-home')} aria-label="Kembali">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14.5 5.5 8 12l6.5 6.5" />
          </svg>
        </button>
        <p className="p-h1">Riwayat jaga</p>
      </div>
      <p className="p-sub">Catatan serah terima tiap giliran</p>

      {S.riwayatJaga.length === 0 && (
        <div className="card">
          <div className="kosong">Belum ada serah terima</div>
        </div>
      )}
      <div className="dua-kolom rata">
      {S.riwayatJaga.map((r, i) => {
        const d = new Date(r.waktu);
        return (
          <div className="card" key={i}>
            <div className="between">
              <div className="nama">
                {r.dari} → {r.ke}
              </div>
              <span className="tag">
                {d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} {d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            <div className="item" style={{ border: 0, padding: '12px 0 0' }}>
              <div className="nama">Uang laci</div>
              <div className="kanan p-num">{rupiah(r.uang)}</div>
            </div>
            <div className="item" style={{ padding: '12px 0' }}>
              <div style={{ flex: 1 }}>
                <div className="nama">Penjualan tunai</div>
                <div className="tgl">{r.trx}× transaksi giliran ini</div>
              </div>
              <div className="kanan p-num">{rupiah(r.jual)}</div>
            </div>
            {/* Selisih laci - dulu dihitung & disimpen tiap serah terima tapi NGGAK PERNAH
                ditampilin di layar mana pun, jadi uang kurang nggak pernah ketauan siapa pun.
                Yang kurang dikasih warna merah; yang pas nggak usah rame-rame. */}
            <div className="item" style={{ padding: '0 0 12px' }}>
              <div className="nama">{r.selisih === 0 ? 'Uangnya pas' : r.selisih > 0 ? 'Uang lebih' : 'Uang kurang'}</div>
              <div className="kanan p-num" style={{ color: r.selisih < 0 ? '#E5484D' : undefined }}>
                {r.selisih > 0 ? '+ ' : r.selisih < 0 ? '- ' : ''}
                {rupiah(Math.abs(r.selisih))}
              </div>
            </div>
            <div className="tgl">Stok menipis: {r.habis.length ? r.habis.join(', ') : '-'}</div>
            <div className="tgl">
              Utang baru: {r.utangBaru.length ? r.utangBaru.map((k) => `${k.nama} ${rupiah(k.jml)}`).join(', ') : '-'}
            </div>
          </div>
        );
      })}
      </div>
    </>
  );
}
