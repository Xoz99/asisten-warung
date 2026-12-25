// Dompet berjahit seperti di Beranda, tapi tingginya ikut isi: `kartu` = kartu warna yang mengintip,
// children = isi kantong.
export default function Saku({ kartu, children }) {
  return (
    <div className="saku">
      <div className="saku-kartu">{kartu}</div>
      <svg className="saku-bibir" viewBox="0 0 358 56" preserveAspectRatio="none" aria-hidden="true">
        <path className="kulit" d="M0 30Q0 6 26 6H104C130 6 138 40 179 40S228 6 254 6H332Q358 6 358 30V56H0Z" />
        <path className="jahit" d="M11 56V32Q11 17 28 17H101C126 17 136 51 179 51S232 17 257 17H330Q347 17 347 32V56" />
      </svg>
      <div className="saku-isi">{children}</div>
    </div>
  );
}
