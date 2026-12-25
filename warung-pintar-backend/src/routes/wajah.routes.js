import { Router } from 'express';
import { query } from '../db.js';
import { VERSI_MODEL_WAJAH, bacaEmbedding, cocokkanWajah, jarakEuclid } from '../utils/wajah.js';

const router = Router();

const SAMPEL_MAKS = 6; // sampel wajah per pelanggan
const SAMPEL_KEMBAR = 0.2; // jarak di bawah ini = praktis wajah/foto yang sama, nggak perlu disimpen lagi

const embeddingValid = (e) => Array.isArray(e) && e.length === 128 && e.every((x) => typeof x === 'number' && Number.isFinite(x));

// Simpan face descriptor pelanggan (dihitung di client pakai face-api, sesuai PRD 10.3 — bukan face
// recognition universal, cuma buat pelanggan langganan yang sudah didaftarkan).
router.post('/pelanggan/:id/wajah', async (req, res, next) => {
  try {
    const { embedding, versi } = req.body;
    if (!embeddingValid(embedding)) {
      return res.status(400).json({ error: 'embedding wajah wajib diisi (dihitung di client)' });
    }
    // Aplikasi versi lama (masih ke-cache di HP) ngirim descriptor model lama yang nggak bisa dipercaya
    // - ditolak, biar nggak ada data wajah baru yang diem-diem nggak kepakai.
    if (versi !== VERSI_MODEL_WAJAH) {
      return res.status(426).json({ error: 'Aplikasi perlu diperbarui dulu - tutup lalu buka lagi aplikasinya' });
    }
    const { rows: pRows } = await query('SELECT id FROM pelanggan WHERE id=$1 AND warung_id=$2', [req.params.id, req.warungId]);
    if (!pRows.length) return res.status(404).json({ error: 'Pelanggan tidak ditemukan' });
    // Data wajah model lama orang ini dibuang - udah digantiin yang baru.
    await query("DELETE FROM pelanggan_wajah WHERE pelanggan_id=$1 AND jsonb_typeof(embedding) = 'array'", [req.params.id]);
    // Selain foto pendaftaran, endpoint ini juga nerima wajah yang DIKONFIRMASI pemilik pas kenal wajah (SheetWajah)
    // - sampel dari kamera & cahaya warung sendiri. Yang hampir kembar sama sampel yang udah ada nggak nambah apa-apa,
    // jadi dilewat.
    const { rows: ada } = await query('SELECT embedding FROM pelanggan_wajah WHERE pelanggan_id=$1', [req.params.id]);
    const terdekat = Math.min(Infinity, ...ada.map((r) => bacaEmbedding(r.embedding)).filter(Boolean).map((d) => jarakEuclid(embedding, d)));
    if (terdekat < SAMPEL_KEMBAR) return res.json({ dilewati: true, alasan: 'mirip sampel yang udah ada' });
    const { rows } = await query(
      'INSERT INTO pelanggan_wajah (pelanggan_id, embedding) VALUES ($1,$2) RETURNING id, created_at',
      [req.params.id, JSON.stringify({ v: VERSI_MODEL_WAJAH, d: embedding })]
    );
    // Maksimal SAMPEL_MAKS sampel per orang: sampel PERTAMA (biasanya foto pendaftaran) selalu disimpan, sisanya
    // yang paling baru - wajah orang & kondisi warung bisa berubah, sampel lama paling kurang relevan.
    await query(
      `DELETE FROM pelanggan_wajah WHERE pelanggan_id=$1
         AND id <> (SELECT id FROM pelanggan_wajah WHERE pelanggan_id=$1 ORDER BY created_at ASC LIMIT 1)
         AND id NOT IN (SELECT id FROM pelanggan_wajah WHERE pelanggan_id=$1 ORDER BY created_at DESC LIMIT $2)`,
      [req.params.id, SAMPEL_MAKS - 1]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    next(e);
  }
});

// Kasbon Kenal Wajah (PRD 10.3): kamera depan deteksi wajah pelanggan langganan -> munculin
// nama, total utang, dan template belanjaan yang biasa dia beli.
router.post('/identifikasi', async (req, res, next) => {
  try {
    const { embedding, versi } = req.body;
    if (!embeddingValid(embedding)) return res.status(400).json({ error: 'embedding wajib diisi' });
    // Descriptor model lama nggak bisa dibandingin sama data model baru - lebih baik "nggak kenal"
    // daripada nebak orang yang salah.
    if (versi !== VERSI_MODEL_WAJAH) return res.json({ cocok: false, perluUpdate: true });

    // Cuma id & descriptor: foto_url bisa berisi foto utuh, dan dulu ikut keambil buat SETIAP sampel wajah
    // semua pelanggan. Data orangnya diambil belakangan, sekali, buat yang cocok doang.
    const { rows } = await query(
      `SELECT w.embedding, p.id
       FROM pelanggan_wajah w JOIN pelanggan p ON p.id = w.pelanggan_id
       WHERE p.warung_id = $1 AND jsonb_typeof(w.embedding) = 'object'`,
      [req.warungId]
    );
    const hasil = cocokkanWajah(embedding, rows);
    if (!hasil) return res.json({ cocok: false });
    const idCocok = hasil.row.id;

    const [{ rows: orangRows }, { rows: utangRows }, { rows: templateBelanjaan }] = await Promise.all([
      query('SELECT id, nama, wa, foto_url FROM pelanggan WHERE id=$1 AND warung_id=$2', [idCocok, req.warungId]),
      query('SELECT COALESCE(SUM(jumlah),0) AS total FROM kasbon WHERE pelanggan_id=$1 AND NOT lunas', [idCocok]),
      query(
        `SELECT ti.nama_produk, ti.produk_id, COUNT(*) AS frekuensi, ROUND(AVG(ti.qty)) AS qty_rata
         FROM transaksi_item ti JOIN transaksi t ON t.id = ti.transaksi_id
         WHERE t.pembeli_id = $1
         GROUP BY ti.nama_produk, ti.produk_id
         ORDER BY frekuensi DESC LIMIT 5`,
        [idCocok]
      ),
    ]);
    const terbaik = orangRows[0];
    if (!terbaik) return res.json({ cocok: false }); // pelanggannya kehapus pas lagi dicocokin

    res.json({
      cocok: true,
      jarak: hasil.jarak,
      // Foto ikut dikirim: dulu nggak, jadi pelanggan yang udah punya foto tetap tampil inisial begitu
      // kekenal lewat wajah (kartu "Ini X?" & chip pembeli di Catat).
      pelanggan: { id: terbaik.id, nama: terbaik.nama, wa: terbaik.wa, foto: terbaik.foto_url || null },
      totalUtang: Number(utangRows[0].total),
      templateBelanjaan,
    });
  } catch (e) {
    next(e);
  }
});

export default router;
