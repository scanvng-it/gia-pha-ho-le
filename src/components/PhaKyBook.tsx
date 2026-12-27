import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { Member } from '../types/genealogy';
import { buildPhaKy, dongNam, type PhaKyLienKet, type PhaKyMuc, type PhaKyNguoi } from '../utils/phaKy';
import './PhaKyBook.css';

// Lệnh 046 — Phả ký theo đời: xem trên màn hình, bấm In để in hoặc lưu PDF
// (khổ A4, mỗi đời bắt đầu trang mới). Khi in, chỉ phần sách được in, phần
// app phía sau bị ẩn (xem lớp .pha-ky-mo trong PhaKyBook.css).

interface Props {
  members: Member[];
  tenHo?: string;
  onClose: () => void;
}

function Ten({ lk }: { lk: PhaKyLienKet }) {
  return lk.coMuc ? (
    <a href={`#pk-${lk.id}`} className="pha-ky-link">
      {lk.hoTen}
    </a>
  ) : (
    <span>{lk.hoTen}</span>
  );
}

function DanhSachTen({ ds }: { ds: PhaKyLienKet[] }) {
  return (
    <>
      {ds.map((lk, i) => (
        <span key={lk.id}>
          {i > 0 && ', '}
          <Ten lk={lk} />
        </span>
      ))}
    </>
  );
}

function DongThongTin({ n }: { n: PhaKyNguoi }) {
  const nam = dongNam(n);
  return (
    <>
      {nam && <span className="pha-ky-nam">{nam}</span>}
      {n.gio && <span className="pha-ky-gio"> · Giỗ {n.gio} âm lịch</span>}
    </>
  );
}

function ConThieu({ n }: { n: PhaKyNguoi }) {
  if (n.conThieu.length === 0) return null;
  return <div className="pha-ky-thieu">Còn thiếu: {n.conThieu.join(', ')}</div>;
}

function Muc({ m }: { m: PhaKyMuc }) {
  return (
    <article id={`pk-${m.id}`} className="pha-ky-muc">
      <div className="pha-ky-ten">
        <span className="pha-ky-stt">{m.stt}.</span> {m.hoTen}
        {m.bietDanh && <span className="pha-ky-biet-danh"> ({m.bietDanh})</span>}
        {m.lietSy && <span className="pha-ky-liet-sy"> · Liệt sỹ</span>}
      </div>
      <div className="pha-ky-dong">
        <DongThongTin n={m} />
      </div>
      <ConThieu n={m} />
      {(m.bo || m.me) && (
        <div className="pha-ky-dong">
          {m.vaiTroNhan} {m.bo && <>ông <Ten lk={m.bo} /></>}
          {m.bo && m.me && ' và '}
          {m.me && <>bà <Ten lk={m.me} /></>}
        </div>
      )}
      {m.chuaNoiBo && <div className="pha-ky-thieu">Chưa nối được với bố trong gia phả</div>}
      {m.vo.map((v) => (
        <div key={v.id} className="pha-ky-vo">
          <span className="pha-ky-nhan">{v.nhan}:</span> {v.hoTen}
          {v.bietDanh && ` (${v.bietDanh})`}
          {v.lietSy && ' · Liệt sỹ'}
          {(dongNam(v) || v.gio) && ' · '}
          <DongThongTin n={v} />
          <ConThieu n={v} />
        </div>
      ))}
      {m.conTrai.length > 0 && (
        <div className="pha-ky-dong">
          <span className="pha-ky-nhan">Con trai:</span> <DanhSachTen ds={m.conTrai} />
        </div>
      )}
      {m.conGai.length > 0 && (
        <div className="pha-ky-dong">
          <span className="pha-ky-nhan">Con gái:</span> <DanhSachTen ds={m.conGai} />
        </div>
      )}
    </article>
  );
}

export function PhaKyBook({ members, tenHo, onClose }: Props) {
  const sach = useMemo(() => buildPhaKy(members, { tenHo }), [members, tenHo]);
  const ngayIn = new Date().toLocaleDateString('vi-VN');

  useEffect(() => {
    document.body.classList.add('pha-ky-mo');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('pha-ky-mo');
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return createPortal(
    <div className="pha-ky" role="dialog" aria-label="Phả ký theo đời">
      <div className="pha-ky-thanh">
        <button type="button" className="pha-ky-nut pha-ky-nut-chinh" onClick={() => window.print()}>
          <Printer className="w-4 h-4" /> In hoặc lưu PDF
        </button>
        <span className="pha-ky-goi-y">Khổ A4 dọc. Muốn có file PDF thì chọn máy in “Lưu dưới dạng PDF”.</span>
        <button type="button" className="pha-ky-nut" onClick={onClose} aria-label="Đóng Phả ký">
          <X className="w-4 h-4" /> Đóng
        </button>
      </div>

      <div className="pha-ky-trang pha-ky-bia">
        <div className="pha-ky-bia-tieu-de">GIA PHẢ HỌ {sach.tenHo}</div>
        <div className="pha-ky-bia-phu">Phả ký theo đời</div>
        <div className="pha-ky-bia-so">
          {sach.tong} người · {sach.soDoi} đời · {sach.conSong} còn sống · {sach.daMat} đã mất
        </div>
        <div className="pha-ky-bia-ngay">In ngày {ngayIn}</div>
      </div>

      <div className="pha-ky-trang pha-ky-muc-luc-trang">
        <h2 className="pha-ky-muc-luc-tieu-de">Mục lục</h2>
        <ol className="pha-ky-muc-luc">
          {sach.cacDoi.map((d) => (
            <li key={d.doi}>
              <a href={`#pk-doi-${d.doi}`} className="pha-ky-link">
                {d.doi > 0 ? `Đời thứ ${d.doi}` : 'Chưa rõ đời'}
              </a>{' '}
              <span className="pha-ky-so-nguoi">({d.soNguoi} người)</span>
            </li>
          ))}
        </ol>
        <p className="pha-ky-chu-thich">
          Sách ghi năm sinh, năm mất, ngày giỗ âm lịch và quan hệ bố mẹ, vợ, con.
          Dòng “Còn thiếu” chỉ rõ thông tin gia đình cần bổ sung.
        </p>
      </div>

      {sach.cacDoi.map((d) => (
        <section key={d.doi} id={`pk-doi-${d.doi}`} className="pha-ky-trang pha-ky-doi">
          <h2 className="pha-ky-doi-tieu-de">
            {d.doi > 0 ? `Đời thứ ${d.doi}` : 'Chưa rõ đời'}
            <span className="pha-ky-so-nguoi"> · {d.soNguoi} người</span>
          </h2>
          {d.muc.map((m) => (
            <Muc key={m.id} m={m} />
          ))}
        </section>
      ))}
    </div>,
    document.body,
  );
}
