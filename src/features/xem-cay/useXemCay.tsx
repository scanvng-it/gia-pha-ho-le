// Lệnh 047 — điểm nối duy nhất của module "Xem cây" vào App.
// App gọi hook này một lần, rồi cắm kết quả vào cây, bảng thông tin và hộp
// xưng hô. Mọi trạng thái (link, Xem theo nhánh, đường nối, Tôi là ai) nằm ở
// đây; không ghi gì lên máy chủ. "Tôi là ai" chỉ lưu trên máy này.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Member } from '../../types/genealogy';
import { KHOA_AN_LOI_NHAC_TOI_LA_AI, docNguoiTuHash, docToiLaAi, hashChoNguoi, linkToiNguoi, luuToiLaAi } from './xemCay';
import { XemTheoNguoi } from './XemTheoNguoi';
import { NutDuongNoiXungHo, NutXemCayTrongChiTiet, ThanhBaoXemCay, ToiLaAiTrongChiTiet } from './PhanThemXemCay';

export interface XemCayDauVao {
  /** Toàn bộ gia phả (tính xưng hô, đọc tên). */
  members: Member[];
  /** Người hiện trên cây (đã lọc ẩn). */
  treeMembers: Member[];
  avatarUrls?: Map<string, string>;
  /** Đang ở màn cây (không phải trang quản trị). */
  dangOCay: boolean;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  /** Mở / đóng bảng thông tin một người. */
  moChiTiet: (memberId: string | null) => void;
  /** Về cây đầy đủ, phóng tới một người (đóng bảng thông tin và hộp xưng hô). */
  veCayTaiNguoi: (memberId: string) => void;
  /** Đồng bộ cặp người cần tô đường nối trên cây chính. */
  onRelationshipPath?: (ids: string[] | null) => void;
}

export interface PhanThemChiTiet {
  giua?: ReactNode;
  nut?: ReactNode;
}

function ghiHash(h: string) {
  try {
    if (window.location.hash !== h) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${h}`);
    }
  } catch {
    /* trình duyệt chặn: bỏ qua */
  }
}

export function useXemCay(v: XemCayDauVao) {
  const linkBanDau = useRef<string | null>(typeof window !== 'undefined' ? docNguoiTuHash(window.location.hash) : null);
  const [theoNhanhId, setTheoNhanhId] = useState<string | null>(null);
  const [lanMo, setLanMo] = useState(0);
  const [pathPair, setPathPair] = useState<{ a: string; b: string } | null>(null);
  const [toiLaAiId, setToiLaAiIdState] = useState<string | null>(() => docToiLaAi());
  const [anNhac, setAnNhac] = useState<boolean>(() => {
    try {
      return localStorage.getItem(KHOA_AN_LOI_NHAC_TOI_LA_AI) === '1';
    } catch {
      return false;
    }
  });

  const ten = (id: string | null | undefined) => (id && v.members.find((m) => m.id === id)?.ho_ten) || '';

  const moTheoNhanh = (id: string) => {
    setPathPair(null);
    v.onRelationshipPath?.(null);
    setTheoNhanhId(id);
    setLanMo((n) => n + 1);
  };
  const dongTheoNhanh = () => {
    setTheoNhanhId(null);
    v.onRelationshipPath?.(null);
    ghiHash('');
  };

  // Mở link tới một người khi dữ liệu đã tải (sau khi đăng nhập).
  useEffect(() => {
    const id = linkBanDau.current;
    if (!id || v.members.length === 0) return;
    linkBanDau.current = null;
    if (v.members.some((m) => m.id === id)) moTheoNhanh(id);
    else v.showToast('Không tìm thấy người trong link (có thể đã bị ẩn hoặc xoá).', 'error');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.members]);

  // Dán link khác khi app đang mở (đổi phần #) thì mở người đó.
  useEffect(() => {
    const onHash = () => {
      const id = docNguoiTuHash(window.location.hash);
      if (id && v.members.some((m) => m.id === id)) moTheoNhanh(id);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.members]);

  const saoChepLink = async (id: string) => {
    const url = linkToiNguoi(window.location.origin, window.location.pathname, id);
    try {
      await navigator.clipboard.writeText(url);
      v.showToast('Đã chép link. Dán vào Zalo hoặc tin nhắn để gửi. Người nhận phải đăng nhập mới xem được.', 'success');
    } catch {
      window.prompt('Chép link này để gửi:', url);
    }
  };

  const setToiLaAi = (id: string | null) => {
    luuToiLaAi(id);
    setToiLaAiIdState(id);
    v.showToast(
      id ? `Đã nhớ trên máy này: bạn là ${ten(id)}.` : 'Đã bỏ chọn. Bấm vào ô của bạn rồi chọn "Đây là tôi".',
      id ? 'success' : 'info',
    );
  };

  const anLoiNhac = () => {
    setAnNhac(true);
    try {
      localStorage.setItem(KHOA_AN_LOI_NHAC_TOI_LA_AI, '1');
    } catch {
      /* bỏ qua */
    }
  };

  const xemDuongNoi = (aId: string, bId: string) => {
    setTheoNhanhId(null);
    ghiHash('');
    setPathPair({ a: aId, b: bId });
    v.onRelationshipPath?.([aId, bId]);
    v.veCayTaiNguoi(bId);
  };

  const phanThemChiTiet = (member: Member): PhanThemChiTiet => ({
    giua: (
      <ToiLaAiTrongChiTiet
        member={member}
        allMembers={v.members}
        toiLaAiId={toiLaAiId}
        onSetToiLaAi={setToiLaAi}
        onXemDuongNoi={xemDuongNoi}
      />
    ),
    nut: (
      <NutXemCayTrongChiTiet
        member={member}
        onXemTheoNhanh={(id) => {
          v.moChiTiet(null);
          moTheoNhanh(id);
        }}
        onSaoChepLink={saoChepLink}
      />
    ),
  });

  const phanThemXungHo = (a: Member, b: Member): ReactNode => <NutDuongNoiXungHo a={a} b={b} onXemDuongNoi={xemDuongNoi} />;

  const hienThiThem = (
    <>
      {v.dangOCay && !theoNhanhId && (
        <ThanhBaoXemCay
          tenA={pathPair ? ten(pathPair.a) : null}
          tenB={pathPair ? ten(pathPair.b) : null}
          onTatDuongNoi={() => { setPathPair(null); v.onRelationshipPath?.(null); }}
          hienNhacToiLaAi={!toiLaAiId && !anNhac}
          onAnNhac={anLoiNhac}
        />
      )}
      {theoNhanhId && (
        <XemTheoNguoi
          key={lanMo}
          members={v.treeMembers}
          allMembers={v.members}
          startId={theoNhanhId}
          avatarUrls={v.avatarUrls}
          toiLaAiId={toiLaAiId}
          onDong={dongTheoNhanh}
          onVeCay={(id) => {
            dongTheoNhanh();
            v.veCayTaiNguoi(id);
          }}
          onXemChiTiet={(m) => v.moChiTiet(m.id)}
          onSaoChepLink={saoChepLink}
          onDoiNguoi={(id) => ghiHash(hashChoNguoi(id))}
        />
      )}
    </>
  );

  return { pathPair, phanThemChiTiet, phanThemXungHo, hienThiThem };
}
