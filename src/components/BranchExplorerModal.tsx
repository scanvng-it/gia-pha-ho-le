import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowUp, Check, GitBranch, Info, Link2, Network, Users, X } from 'lucide-react';
import type { Member } from '../types/genealogy';
import { calculateVietnameseKinship, compareSiblings, isStandaloneDaughterInLaw } from '../utils/genealogyRules';

interface Props {
  members: Member[];
  startId: string;
  avatarUrls?: Map<string, string>;
  onClose: () => void;
  onOpenMember: (member: Member) => void;
  onBackToTree?: (member: Member) => void;
}

function yearText(member: Member): string {
  const birth = String(member.nam_sinh || '').trim();
  const death = String(member.ngay_mat || '').trim();
  if (birth && death) return `${birth} – ${death}`;
  if (birth) return `${birth} – nay`;
  if (death) return `Mất ${death}`;
  return '';
}

function personChildren(members: Member[], parent: Member): Member[] {
  // Con nối theo mẹ (id_me) phải hiện đúng dưới hồ sơ mẹ; các nhánh còn lại
  // theo id_bo, đồng thời giữ con dâu chưa rõ chồng ở nhánh đời trước.
  return members
    .filter((item) => parent.vai_tro === 'vo_dau'
      ? item.id_me === parent.id && item.vai_tro !== 'vo_dau'
      : item.id_bo === parent.id && (item.vai_tro !== 'vo_dau' || isStandaloneDaughterInLaw(item)))
    .slice()
    .sort(compareSiblings);
}

function personWives(members: Member[], id: string): Member[] {
  return members
    .filter((item) => item.vai_tro === 'vo_dau' && item.id_chong === id)
    .slice()
    .sort((a, b) => (a.thu_tu || 0) - (b.thu_tu || 0) || a.id.localeCompare(b.id));
}

function PersonCard({
  member,
  members,
  avatarUrls,
  onChoose,
  onOpenMember,
  compact = false,
}: {
  member: Member;
  members: Member[];
  avatarUrls?: Map<string, string>;
  onChoose: (id: string) => void;
  onOpenMember: (member: Member) => void;
  compact?: boolean;
}) {
  const avatar = avatarUrls?.get(member.id);
  const wives = member.vai_tro === 'xuat_dinh' ? personWives(members, member.id) : [];
  const childrenCount = personChildren(members, member).length;
  return (
    <article className={`min-w-0 rounded-xl border border-stone-200 bg-white shadow-sm ${compact ? 'p-2' : 'p-3'}`}>
      <div className="flex items-center gap-2 min-w-0">
        {avatar ? (
          <img src={avatar} alt="" loading="lazy" className={`${compact ? 'h-9 w-9' : 'h-12 w-12'} rounded-full object-cover shrink-0 border border-stone-200`} />
        ) : (
          <div className={`${compact ? 'h-9 w-9' : 'h-12 w-12'} rounded-full shrink-0 flex items-center justify-center bg-amber-100 text-red-900 font-bold`}>
            {(member.ho_ten || '?').trim().slice(-1)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="font-bold text-stone-900 break-words">{member.ho_ten}</div>
          <div className="text-xs text-stone-500">Đời {member.doi}{yearText(member) ? ` · ${yearText(member)}` : ''}</div>
          <div className="text-xs text-stone-500">{member.trang_thai === 'da_mat' ? 'Đã mất' : 'Còn sống'}</div>
        </div>
      </div>
      {wives.length > 0 && (
        <div className="mt-2 border-t border-stone-100 pt-2 text-xs text-stone-600">
          {wives.map((wife) => <div key={wife.id}>Vợ: <span className="font-semibold">{wife.ho_ten}</span></div>)}
        </div>
      )}
      {member.vai_tro === 'con_gai' && member.thong_tin_chong && (
        <div className="mt-1 text-xs text-stone-600">Chồng: {member.thong_tin_chong}</div>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" onClick={() => onChoose(member.id)} className="rounded-lg bg-red-800 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-red-900">
          <GitBranch className="mr-1 inline h-3.5 w-3.5" /> Xem nhánh này
        </button>
        <button type="button" onClick={() => onOpenMember(member)} className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs font-bold text-stone-700 hover:bg-stone-50">
          <Info className="mr-1 inline h-3.5 w-3.5" /> Hồ sơ
        </button>
      </div>
      {childrenCount > 0 && <div className="mt-1 text-[11px] text-stone-500">{childrenCount} người con trực tiếp</div>}
    </article>
  );
}

export function BranchExplorerModal({ members, startId, avatarUrls, onClose, onOpenMember, onBackToTree }: Props) {
  const [topId, setTopId] = useState(startId);
  const [depth, setDepth] = useState<2 | 3 | 4>(4);
  const [history, setHistory] = useState<string[]>([]);
  const [toiLaAiId, setToiLaAiId] = useState<string | null>(() => {
    try { return localStorage.getItem('gia_pha_toi_la_ai'); } catch { return null; }
  });
  const resolvedStartId = useMemo(() => {
    const selected = members.find((member) => member.id === startId);
    if (selected?.vai_tro === 'vo_dau' && selected.id_chong && members.some((member) => member.id === selected.id_chong)) {
      return selected.id_chong;
    }
    return startId;
  }, [members, startId]);

  useEffect(() => {
    setTopId(resolvedStartId);
  }, [resolvedStartId]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const byId = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);
  const top = byId.get(topId) ?? null;
  const toiLaAi = toiLaAiId ? byId.get(toiLaAiId) ?? null : null;
  const xungHo = toiLaAi && top && toiLaAi.id !== top.id
    ? calculateVietnameseKinship(toiLaAi, top, members)
    : null;
  const chooseTop = (id: string) => {
    if (!id || id === topId) return;
    setHistory((items) => [...items.slice(-29), topId]);
    setTopId(id);
  };
  const goBack = () => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory((items) => items.slice(0, -1));
    setTopId(previous);
  };
  const chooseMe = () => {
    try {
      if (toiLaAiId === topId) {
        localStorage.removeItem('gia_pha_toi_la_ai');
        setToiLaAiId(null);
      } else {
        localStorage.setItem('gia_pha_toi_la_ai', topId);
        setToiLaAiId(topId);
      }
    } catch {
      setToiLaAiId(toiLaAiId === topId ? null : topId);
    }
  };
  const copyPersonLink = async () => {
    const url = new URL(window.location.href);
    url.hash = `nguoi=${encodeURIComponent(topId)}`;
    try {
      await navigator.clipboard.writeText(url.toString());
      window.alert('Đã sao chép link người này. Người nhận cần đăng nhập để xem.');
    } catch {
      window.prompt('Sao chép link này:', url.toString());
    }
  };
  const father = top?.id_bo ? byId.get(top.id_bo) ?? null : null;
  const lineage = useMemo(() => {
    if (!top) return [];
    const result: Member[] = [];
    const seen = new Set<string>();
    let current: Member | undefined = top;
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      result.push(current);
      current = current.id_bo ? byId.get(current.id_bo) : undefined;
    }
    return result.reverse();
  }, [top, byId]);

  const renderDescendants = (parent: Member, level: number, seen: Set<string>): ReactNode => {
    if (level >= depth) return null;
    const children = personChildren(members, parent).filter((child) => !seen.has(child.id));
    if (children.length === 0) return null;
    return (
      <div className="ml-3 border-l-2 border-amber-200 pl-3 sm:ml-5 sm:pl-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {children.map((child) => {
            const nextSeen = new Set(seen);
            nextSeen.add(child.id);
            return (
              <div key={child.id} className="min-w-0">
                <PersonCard member={child} members={members} avatarUrls={avatarUrls} onChoose={chooseTop} onOpenMember={onOpenMember} compact={level > 1} />
                {renderDescendants(child, level + 1, nextSeen)}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  if (!top) return null;
  const seen = new Set<string>([top.id]);
  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-stone-100" role="dialog" aria-modal="true" aria-label="Xem gia phả theo nhánh">
      <header className="shrink-0 border-b border-stone-200 bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-3">
          <button type="button" onClick={goBack} disabled={history.length === 0} aria-label="Quay lại người vừa xem" title="Quay lại người vừa xem" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 disabled:opacity-30">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <Network className="h-5 w-5 shrink-0 text-red-800" />
          <div className="min-w-0 flex-1">
            <div className="font-bold text-red-900">Xem gia phả theo nhánh</div>
            <div className="text-xs text-stone-500">Chế độ xem — không chỉnh sửa dữ liệu</div>
          </div>
          <div className="flex rounded-lg border border-stone-300 p-0.5" aria-label="Số đời hiển thị">
            {([2, 3, 4] as const).map((value) => (
              <button key={value} type="button" onClick={() => setDepth(value)} aria-pressed={depth === value} className={`rounded-md px-2 py-1.5 text-xs font-bold ${depth === value ? 'bg-red-800 text-white' : 'text-stone-700 hover:bg-stone-100'}`}>
                {value} đời
              </button>
            ))}
          </div>
          <button type="button" onClick={() => top && onBackToTree ? onBackToTree(top) : onClose()} aria-label="Về cây gia phả" title="Về cây gia phả" className="shrink-0 rounded-lg bg-red-800 px-2.5 py-2 text-xs font-bold text-white hover:bg-red-900">
            Về cây
          </button>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-stone-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        {lineage.length > 1 && (
          <nav className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-3 pb-2 text-xs" aria-label="Dòng trực hệ">
            {lineage.map((person, index) => (
              <span key={person.id} className="flex shrink-0 items-center gap-1">
                {index > 0 && <span className="text-stone-400">›</span>}
                <button type="button" onClick={() => setTopId(person.id)} className={`rounded-full border px-2.5 py-1 ${person.id === top.id ? 'border-amber-400 bg-amber-50 font-bold text-red-900' : 'border-stone-200 bg-white text-stone-600'}`}>
                  Đời {person.doi} · {person.ho_ten}
                </button>
              </span>
            ))}
          </nav>
        )}
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
        <div className="mx-auto max-w-6xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-stone-700">{father ? `Cha: ${father.ho_ten}` : 'Đang ở đầu nhánh hoặc chưa có thông tin cha'}</div>
            {father && <button type="button" onClick={() => setTopId(father.id)} className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-bold text-stone-700 hover:bg-stone-50"><ArrowUp className="mr-1 inline h-4 w-4" /> Lên đời cha</button>}
          </div>
          <div className="mx-auto max-w-md space-y-2">
            <PersonCard member={top} members={members} avatarUrls={avatarUrls} onChoose={chooseTop} onOpenMember={onOpenMember} />
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
              {toiLaAi ? (
                <>
                  {toiLaAi.id === top.id ? (
                    <div className="text-sm font-semibold text-sky-950">Đây là bạn (đã chọn trên thiết bị này).</div>
                  ) : xungHo ? (
                    <div className="text-sm text-sky-950">
                      Bạn gọi người này là <b className="text-red-800">{xungHo.aCallsB}</b>.
                      <span className="text-sky-700"> Người này gọi bạn là </span><b>{xungHo.bCallsA}</b>.
                    </div>
                  ) : (
                    <div className="text-sm text-sky-900">Chưa tính được xưng hô; cần kiểm tra liên kết cha, mẹ hoặc vợ/chồng.</div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" onClick={chooseMe} className="rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-bold text-sky-900">Đổi tôi là ai</button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-sm text-sky-950">Đây có phải là bạn? Chọn để xem cách xưng hô với mọi người trong gia phả. Chỉ lưu trên thiết bị này.</div>
                  <button type="button" onClick={chooseMe} className="mt-2 inline-flex items-center gap-1 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-bold text-white">
                    <Check className="h-3.5 w-3.5" /> Đây là tôi
                  </button>
                </>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => onOpenMember(top)} className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-bold text-stone-700">
                <Info className="h-3.5 w-3.5" /> Xem chi tiết
              </button>
              <button type="button" onClick={copyPersonLink} className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm font-bold text-stone-700">
                <Link2 className="h-3.5 w-3.5" /> Sao chép link
              </button>
            </div>
          </div>
          {personChildren(members, top).length > 0 ? (
            <section className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-stone-800"><Users className="h-4 w-4" /> Con cháu trong nhánh</div>
              {renderDescendants(top, 1, seen)}
            </section>
          ) : (
            <div className="rounded-xl border border-dashed border-stone-300 bg-white p-5 text-center text-sm text-stone-500">Chưa có người con được liên kết với hồ sơ này.</div>
          )}
          <p className="pb-4 text-center text-xs text-stone-500">Bấm “Xem nhánh này” trên bất kỳ người nào để đưa người đó lên đầu sơ đồ.</p>
        </div>
      </main>
    </div>
  );
}
