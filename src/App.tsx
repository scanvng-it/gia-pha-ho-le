import { MenuTrangChinh } from './features/menu-truot/MenuTrangChinh';
import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  Calendar,
  ChevronDown,
  ChevronUp,
  Database,
  Filter,
  FolderTree,
  History,
  KeyRound,
  MapPin,
  Printer,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Users,
  Wifi,
  WifiOff,
  Wrench,
  X,
  HelpCircle,
  UserPlus,
} from 'lucide-react';
import { AdminBranchEditorTab } from './components/AdminBranchEditorTab';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EditorNameRequiredModal } from './components/EditorNameRequiredModal';
import { AdminDirectEditModal } from './components/AdminDirectEditModal';
import { anhChoXoa } from './utils/moPhan';
import { ApprovalQueueModal } from './components/ApprovalQueueModal';
import {
  AdminBackupModal,
  LoginModal,
  PwaInstallModal,
} from './components/AuthAndBackupModal';
import { KinshipModal } from './components/KinshipModal';
import { LunarCalendarModal } from './components/LunarCalendarModal';
import { MemberDetailDrawer } from './components/MemberDetailDrawer';
import { AdminHiddenMembersModal } from './components/AdminHiddenMembersModal';
import { membersForTree } from './utils/printVisibility';
import { ChangeHistoryModal, formatChangeTime } from './components/ChangeHistory';
// Lệnh 032: giữ bảng "Tiến độ xác nhận" của bản họ Nguyễn Ô Cách (anh Hán chọn giữ).
import { ConfirmationProgressModal } from './components/ConfirmationProgressModal';
import { OrgChartCanvas } from './components/OrgChartCanvas';
import { PrintModal } from './components/PrintModal';
import { ProposalModal } from './components/ProposalModal';
import { DeviceNotifications } from './components/DeviceNotifications';
import { prepareNotificationAudio } from './utils/notificationSound';
import { FamilyGroupChat } from './components/FamilyGroupChat';
import { MemberEditorIdentityRequest } from './components/MemberEditorIdentityRequest';
import { MemberPendingProposals } from './components/MemberPendingProposals';
import { AdminProposalNotifications } from './components/AdminProposalNotifications';
import { StoryProposalAdminQueue } from './components/StoryProposalAdminQueue';
import { GuideModal, guideSeen, markGuideSeen } from './components/HuongDan';
import { StatisticsModal } from './components/StatisticsModal';
import { ConfirmationPage } from './components/ConfirmationPage';
import { ConfirmationListModal } from './components/ConfirmationListModal';
import type { FinalExportReason } from './components/FinalExportSection';
import { SymbolLegend } from './components/SymbolBadges';
import { TreeControlActions, TreeDisplayControls } from './components/TreeDisplayControls';
import { useGenealogyStore } from './hooks/useGenealogyStore';
import { useXemCay } from './features/xem-cay/useXemCay';
import { CsvColumnKey, Member, MemberChange } from './types/genealogy';
import { detectDataWarnings, hasOcrWarningText, rankMemberSearch } from './utils/genealogyRules';
import { UpdateGuide } from './components/UpdateGuide';
import { motherConfirmNote } from './utils/motherProposal';
import { encodeWifeOrder, WIFE_ORDER_CHANGE_FIELD, WIFE_ORDER_REQUEST_TYPE, wivesOfHusband } from './utils/wifeOrder';
import { daysLeftLabel, upcomingAnniversaries } from './utils/lunar';

export function App() {
  const store = useGenealogyStore();
  // Sau mỗi lần đăng nhập thành công, yêu cầu cây tự thu vừa 28% như nút căn cây.
  const previousAuthenticatedRoleRef = React.useRef(store.role);
  const [centerTreeAfterLoginKey, setCenterTreeAfterLoginKey] = useState(0);
  useEffect(() => {
    const wasAuthenticated = previousAuthenticatedRoleRef.current === 'member' || previousAuthenticatedRoleRef.current === 'admin';
    const isAuthenticated = store.role === 'member' || store.role === 'admin';
    if (!wasAuthenticated && isAuthenticated) setCenterTreeAfterLoginKey((value) => value + 1);
    previousAuthenticatedRoleRef.current = store.role;
  }, [store.role]);
  const [networkOnline, setNetworkOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  useEffect(() => {
    const online = () => setNetworkOnline(true);
    const offline = () => setNetworkOnline(false);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
    };
  }, []);
  // Đăng ký mở khóa âm thanh ngay từ màn hình đầu, trước thao tác đăng nhập.
  // Nhờ vậy thao tác chạm nút Đăng nhập cũng mở khóa được chuông trên Android.
  useEffect(() => { prepareNotificationAudio(); }, []);
  useEffect(() => {
    // Lệnh 024 (anh Hán 15/12: "ai cần thì đọc lần đầu thôi"): chỉ tự hiện một
    // lần trên mỗi máy. Ghi "đã xem" ngay lúc mở, không đợi bấm Đóng, vì trên
    // Android bấm nút Quay lại / tắt app giữa chừng thì hộp chưa kịp ghi và lần
    // đăng nhập sau lại hiện. Mở lại bằng nút "Hướng dẫn" trên thanh đầu.
    if (store.role === 'member' && !guideSeen()) {
      markGuideSeen();
      setGuideOpen(true);
    }
  }, [store.role]);

  // Main workspace tab: ORG_CHART vs ADMIN_BRANCH_EDITOR (Admin only!)
  const [activeTab, setActiveTab] = useState<'ORG_CHART' | 'ADMIN_EDITOR'>('ORG_CHART');

  // Header starts collapsed so the tree gets the screen (esp. on phones);
  // tap the down arrow to expand when needed. Choice persists (key v2).
  const [headerCollapsed, setHeaderCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('gia_pha_header_collapsed_v2');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [treeFocusMode, setTreeFocusMode] = useState(false);
  const [headerBeforeTreeFocus, setHeaderBeforeTreeFocus] = useState(headerCollapsed);
  const enterTreeFocusMode = () => {
    // Đang ở chế độ xem riêng thì không ghi đè trạng thái giao diện ban đầu.
    if (treeFocusMode) return;
    setHeaderBeforeTreeFocus(headerCollapsed);
    setHeaderCollapsed(true);
    try { localStorage.setItem('gia_pha_header_collapsed_v2', '1'); } catch { /* ignore */ }
    setTreeFocusMode(true);
  };
  const exitTreeFocusMode = () => {
    setTreeFocusMode(false);
    setHeaderCollapsed(headerBeforeTreeFocus);
    try { localStorage.setItem('gia_pha_header_collapsed_v2', headerBeforeTreeFocus ? '1' : '0'); } catch { /* ignore */ }
    // Khi trở lại giao diện thường (4 chạm hoặc nút "Hiện giao diện"),
    // căn cây về 28% theo tâm Cụ Tổ như nút "Thu vừa toàn khung hình".
    window.setTimeout(() => treeActions?.fitEntireTree?.(), 120);
  };

  const toggleHeaderCollapsed = () => {
    setHeaderCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('gia_pha_header_collapsed_v2', next ? '1' : '0');
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  };

  // If user logs out of admin while inside ADMIN_EDITOR, return to ORG_CHART
  useEffect(() => {
    if (store.role !== 'admin' && activeTab === 'ADMIN_EDITOR') {
      setActiveTab('ORG_CHART');
    }
  }, [activeTab, store.role]);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);

  const [filterDoi, setFilterDoi] = useState<number | 'all'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'con_song' | 'da_mat'>('all');
  const [filterAcademic, setFilterAcademic] = useState<'all' | 'liet_sy'>('all');
  const [filterNeedsCheck, setFilterNeedsCheck] = useState<boolean>(false);
  const [showFilterBar, setShowFilterBar] = useState<boolean>(false);
  const [showFilteredResultsDrawer, setShowFilteredResultsDrawer] = useState<boolean>(false);

  // Selected / Focused states on Org Chart
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  const [highlightedMemberId, setHighlightedMemberId] = useState<string | null>(null);
  const [focusedRootId, setFocusedRootId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ memberId: string; nonce: number } | null>(
    null
  );
  const [relationshipPathIds, setRelationshipPathIds] = useState<string[] | null>(null);

  // Modals state
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [hiddenMembersOpen, setHiddenMembersOpen] = useState(false);
  const [confirmationProgressOpen, setConfirmationProgressOpen] = useState(false);
  const [lunarModalOpen, setLunarModalOpen] = useState(false);
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [kinshipModalOpen, setKinshipModalOpen] = useState(false);
  const [kinshipInitialMember, setKinshipInitialMember] = useState<Member | null>(null);
  const [approvalModalOpen, setApprovalModalOpen] = useState(false);
  const [approvalInitialTab, setApprovalInitialTab] = useState<'PENDING' | 'PASSWORDS'>('PENDING');
  // Lệnh 016: danh sách "Xác nhận: X / tổng" cho mọi người đã đăng nhập.
  const [confirmationListOpen, setConfirmationListOpen] = useState(false);
  // Mục 4: link theo chi /xac-nhan/<id> (SPA, cấu hình triển khai đã rewrite mọi
  // đường dẫn về index.html) — vẫn qua cổng mật khẩu Thành viên ở dưới.
  const confirmationRootId = useMemo(() => {
    const match = window.location.pathname.match(/^\/xac-nhan\/([^/]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : null;
  }, []);
  const [changeHistoryModalOpen, setChangeHistoryModalOpen] = useState(false);
  const [proposalState, setProposalState] = useState<{
    open: boolean;
    member: Member | null;
    mode: 'edit' | 'add_child' | 'add_spouse';
    /** Gửi từ trang xác nhận theo chi: type='xac_nhan', ẩn SĐT/địa chỉ. */
    fromConfirmation?: boolean;
    senderName?: string;
    senderRelation?: string;
    /** Nút "Thêm người" trên màn chính: mở thẳng bước chọn cách thêm. */
    startWithAdd?: boolean;
  }>({
    open: false,
    member: null,
    mode: 'edit',
  });
  const [directEditState, setDirectEditState] = useState<{
    open: boolean;
    member: Member | null;
    isNew: boolean;
  }>({
    open: false,
    member: null,
    isNew: false,
  });

  // PWA beforeinstallprompt capture
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [pwaModalOpen, setPwaModalOpen] = useState(false);
  // Lệnh 013 (5.8): hướng dẫn 4 bước, tự hiện lần đầu Thành viên vào app trên máy này.
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    const dismissedKey = 'gia_pha_ho_le_pwa_install_dismissed_v1';
    // Khi người dùng đã đăng ký Tên người sửa trên thiết bị này, không tự
    // bật lại bảng hướng dẫn tải app. Nút "Cài đặt App" vẫn mở thủ công.
    if (store.editorName.trim()) {
      try { localStorage.setItem(dismissedKey, '1'); } catch { /* ignore */ }
      setPwaModalOpen(false);
    } else {
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as any).standalone === true;
      if (!isStandalone) {
        const isMobile = window.matchMedia('(max-width: 900px), (pointer: coarse)').matches;
        let dismissed = false;
        try { dismissed = localStorage.getItem(dismissedKey) === '1'; } catch { /* ignore */ }
        if (isMobile && !dismissed) setPwaModalOpen(true);
      }
    }
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, [store.editorName]);
  const dismissPwaInstallGuide = () => {
    try { localStorage.setItem('gia_pha_ho_le_pwa_install_dismissed_v1', '1'); } catch { /* ignore */ }
    setPwaModalOpen(false);
  };

  // Close search dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('[data-search-wrap]')) {
        setSearchDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const visibleTreeMembers = useMemo(() => membersForTree(store.members), [store.members]);

  // Lệnh 047: dùng nguyên luồng Xem cây của tác giả v1.5.1; chỉ nối callback
  // về trạng thái cây/Hồ sơ hiện có của Họ Lê, không ghi dữ liệu lên Supabase.
  const xemCay = useXemCay({
    members: store.members,
    treeMembers: visibleTreeMembers,
    avatarUrls: store.avatarUrls,
    dangOCay: activeTab === 'ORG_CHART',
    showToast: store.showToast,
    moChiTiet: setSelectedMemberId,
    onRelationshipPath: (ids) => {
      setRelationshipPathIds(ids);
      if (!ids) setHighlightedMemberId(null);
    },
    veCayTaiNguoi: (id) => {
      setKinshipModalOpen(false);
      setFocusedRootId(null);
      setSelectedMemberId(null);
      setActiveTab('ORG_CHART');
      setFocusRequest({ memberId: id, nonce: Date.now() });
    },
  });

  const selectedMember = useMemo(
    () => (selectedMemberId ? store.members.find((m) => m.id === selectedMemberId) ?? null : null),
    [selectedMemberId, store.members]
  );

  // Real-time warnings
  const warnings = useMemo(() => detectDataWarnings(store.members), [store.members]);
  const warningMemberIds = useMemo(() => new Set(warnings.map((w) => w.memberId)), [warnings]);

  // Chấm vàng trên phả đồ phải phản ánh mọi loại đề xuất còn chờ Admin:
  // sửa hồ sơ/thêm người (pending_requests), xóa ảnh (member_media) và ký ức
  // (member_story_proposals). Các nguồn đều dùng member_id/target_id của hồ sơ.
  const pendingTargetIds = useMemo(() => {
    const ids = new Set<string>();
    for (const request of store.pendingOnly) {
      if (request.target_id) ids.add(request.target_id);
    }
    for (const media of store.media) {
      if (media.xoa_de_xuat_boi?.trim()) ids.add(media.member_id);
    }
    for (const proposal of store.storyProposals) {
      if (proposal.status === 'PENDING' && proposal.member_id) ids.add(proposal.member_id);
    }
    return ids;
  }, [store.pendingOnly, store.media, store.storyProposals]);

  // Live search matches
  const searchResults = useMemo(
    // Tìm không dấu ("mau van an" ra "MẪU VĂN AN"), cả biệt danh; xếp hạng:
    // khớp nguyên cụm/đúng dấu lên đầu, rồi theo đời.
    () => rankMemberSearch(store.members, searchQuery, 50),
    [searchQuery, store.members],
  );

  // Multi-criteria Filter calculation
  const isAnyFilterActive =
    filterDoi !== 'all' ||
    filterStatus !== 'all' ||
    filterAcademic !== 'all' ||
    filterNeedsCheck;

  const filteredMembers = useMemo(() => {
    if (!isAnyFilterActive) return [];
    return store.members.filter((m) => {
      if (filterDoi !== 'all' && m.doi !== filterDoi) return false;
      if (filterStatus !== 'all' && m.trang_thai !== filterStatus) return false;
      if (filterAcademic === 'liet_sy') {
        const txt = `${m.giai_thuong} ${m.ghi_chu}`.toLocaleUpperCase('vi-VN');
        if (!txt.includes('LIỆT SỸ') && !txt.includes('LIỆT SĨ')) return false;
      }
      if (filterNeedsCheck && !warningMemberIds.has(m.id) && !hasOcrWarningText(m.ghi_chu)) {
        return false;
      }
      return true;
    });
  }, [
    filterAcademic,
    filterDoi,
    filterNeedsCheck,
    filterStatus,
    isAnyFilterActive,
    store.members,
    warningMemberIds,
  ]);

  const matchingFilterIds = useMemo(
    () => (isAnyFilterActive ? new Set(filteredMembers.map((m) => m.id)) : null),
    [filteredMembers, isAnyFilterActive]
  );

  const jumpAndFocusMember = (member: Member, openDrawer = true) => {
    setActiveTab('ORG_CHART');
    // Đang xem riêng nhánh mà người đích nằm ngoài nhánh mới bỏ gốc nhánh;
    // nằm trong nhánh thì giữ nguyên để không văng về đầu cây.
    if (focusedRootId) {
      const byId = new Map(store.members.map((m) => [m.id, m]));
      let cur: Member | undefined = member;
      let inside = false;
      const seen = new Set<string>();
      while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        if (cur.id === focusedRootId) {
          inside = true;
          break;
        }
        cur = byId.get(cur.id_chong || cur.id_bo || '');
      }
      if (!inside) setFocusedRootId(null);
    }
    setHighlightedMemberId(member.id);
    setFocusRequest({ memberId: member.id, nonce: Date.now() });
    if (openDrawer) {
      setSelectedMemberId(member.id);
    }
    setTimeout(() => {
      setHighlightedMemberId((cur) => (cur === member.id ? null : cur));
    }, 3500);
  };

  const resetFilters = () => {
    setFilterDoi('all');
    setFilterStatus('all');
    setFilterAcademic('all');
    setFilterNeedsCheck(false);
    setShowFilteredResultsDrawer(false);
  };

  // Bản Nâng cấp: nhắc giỗ trong app — giỗ (âm lịch) trong 30 ngày tới.
  const upcomingGio = useMemo(() => {
    if (store.role === 'guest') return [];
    // Nhắc giỗ cá nhân: đã chọn danh sách thì banner chỉ hiện giỗ đã chọn;
    // chưa chọn ai thì hiện tất cả như cũ.
    const pool =
      store.gioSelectedIds.length > 0
        ? store.members.filter((m) => store.gioSelectedIds.includes(m.id))
        : store.members;
    return upcomingAnniversaries(pool, 30);
  }, [store.gioSelectedIds, store.members, store.role]);
  const todayGio = upcomingGio.filter((item) => item.daysLeft === 0);
  // Chỉ ẩn banner trong phiên mở ứng dụng hiện tại.
  // Khi tải lại hoặc mở ứng dụng lần sau, banner tự hiện lại nếu còn giỗ sắp tới.
  const [gioBannerDismissed, setGioBannerDismissed] = useState(false);
  const dismissGioBanner = () => {
    setGioBannerDismissed(true);
  };
  // Điện thoại: danh sách giỗ xổ xuống + panel "Hướng dẫn hiển thị" xổ xuống.
  const [gioListOpen, setGioListOpen] = useState(false);
  const [displayGuideOpen, setDisplayGuideOpen] = useState(false);
  // 3 thao tác mở/thu cây do OrgChartCanvas đăng ký (một nguồn trạng thái).
  const [treeActions, setTreeActions] = useState<TreeControlActions | null>(null);
  const registerTreeControls = React.useCallback((actions: TreeControlActions | null) => {
    setTreeActions(actions);
  }, []);


  // Ô tìm kiếm dùng chung: màn rộng nằm trong header, điện thoại nằm ngoài
  // header bên phải nút "Hướng dẫn hiển thị" — một trạng thái duy nhất.
  const renderSearchBox = (variant: 'header' | 'mobile', wrapClassName: string) => (
    <div data-search-wrap className={wrapClassName}>
      <Search
        className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
          variant === 'header' ? 'text-amber-200/70' : 'text-amber-900/50'
        }`}
      />
      <input
        type="text"
        value={searchQuery}
        onFocus={() => {
          setSearchDropdownOpen(true);
          setDisplayGuideOpen(false);
        }}
        onChange={(e) => {
          setSearchQuery(e.target.value);
          setSearchDropdownOpen(true);
        }}
        placeholder="Tìm họ tên, năm sinh, ngày giỗ..."
        className={
          variant === 'header'
            ? 'w-full pl-9 pr-8 py-1.5 rounded-xl bg-red-950/70 border border-amber-300/35 text-xs sm:text-sm text-white placeholder:text-amber-200/55 focus:outline-none focus:ring-2 focus:ring-amber-400'
            : 'w-full pl-9 pr-8 py-1.5 rounded-xl bg-white border border-amber-300 text-xs text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-400'
        }
      />
      {searchQuery && (
        <button
          type="button"
          onClick={() => setSearchQuery('')}
          className={`absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer ${
            variant === 'header'
              ? 'text-amber-200/70 hover:text-white'
              : 'text-stone-400 hover:text-stone-700'
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      {searchDropdownOpen && searchQuery.trim() && (
        <div
          className={`absolute mt-1.5 bg-white text-stone-900 rounded-xl shadow-2xl border border-stone-200 max-h-96 overflow-y-auto overscroll-contain z-50 divide-y divide-stone-100 ${
            variant === 'header'
              ? 'left-0 right-0'
              : 'right-0 w-[min(22rem,calc(100vw-1.5rem))]'
          }`}
        >
          {searchResults.length === 0 ? (
            <div className="p-3 text-xs text-stone-500 text-center">
              Không tìm thấy thành viên khớp với "{searchQuery}"
            </div>
          ) : (
            searchResults.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setSearchDropdownOpen(false);
                  jumpAndFocusMember(m, true);
                }}
                className="w-full px-3.5 py-2 text-left hover:bg-amber-50 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-bold text-xs text-stone-900 truncate-vn">{m.ho_ten}</div>
                  <div className="text-[11px] text-stone-500 truncate">
                    Đời {m.doi}
                    {m.nam_sinh ? `• Sinh: ${m.nam_sinh}` : ''}
                    {m.ngay_gio_am ? `• Giỗ: ${m.ngay_gio_am} ÂL` : ''}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                    m.vai_tro === 'xuat_dinh'
                      ? 'bg-red-100 text-red-800'
                      : m.vai_tro === 'vo_dau'
                        ? 'bg-stone-200 text-stone-800'
                        : 'bg-sky-100 text-sky-800'
                  }`}
                >
                  {m.vai_tro === 'xuat_dinh'
                    ? 'Suất đinh'
                    : m.vai_tro === 'vo_dau'
                      ? 'Vợ/Dâu'
                      : 'Con gái'}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );

  const generationsList = useMemo(() => {
    const set = new Set(store.members.map((m) => m.doi));
    return Array.from(set).sort((a, b) => a - b);
  }, [store.members]);

  // Summary counts shown in the header
  const summaryCounts = useMemo(() => {
    let alive = 0;
    let deceased = 0;
    let martyrs = 0;
    for (const m of store.members) {
      if (m.trang_thai === 'da_mat') deceased += 1;
      else alive += 1;
      if ((m.ghi_chu || '').includes('LIỆT SỸ')) martyrs += 1;
    }
    return { alive, deceased, martyrs };
  }, [store.members]);

  // Mục 4 xuất bản cuối (PNG/CSV): ghi lý do vào nhật ký + bảng exports.
  const logFinalExport = async (reasons: FinalExportReason[], fileName: string) => {
    await store.logFinalExportReasons(reasons, store.editorName);
    await store.recordExport({
      fileName,
      peopleCount: store.members.length,
      changesCount: 0,
      exportedBy: store.editorName.trim(),
      note:
        reasons.length === 0
          ? 'Xuất bản cuối: toàn họ đã xác nhận đủ.'
          : `Xuất bản cuối, người chưa xác nhận kèm lý do: ${reasons
              .map((r) => `${r.hoTen}: ${r.reason}`)
              .join(' | ')}`,
    });
  };

  if (store.authRestoring) {
    return (
      <div className="min-h-[100dvh] w-screen flex flex-col items-center justify-center bg-[#f7ead0] px-5 text-center text-stone-800">
        <div className="rounded-2xl border border-amber-800/20 bg-white/90 p-6 shadow-xl">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-amber-800/20 border-t-amber-800" />
          <p className="font-bold text-red-900">Đang khôi phục phiên đăng nhập…</p>
          <p className="mt-2 text-sm text-stone-600">Vui lòng chờ kiểm tra phiên đã lưu trên thiết bị. Chưa cần nhập lại mật khẩu.</p>
        </div>
      </div>
    );
  }
  if (store.authRestoreError && store.role === 'guest') {
    return (
      <div className="min-h-[100dvh] w-screen flex flex-col items-center justify-center bg-[#f7ead0] px-5 text-center text-stone-800">
        <div className="w-full max-w-md rounded-2xl border border-amber-800/20 bg-white/95 p-6 shadow-xl">
          <div className="text-3xl">📶</div>
          <h1 className="mt-2 text-lg font-extrabold text-red-900">Chưa kiểm tra được đăng nhập</h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-700">{store.authRestoreError}</p>
          <button type="button" onClick={store.retryAuthRestore} className="mt-5 w-full rounded-xl bg-red-900 px-4 py-3 font-bold text-white">Thử kiểm tra lại</button>
        </div>
      </div>
    );
  }

  // Password gate: guests must enter the member/admin password before seeing
  // any genealogy data (tree, stats, search, calendars). Passwords are checked
  // client-side by the store (serverless auth is a later step).
  if (store.role === 'guest') {
    return (
      <div className="min-h-[100dvh] w-screen box-border flex flex-col items-center justify-center overflow-x-hidden overflow-y-auto bg-[#f7ead0] text-stone-900 px-4 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+16px)]">
        <div className="relative w-full max-w-xl">
          <img
            src="/images/ui-title-banner.png"
            alt="Gia phả dòng tộc"
            className="w-full h-auto rounded-xl shadow-lg border-2 border-amber-700/40"
          />
        </div>
        <div className="mt-6 max-w-md w-full bg-white/85 backdrop-blur border border-amber-900/25 rounded-2xl shadow-xl p-6 text-center">
          <h1 className="font-display font-bold text-xl text-red-900">
            Gia phả dòng tộc
          </h1>
          <p className="mt-2 text-sm text-stone-600 leading-relaxed">
            Phả đồ chỉ dành cho người trong họ. Vui lòng nhập mật khẩu Thành viên
            hoặc Quản trị để xem thông tin gia phả và chỉnh sửa.
          </p>
          <button
            type="button"
            onClick={() => setLoginModalOpen(true)}
            className="mt-4 w-full py-2.5 rounded-xl bg-red-800 hover:bg-red-900 text-white font-bold text-sm shadow cursor-pointer transition"
          >
            Nhập mật khẩu để xem gia phả
          </button>
          <p className="mt-3 text-[11px] text-stone-500">
            Mật khẩu do trưởng họ giữ. Đăng xuất sẽ khóa lại phả đồ.
          </p>
        </div>
      <LoginModal
          open={loginModalOpen}
          currentRole={store.role}
          onLogin={store.loginWithPassword}
          onPasskeyLogin={store.loginWithPasskey}
          onPasskeyRegister={store.registerPasskey}
          onLogout={store.logout}
          onClose={() => setLoginModalOpen(false)}
        />
      </div>
    );
  }

  // Trang xác nhận theo chi (đã qua cổng mật khẩu ở trên).
  if (confirmationRootId) {
    return (
      <div className="min-h-[100dvh] box-border bg-[#fdf8ef] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <ConfirmationPage
          rootId={confirmationRootId}
          members={store.members}
          pendingRequests={store.requests}
          available={store.confirmationAvailable}
          loading={store.loading}
          onSubmitDung={(member, byName) => store.confirmMember(member, byName)}
          onOpenProposal={(member, senderName, relation) =>
            setProposalState({
              open: true,
              member,
              mode: 'edit',
              fromConfirmation: true,
              senderName,
              senderRelation: relation,
            })
          }
        />
        <ProposalModal
          open={proposalState.open}
          targetMember={proposalState.member}
          initialMode="edit"
          allMembers={store.members}
          pendingRequests={store.pendingOnly}
          role={store.role}
          onLoginPassword={store.loginWithPassword}
          generateNextMemberId={store.generateNextMemberId}
          onSubmitProposal={store.submitPendingRequest}
          editorName={store.editorName}
          onEditorNameChange={store.setEditorName}
          onClose={() => setProposalState({ open: false, member: null, mode: 'edit' })}
          requestTypeOverride="xac_nhan"
          hidePrivateFields
          editOnly
          initialSenderName={proposalState.senderName}
          initialNote={
            proposalState.senderRelation
              ? `Xác nhận cả họ — quan hệ của người gửi với người được xác nhận: ${proposalState.senderRelation}. `
              : undefined
          }
        />
        {(store.role === 'member' || store.role === 'admin') && !store.editorName.trim() && (
          <EditorNameRequiredModal onSave={store.setEditorName} />
        )}
        {store.toast && (
          <div
            className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-[120] px-4 py-2.5 rounded-xl shadow-xl border text-xs sm:text-sm font-bold max-w-[92vw] ${
              store.toast.tone === 'error'
                ? 'bg-rose-900 text-white border-rose-400'
                : store.toast.tone === 'info'
                  ? 'bg-stone-900 text-amber-100 border-amber-400/50'
                  : 'bg-emerald-900 text-white border-emerald-400'
            }`}
          >
            <span>{store.toast.message}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-screen box-border flex flex-col overflow-hidden bg-[#fdf8ef] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-stone-900">
      {store.dataLoadError && (
        <div role="alert" className="z-[199] flex shrink-0 flex-wrap items-center justify-center gap-2 bg-amber-100 px-3 py-2 text-center text-xs font-bold text-amber-950">
          <span>{store.dataLoadError}</span>
          <button type="button" onClick={() => window.location.reload()} className="shrink-0 rounded-lg border border-amber-800 bg-white px-2.5 py-1.5">Thử tải lại</button>
        </div>
      )}
      {!networkOnline && (
        <div role="status" className="z-[200] flex shrink-0 items-center justify-center gap-2 bg-rose-800 px-3 py-2 text-center text-xs font-bold text-white">
          <span>Đang mất kết nối mạng. Dữ liệu có thể chưa tải được; ứng dụng không tự đăng xuất.</span>
          <button type="button" onClick={() => window.location.reload()} className="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-rose-900">Thử lại</button>
        </div>
      )}
      {/* Top Heritage Header */}
      <header
        className={`sticky top-0 bg-gradient-to-r from-red-950 via-red-900 to-red-950 text-amber-50 border-b-2 border-amber-500/60 px-3 sm:px-5 shadow-md shrink-0 z-30 ${
          headerCollapsed ? 'py-1.5' : 'py-2 sm:py-2.5'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Brand Title & Realtime Indicator */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex flex-col items-center gap-1 shrink-0">
              <img
                src="/images/logo-nha-tho-ho-le.png"
                alt="Nhà thờ họ Lê"
                className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl object-cover border border-amber-300/70 shadow-inner"
              />
              <a
                href="https://maps.app.goo.gl/gfdBZ8srh4DEGXsA8"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Mở Google Maps đến nơi an nghỉ của dòng tộc"
                title="Nơi an nghỉ của dòng tộc"
                className="w-7 h-7 rounded-full bg-amber-400/15 border border-amber-300/60 text-amber-200 flex items-center justify-center hover:bg-amber-400/30 focus:outline-none focus:ring-2 focus:ring-amber-300"
              >
                <MapPin className="w-4 h-4" />
              </a>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-sm sm:text-lg tracking-tight text-amber-100 truncate-vn">
                  {/* Lệnh 025: có "Tên họ" trong Cài đặt thì ghi "… HỌ <TÊN HỌ>" như bản họ dùng. */}
                  {store.settings.ten_ho?.trim()
                    ? `GIA PHẢ DÒNG TỘC HỌ ${store.settings.ten_ho.trim().toLocaleUpperCase('vi-VN')}`
                    : 'GIA PHẢ DÒNG TỘC'}
                </h1>
                {/* Realtime Connection Pill */}
                <span
                  className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    store.realtimeStatus === 'connected'
                      ? 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40'
                      : store.realtimeStatus === 'local'
                        ? 'bg-amber-950/70 text-amber-200 border-amber-400/40'
                        : 'bg-stone-800 text-stone-300 border-stone-600'
                  }`}
                  title={
                    store.realtimeStatus === 'connected'
                      ? 'Đã kết nối đồng bộ tức thì Supabase Real-time'
                      : 'Chế độ Offline/Local (Điền VITE_SUPABASE_URL & KEY vào .env để đồng bộ đám mây)'
                  }
                >
                  {store.realtimeStatus === 'connected' ? (
                    <>
                      <Wifi className="w-3 h-3 text-emerald-400" /> Real-time
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3 h-3 text-amber-300" /> Local ({store.members.length})
                    </>
                  )}
                </span>
              </div>
              {!headerCollapsed && (
                <p className="text-[11px] text-amber-200/80 truncate">
                  Tổng {store.members.length} người • {generationsList.length} đời • Còn sống{' '}
                  {summaryCounts.alive} • Đã mất {summaryCounts.deceased} • Liệt sỹ{' '}
                  {summaryCounts.martyrs}
                </p>
              )}
              {!headerCollapsed && <SymbolLegend />}
            </div>
            {/* Thu gọn / Mở rộng phần đầu (để xem cây rộng hơn trên điện thoại) */}
            <button
              type="button"
              onClick={toggleHeaderCollapsed}
              className="shrink-0 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-amber-100 border border-white/15 transition cursor-pointer"
              title={
                headerCollapsed
                  ? 'Mở rộng phần đầu'
                  : 'Thu gọn phần đầu để xem cây rộng hơn'
              }
            >
              {headerCollapsed ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronUp className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Màn rộng (tablet ngang/PC): chú giải màu + Đời 1–4/Mở hết/Thu gọn
              nằm trên vùng đỏ trống của header, cạnh tiêu đề — không nổi che cây. */}
          {activeTab === 'ORG_CHART' && (
            <div className="hidden lg:flex items-center order-2 px-3 py-1.5 rounded-xl bg-black/25 border border-amber-300/25">
              <TreeDisplayControls actions={treeActions} variant="header" />
            </div>
          )}

          {/* Tab switcher gọn khi phần đầu đã thu gọn (chỉ Admin) */}
          {headerCollapsed && store.role === 'admin' && (
            <div className="flex items-center gap-1.5 text-xs order-2">
              <button
                type="button"
                onClick={() => setActiveTab('ORG_CHART')}
                className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                  activeTab === 'ORG_CHART'
                    ? 'bg-amber-400 text-amber-950'
                    : 'bg-white/10 text-amber-100 hover:bg-white/20'
                }`}
              >
                <FolderTree className="w-3.5 h-3.5" />
                Sơ đồ
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ADMIN_EDITOR')}
                className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                  activeTab === 'ADMIN_EDITOR'
                    ? 'bg-amber-400 text-amber-950'
                    : 'bg-white/10 text-amber-100 hover:bg-white/20'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                Sửa &amp; Nối
              </button>
            </div>
          )}

          {/* Lệnh 016: "Xác nhận X / tổng" vẫn hiện khi phần đầu thu gọn */}
          {headerCollapsed && (
            <button
              type="button"
              onClick={() => setConfirmationListOpen(true)}
              className="order-2 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
              title="Danh sách đã xác nhận / chưa xác nhận"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Xác nhận: {store.members.filter((m) => m.xac_nhan === 'da_xac_nhan').length} / {store.members.length}
            </button>
          )}

          {/* Lệnh 024: nút "Thêm người" cho Thành viên ngay trên màn chính,
              kể cả khi phần đầu thu gọn (mặc định trên điện thoại). */}
          {headerCollapsed && store.role === 'member' && (
            <button
              type="button"
              data-testid="nut-them-nguoi"
              onClick={() =>
                setProposalState({ open: true, member: null, mode: 'edit', startWithAdd: true })
              }
              className="order-2 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-amber-950 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
              title="Thêm con, vợ / con dâu vào gia phả (gửi Admin duyệt)"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Thêm người
            </button>
          )}

          {/* Lệnh 024: nút Hướng dẫn cũng hiện khi phần đầu thu gọn (mặc định
              trên điện thoại), trước đây chỉ có khi mở rộng nên không thấy. */}
          {headerCollapsed && (
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="order-2 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-amber-50 border border-white/15 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
              title="Hướng dẫn dùng app"
            >
              <HelpCircle className="w-3.5 h-3.5 text-amber-200" />
              Hướng dẫn
            </button>
          )}

          {/* Search: màn rộng trong header; điện thoại chuyển ra ngoài
              header, cạnh nút "Hướng dẫn hiển thị" (không trùng hai ô). */}
          {renderSearchBox(
            'header',
            `relative flex-1 max-w-md min-w-[180px] order-3 w-full lg:w-auto ${
              headerCollapsed ? 'hidden' : 'hidden lg:block'
            }`,
          )}

          {/* Action Buttons & 3-Tier Role Controls */}
          <div
            className={`flex flex-wrap items-center gap-1.5 order-2 lg:order-4 ${
              headerCollapsed ? 'hidden' : ''
            }`}
          >
            <MenuTrangChinh role={store.role === 'admin' ? 'admin' : 'member'} onSelect={(id) => {
              if (id === 'tree') setActiveTab('ORG_CHART');
              else if (id === 'editor') setActiveTab('ADMIN_EDITOR');
              else if (id === 'filter') setShowFilterBar(v => !v);
              else if (id === 'calendar') setLunarModalOpen(true);
              else if (id === 'stats') setStatsModalOpen(true);
              else if (id === 'kinship') { setKinshipInitialMember(selectedMember); setKinshipModalOpen(true); }
              else if (id === 'print') setPrintModalOpen(true);
              else if (id === 'backup') setBackupModalOpen(true);
              else if (id === 'password') { setApprovalInitialTab('PASSWORDS'); setApprovalModalOpen(true); }
              else if (id === 'history') setChangeHistoryModalOpen(true);
              else if (id === 'guide') setGuideOpen(true);
              else if (id === 'pwa') setPwaModalOpen(true);
              else if (id === 'account') setLoginModalOpen(true);
            }} />

            {/* Filter Toggle */}
            <button
              type="button"
              onClick={() => setShowFilterBar((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 border transition cursor-pointer ${
                isAnyFilterActive || showFilterBar
                  ? 'bg-amber-400 text-amber-950 border-amber-300 font-bold'
                  : 'bg-white/10 hover:bg-white/20 text-amber-50 border-white/15'
              }`}
              title="Bộ lọc theo Đời, Sống/Mất, Liệt sỹ, Cần kiểm tra"
            >
              <Filter className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lọc</span>
              {isAnyFilterActive && (
                <span className="px-1.5 rounded-full bg-red-900 text-white text-[10px]">
                  {filteredMembers.length}
                </span>
              )}
            </button>

            {/* Lunar Death Anniversary Calendar */}
            <button
              type="button"
              onClick={() => setLunarModalOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-50 border border-white/15 text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer"
              title="Lịch giỗ Âm lịch 12 tháng"
            >
              <Calendar className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">Lịch giỗ</span>
            </button>

            {/* Clan Statistics */}
            <button
              type="button"
              onClick={() => setStatsModalOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-50 border border-white/15 text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer"
              title="Thống kê dòng họ"
            >
              <BarChart3 className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">Thống kê</span>
            </button>

            {/* Print family tree as image (nhóm B) */}
            <button
              type="button"
              onClick={() => setPrintModalOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-50 border border-white/15 text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer"
              title="In ấn gia phả — xuất ảnh JPEG, lịch sử ấn bản, tra cứu phạm húy"
            >
              <Printer className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">In ấn</span>
            </button>

            {/* Automatic Kinship Calculator */}
            <button
              type="button"
              onClick={() => {
                setKinshipInitialMember(selectedMember);
                setKinshipModalOpen(true);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-50 border border-white/15 text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer"
              title="Tra cứu danh xưng tự động giữa 2 thành viên"
            >
              <Users className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden xl:inline">Xưng hô</span>
            </button>

            {/* Lệnh 016: Xác nhận X / tổng — mọi người đã đăng nhập */}
            <button
              type="button"
              onClick={() => setConfirmationListOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
              title="Danh sách đã xác nhận / chưa xác nhận"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                Xác nhận: {store.members.filter((m) => m.xac_nhan === 'da_xac_nhan').length} / {store.members.length}
              </span>
            </button>

            {/* Member Quick Proposal Button (visible when role === 'member') */}
            {store.role === 'member' && (
              <button
                type="button"
                onClick={() => {
                  // Mở chung: vào bước chọn/tìm tên hoặc thêm mới người,
                  // không mặc định Cụ Tổ (members[0]).
                  setProposalState({ open: true, member: null, mode: 'edit' });
                }}
                className="px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-amber-950 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Đề xuất</span>
              </button>
            )}
            {store.role === 'member' && (
              <button
                type="button"
                data-testid="nut-them-nguoi"
                onClick={() =>
                  setProposalState({ open: true, member: null, mode: 'edit', startWithAdd: true })
                }
                className="px-2.5 py-1.5 rounded-xl bg-amber-300 hover:bg-amber-200 text-amber-950 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
                title="Thêm con, vợ / con dâu vào gia phả (gửi Admin duyệt)"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Thêm người</span>
              </button>
            )}

            {/* ADMIN EXCLUSIVE CONTROLS (Strictly hidden from Guest & Member!) */}
            {store.role === 'admin' && (
              <>
                {/* FIFO Approval Queue + notification panel in the existing bell */}
                <AdminProposalNotifications
                  members={store.members}
                  queueCount={store.pendingOnly.length + anhChoXoa(store.media).length}
                  queueOpen={approvalModalOpen && approvalInitialTab === 'PENDING'}
                  onOpenQueue={() => { setApprovalInitialTab('PENDING'); setApprovalModalOpen(true); }}
                />
                <StoryProposalAdminQueue proposals={store.storyProposals} members={store.members} stories={store.stories} onReview={store.reviewStoryProposal} onOpenMember={(m) => jumpAndFocusMember(m, true)} />

                <button type="button" onClick={() => window.dispatchEvent(new Event('gia-pha-open-family-chat'))} className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-amber-950 border border-amber-300 text-xs font-extrabold inline-flex items-center gap-1 transition cursor-pointer" title="Soạn thông báo chung cho tất cả thành viên"><Send className="w-3.5 h-3.5" /> Thông báo chung</button>

                {/* 16/12/2026 anh Hán: nút riêng mở thẳng Đổi mật khẩu cả hai */}
                <button
                  type="button"
                  onClick={() => { setApprovalInitialTab('PASSWORDS'); setApprovalModalOpen(true); }}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-50 border border-white/15 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
                  title="Đổi mật khẩu Admin hoặc Thành viên (xác nhận mật khẩu Admin hiện tại)"
                >
                  <KeyRound className="w-3.5 h-3.5 text-amber-300" />
                  <span>Đổi mật khẩu</span>
                </button>

                {/* Nhật ký sửa tổng (kể cả Admin) */}
                <button
                  type="button"
                  onClick={() => setChangeHistoryModalOpen(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-50 border border-white/15 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
                  title="Lịch sử thay đổi — nhật ký sửa kể cả Admin"
                >
                  <History className="w-3.5 h-3.5 text-amber-300" />
                  <span className="hidden md:inline">Lịch sử thay đổi</span>
                </button>

                {/* Lệnh 037: bỏ nút khiên Tiến độ ở đây (anh Hán chọn); Admin mở
                    Tiến độ xác nhận từ nút trong hộp Xác nhận. */}

                {/* Exclusive CSV / JSON Export & Import */}
                <button
                  type="button"
                  onClick={() => setBackupModalOpen(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
                  title="Độc quyền Admin: Xuất/Nhập CSV (26 cột UTF-8 BOM) & JSON"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">CSV / JSON</span>
                </button>
              </>
            )}

            {/* Lệnh 013: nút Hướng dẫn (mọi vai trò) */}
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-50 border border-white/15 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
              title="Hướng dẫn dùng app"
            >
              <HelpCircle className="w-4 h-4 text-amber-200" />
              <span>Hướng dẫn</span>
            </button>

            {/* PWA Install Guide / Native Install Button */}
            <button
              type="button"
              onClick={() => setPwaModalOpen(true)}
              className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-200 border border-white/15 transition cursor-pointer"
              title="Cài đặt App ra màn hình chính Điện thoại / Máy tính (PWA)"
            >
              <Smartphone className="w-4 h-4" />
            </button>

            {/* Role Badge / Login Switcher */}
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 border transition cursor-pointer ${
                store.role === 'admin'
                  ? 'bg-emerald-400 text-emerald-950 border-emerald-200'
                  : store.role === 'member'
                    ? 'bg-sky-300 text-sky-950 border-sky-200'
                    : 'bg-black/30 hover:bg-black/45 text-amber-100 border-amber-300/30'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>
                {store.role === 'admin'
                  ? 'Admin'
                  : store.role === 'member'
                    ? 'Thành viên'
                    : 'Khách'}
              </span>
              <ChevronDown className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Admin Exclusive Workspace Tab Bar (Only rendered when logged in as Admin!) */}
        {store.role === 'admin' && !headerCollapsed && (
          <div className="mt-1.5 pt-1.5 border-t border-white/15 flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('ORG_CHART')}
              className={`px-3 py-1 rounded-lg font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                activeTab === 'ORG_CHART'
                  ? 'bg-amber-400 text-amber-950 shadow-2xs'
                  : 'bg-white/10 text-amber-100 hover:bg-white/20'
              }`}
            >
              <FolderTree className="w-3.5 h-3.5" /> Sơ đồ Gia phả chính
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('ADMIN_EDITOR')}
              className={`px-3 py-1 rounded-lg font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                activeTab === 'ADMIN_EDITOR'
                  ? 'bg-amber-400 text-amber-950 shadow-2xs'
                  : 'bg-white/10 text-amber-100 hover:bg-white/20'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" /> 🛠️ Sửa thông tin & Nối nhánh
              {warnings.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-red-800 text-amber-200 text-[10px]">
                  {warnings.length}
                </span>
              )}
            </button>
            {store.role === 'admin' && (
              <button type="button" onClick={() => setHiddenMembersOpen(true)} className="px-3 py-1 rounded-lg bg-amber-300 text-red-950 font-bold text-xs cursor-pointer">
                Người đang ẩn ({store.members.filter((m) => m.hien_thi_in === false).length})
              </button>
            )}
          </div>
        )}
      </header>

      {/* Collapsible Filter Bar (for Guest, Member, Admin on Org Chart) */}
      {showFilterBar && activeTab === 'ORG_CHART' && (
        <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 z-20">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-red-900">Bộ lọc phả đồ:</span>

            <select
              value={filterDoi}
              onChange={(e) =>
                setFilterDoi(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white font-semibold"
            >
              <option value="all">Tất cả Đời (1–{generationsList[generationsList.length - 1] || 9})</option>
              {generationsList.map((d) => (
                <option key={d} value={d}>
                  Đời thứ {d}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white font-semibold"
            >
              <option value="all">Sống & Đã mất</option>
              <option value="con_song">Còn sống</option>
              <option value="da_mat">Đã mất</option>
            </select>

            <select
              value={filterAcademic}
              onChange={(e) => setFilterAcademic(e.target.value as any)}
              className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white font-semibold"
            >
              <option value="all">Tất cả (cả Liệt sỹ)</option>
              <option value="liet_sy">Liệt sỹ</option>
            </select>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-300 bg-white font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={filterNeedsCheck}
                onChange={(e) => setFilterNeedsCheck(e.target.checked)}
              />
              <span>⚠ Cần kiểm tra (OCR / Đứt nhánh)</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            {isAnyFilterActive && (
              <>
                <button
                  type="button"
                  onClick={() => setShowFilteredResultsDrawer((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-red-800 text-white font-bold cursor-pointer"
                >
                  Xem {filteredMembers.length} kết quả
                </button>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-2.5 py-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 font-semibold cursor-pointer"
                >
                  Xóa lọc
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Filtered Results Quick Jump Bar */}
      {isAnyFilterActive && showFilteredResultsDrawer && activeTab === 'ORG_CHART' && (
        <div className="px-4 py-2 bg-white border-b border-stone-200 max-h-40 overflow-y-auto shrink-0 z-20">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <strong className="text-stone-800">
              Kết quả lọc ({filteredMembers.length} thành viên) — Bấm vào tên để tự trượt tới thẻ:
            </strong>
            <button
              type="button"
              onClick={() => setShowFilteredResultsDrawer(false)}
              className="text-stone-500 hover:text-stone-900 font-semibold cursor-pointer"
            >
              Đóng ✕
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {filteredMembers.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => jumpAndFocusMember(m, true)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                  m.vai_tro === 'xuat_dinh'
                    ? 'bg-red-50 border-red-200 text-red-900 hover:bg-red-100'
                    : m.vai_tro === 'vo_dau'
                      ? 'bg-stone-100 border-stone-300 text-stone-900 hover:bg-stone-200'
                      : 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'
                }`}
              >
                [Đ{m.doi}] {m.ho_ten}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Điện thoại (<lg): chú giải màu + Đời 1–4/Mở hết/Thu gọn gom vào
          nút xổ xuống "Hướng dẫn hiển thị" phía trên cây — cây rộng tối đa. */}
      <div className="lg:hidden relative px-3 py-1.5 bg-amber-50 border-b border-amber-200 shrink-0 z-30">
        <div className="flex items-center gap-2">
          {activeTab === 'ORG_CHART' && (
            <button
              type="button"
              onClick={() => setDisplayGuideOpen((v) => !v)}
              aria-expanded={displayGuideOpen}
              className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-bold text-red-900 cursor-pointer"
            >
              Hướng dẫn hiển thị
              {displayGuideOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          {renderSearchBox('mobile', 'relative flex-1 min-w-0')}
        </div>
        {activeTab === 'ORG_CHART' && displayGuideOpen && (
          <div className="absolute left-3 right-3 top-full mt-1 bg-white border border-amber-300 rounded-xl shadow-xl px-3 py-2.5 z-30">
            <TreeDisplayControls
              actions={treeActions}
              variant="panel"
              onAction={() => setDisplayGuideOpen(false)}
            />
            <div className="mt-2.5">
              <UpdateGuide />
            </div>
          </div>
        )}
      </div>

      {/* Nhắc giỗ sắp tới (30 ngày) — hiện sau đăng nhập, bấm tên để tới thẻ.
          Điện thoại: hàng gọn xổ xuống thành danh sách; màn rộng: chip ngang. */}
      {upcomingGio.length > 0 && !gioBannerDismissed && (
        <div className={`relative isolate px-3 sm:px-4 py-2 shrink-0 z-20 overflow-hidden bg-amber-100 border-b border-amber-300 ${
          upcomingGio[0].daysLeft === 0
            ? 'shadow-[0_0_12px_rgba(251,191,36,0.35),inset_0_0_16px_rgba(255,255,255,0.75)]'
            : ''
        }`}>
          {upcomingGio[0].daysLeft === 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
            >
              <div
                className="absolute -inset-x-10 inset-y-0 animate-pulse opacity-70"
                style={{
                  backgroundImage:
                    'radial-gradient(ellipse at 18% 50%, rgba(255,255,255,0.78), transparent 30%), radial-gradient(ellipse at 82% 50%, rgba(253,230,138,0.58), transparent 32%), linear-gradient(105deg, transparent 30%, rgba(255,255,255,0.58) 48%, transparent 66%)',
                }}
              />
              <div className="absolute inset-x-1 inset-y-0.5 rounded-md border border-amber-200/90 shadow-[0_0_8px_rgba(255,255,255,0.8),inset_0_0_9px_rgba(251,191,36,0.16)]" />
            </div>
          )}
          {/* Điện thoại */}
          <div className={upcomingGio[0].daysLeft === 0 ? 'relative z-10 sm:hidden' : 'sm:hidden'}>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setGioListOpen((v) => !v)}
                aria-expanded={gioListOpen}
                className="flex-1 min-w-0 inline-flex items-center gap-1.5 font-bold text-amber-950 cursor-pointer text-left"
              >
                {upcomingGio[0].daysLeft === 0 ? (
                  <span className="min-w-0 flex-1 flex flex-col items-center text-center leading-tight translate-x-1">
                    <span>Hôm nay là ngày giỗ ({todayGio.length})</span>
                    <span className="flex flex-wrap justify-center gap-x-1 font-extrabold text-amber-800">
                      {todayGio.map((item, index) => (
                        <React.Fragment key={item.member.id}>
                          {index > 0 && <span>&amp;</span>}
                          <span>{item.member.ho_ten}</span>
                        </React.Fragment>
                      ))}
                    </span>
                    <span className="text-[10px] tracking-wide text-amber-800">✦ THÀNH KÍNH TƯỞNG NHỚ ✦</span>
                  </span>
                ) : (
                  <>
                    <Bell className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate-vn">
                      {`Giỗ sắp tới (${upcomingGio.length}) • ${upcomingGio[0].member.ho_ten} • ${daysLeftLabel(upcomingGio[0].daysLeft)}`}
                    </span>
                  </>
                )}
                {gioListOpen ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>
              <button
                type="button"
                aria-label="Ẩn nhắc giỗ hôm nay"
                onClick={dismissGioBanner}
                className="shrink-0 p-1 rounded-lg hover:bg-amber-200 text-amber-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {gioListOpen && (
              <div className="mt-2 space-y-1.5 max-h-64 overflow-y-auto">
                {upcomingGio.map((item) => (
                  <button
                    key={item.member.id}
                    type="button"
                    onClick={() => {
                      setGioListOpen(false);
                      jumpAndFocusMember(item.member, true);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg bg-white border border-amber-300 hover:bg-amber-50 text-left cursor-pointer"
                  >
                    <span className="block text-xs font-bold text-amber-950">
                      {item.member.ho_ten}
                    </span>
                    <span className="block text-[11px] text-amber-900">
                      Giỗ {item.lunarText} ÂL ({item.solarDate.getDate()}/
                      {item.solarDate.getMonth() + 1}/{item.solarDate.getFullYear()} DL,{' '}
                      {item.solarDate.toLocaleDateString('vi-VN', { weekday: 'long' })}) •{' '}
                      {daysLeftLabel(item.daysLeft)}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setGioListOpen(false)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-amber-200/70 hover:bg-amber-200 text-xs font-bold text-amber-950 cursor-pointer"
                >
                  Thu lại
                </button>
              </div>
            )}
          </div>
          {/* Màn rộng: chip xuống hàng, hiện trọn vẹn, không cuộn ngang/cắt chữ */}
          <div className={upcomingGio[0].daysLeft === 0 ? 'relative z-10 hidden sm:flex flex-col items-center justify-center gap-0.5 text-xs text-center w-full translate-x-2' : 'hidden sm:flex items-start gap-2 text-xs min-w-0'}>
            {upcomingGio[0].daysLeft === 0 ? (
              <>
                <span className="font-bold text-amber-950">Hôm nay là ngày giỗ ({todayGio.length})</span>
                <span className="flex flex-wrap justify-center gap-x-1 font-extrabold text-amber-800">
                  {todayGio.map((item, index) => (
                    <React.Fragment key={item.member.id}>
                      {index > 0 && <span>&amp;</span>}
                      <span>{item.member.ho_ten}</span>
                    </React.Fragment>
                  ))}
                </span>
                <span className="text-[10px] tracking-wide text-amber-800">✦ THÀNH KÍNH TƯỞNG NHỚ ✦</span>
              </>
            ) : (
              <>
                <span className="font-bold text-amber-950 flex items-center gap-1 shrink-0 pt-1">
                  <Bell className="w-3.5 h-3.5" />
                  {`Giỗ sắp tới${store.gioSelectedIds.length > 0 ? ' (đã chọn)' : ''}:`}
                </span>
                <div className="flex flex-1 min-w-0 flex-wrap gap-1.5 py-0.5">
              {upcomingGio.map((item) => (
                <button
                  key={item.member.id}
                  type="button"
                  onClick={() => jumpAndFocusMember(item.member, true)}
                  className="shrink-0 px-2 py-0.5 lg:text-[11px] rounded-lg bg-white border border-amber-300 hover:bg-amber-50 font-semibold text-amber-950 whitespace-nowrap cursor-pointer"
                  title={`Giỗ ${item.lunarText} Âm lịch (${item.solarDate.getDate()}/${item.solarDate.getMonth() + 1}/${item.solarDate.getFullYear()} Dương lịch)`}
                >
                  {item.member.ho_ten} • Giỗ {item.lunarText} ÂL (
                  {item.solarDate.getDate()}/{item.solarDate.getMonth() + 1} DL,{' '}
                  {item.solarDate.toLocaleDateString('vi-VN', { weekday: 'long' })}) •{' '}
                  {daysLeftLabel(item.daysLeft)}
                </button>
              ))}
                </div>
              </>
            )}
            <button
              type="button"
              aria-label="Ẩn nhắc giỗ hôm nay"
              onClick={dismissGioBanner}
              className="shrink-0 p-1 rounded-lg hover:bg-amber-200 text-amber-900 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {store.role === 'member' && (
        <MemberPendingProposals
          requests={store.pendingOnly}
          editorName={store.editorName}
          media={store.media}
          members={store.members}
          onOpenMember={(member) => jumpAndFocusMember(member, true)}
          onCancelRequest={store.cancelOwnPendingRequest}
          onCancelPhoto={store.cancelOwnPhotoDeleteProposal}
          storyProposals={store.storyProposals}
          onCancelStory={store.cancelStoryProposal}
        />
      )}

      {/* Main Content Area */}
      {/* Main workspace: error boundary so a crash in one tab never blanks the whole app */}
      <ErrorBoundary resetKeys={[activeTab]} onReset={() => setActiveTab('ORG_CHART')}>
      {activeTab === 'ORG_CHART' ? (
        <div className={treeFocusMode
          ? 'fixed inset-0 z-[90] bg-[#fdf8ef] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]'
          : 'relative flex-1 min-h-0'}>
        <OrgChartCanvas
          members={visibleTreeMembers}
          dataLoading={store.loading}
          centerAfterLoginKey={centerTreeAfterLoginKey}
          selectedMemberId={selectedMemberId}
          highlightedMemberId={highlightedMemberId}
          focusedRootId={focusedRootId}
          onSetFocusedRootId={setFocusedRootId}
          onSelectMember={(m) => setSelectedMemberId(m.id)}
          matchingFilterIds={matchingFilterIds}
          pendingTargetIds={pendingTargetIds}
          warningMemberIds={warningMemberIds}
          focusRequest={focusRequest}
          relationshipPathIds={relationshipPathIds}
          avatarUrls={store.avatarUrls}
          hideLegendBar
          onRegisterTreeControls={registerTreeControls}
          onPinchZoomStart={enterTreeFocusMode}
          onFourTap={treeFocusMode ? exitTreeFocusMode : undefined}
        />
        {treeFocusMode && (
          <button
            type="button"
            onClick={exitTreeFocusMode}
            aria-label="Thoát chế độ xem riêng cây gia phả"
            title="Trở lại giao diện bình thường"
            className="absolute top-[calc(env(safe-area-inset-top)+10px)] right-3 z-[100] rounded-full border border-amber-300 bg-red-950/95 px-3 py-2 text-amber-50 shadow-xl flex items-center gap-1.5 text-xs font-bold"
          >
            <ChevronDown className="w-4 h-4" />
            Hiện giao diện
          </button>
        )}
        </div>
      ) : (
        <AdminBranchEditorTab
          members={store.members}
          unlocked={store.editTabUnlocked}
          onVerifyPassword={store.verifyAdminForEditTab}
          undoStack={store.undoStack}
          editorName={store.editorName}
          onEditorNameChange={store.setEditorName}
          onCommitCompared={(plan, label, ctx, consumeUndo) =>
            store.commitComparedChanges({
              plan,
              label,
              source: ctx.source,
              confirmedBy: ctx.confirmedBy,
              changedBy: ctx.changedBy,
              consumeUndo,
            })
          }
          fetchChangesForMembers={store.fetchChangesForMembers}
          fetchFreshMembers={store.fetchFreshMembers}
          prepareProposed={store.prepareProposedWithSpouseSync}
          onOpenDirectEditModal={(member, isNew = false) =>
            setDirectEditState({ open: true, member, isNew })
          }
          generateNextMemberId={store.generateNextMemberId}
          avatarUrls={store.avatarUrls}
        />
      )}
      </ErrorBoundary>

      {/* Side Drawer / Bottom Sheet for Member Details */}
      <MemberDetailDrawer
        key={selectedMember?.id ?? 'none'}
        member={selectedMember}
        allMembers={store.members}
        pendingRequests={store.requests}
        role={store.role}
        media={selectedMember ? store.media.filter((x) => x.member_id === selectedMember.id) : []}
        stories={selectedMember ? store.stories.filter((x) => x.member_id === selectedMember.id) : []}
        mediaAvailable={store.mediaAvailable}
        storiesAvailable={store.storiesAvailable}
        avatarUrl={selectedMember ? store.avatarUrls.get(selectedMember.id) : undefined}
        onUploadAvatar={store.uploadAvatar}
        onRemoveAvatar={store.removeAvatar}
        onAddPhotos={store.addPhotos}
        onUpdateCaption={store.updateMediaCaption}
        onDeleteMedia={store.deleteMedia}
        onXoaAnh={store.xoaAnh}
        onAddGravePhoto={store.addGravePhoto}
        onSaveStory={store.saveStory}
        onDeleteStory={store.deleteStory}
        storyProposals={store.storyProposals}
        onSubmitStoryProposal={store.submitStoryProposal}
        onCancelStoryProposal={store.cancelStoryProposal}
        onAssignChildMother={(child, motherId) => {
          const motherName = motherId
            ? (store.members.find((m) => m.id === motherId)?.ho_ten ?? motherId)
            : '';
          return store.adminUpdateMembers(
            [{ ...child, id_me: motherId }],
            motherId
              ? `Gán mẹ cho ${child.ho_ten}: ${motherName}`
              : `Gỡ gán mẹ của ${child.ho_ten}`,
          );
        }}
        confirmationAvailable={store.confirmationAvailable}
        editorName={store.editorName}
        onConfirmMember={(member, byName) => store.confirmMember(member, byName)}
        onRevokeConfirmation={
          store.role === 'admin'
            ? (member, adminName) => store.adminRevokeConfirmation(member, adminName)
            : undefined
        }
        onConfirmChildMother={async (mother, changes, byName) => {
          // Lệnh 021 lần 3: Thành viên ghi qua RPC set_child_mother (chỉ đổi
          // id_me); đường lưu của Admin (save_members) không nhận Thành viên.
          await store.memberSetChildMother(mother, changes, byName, motherConfirmNote(mother, changes, byName));
        }}
        gioSelected={
          selectedMember ? store.gioSelectedIds.includes(selectedMember.id) : false
        }
        onToggleGioSelected={store.toggleGioSelected}
        onReorderWife={async (wife, newOrder) => {
          await store.adminUpdateMembers([{ ...wife, thu_tu: newOrder }], `Sắp xếp thứ tự vợ ${wife.ho_ten} thành vợ thứ ${newOrder}`);
        }}
        onProposeWifeOrder={async (husband, orderedWives, byName) => {
          const current = wivesOfHusband(store.members, husband.id);
          await store.submitPendingRequest({
            targetId: husband.id,
            baseVersion: husband.version || 1,
            type: WIFE_ORDER_REQUEST_TYPE,
            note: `Đề xuất thứ tự vợ của ${husband.ho_ten}: ${orderedWives.map((w, i) => `Vợ thứ ${i + 1}: ${w.ho_ten}`).join('; ')}`,
            by: byName,
            changes: {
              [WIFE_ORDER_CHANGE_FIELD]: {
                old: encodeWifeOrder(current.map((w) => w.id)),
                new: encodeWifeOrder(orderedWives.map((w) => w.id)),
              },
            },
          });
        }}
        fetchMemberChanges={store.fetchMemberChanges}
        onRestoreChange={async (member, change: MemberChange) => {
          // Ký ức là bản ghi riêng, khôi phục bằng RPC riêng; không ghi vào members.
          if (change.field === 'ky_uc_delete' && change.source === 'story-admin-direct-delete') {
            if (!store.editorName.trim()) {
              store.showToast('Chưa khôi phục được: cần điền tên người sửa trong form Sửa trực tiếp (Admin).', 'error');
              throw new Error('Thiếu tên Admin khôi phục');
            }
            let snapshot: any;
            try { snapshot = JSON.parse(change.old_value || ''); } catch { snapshot = null; }
            if (!snapshot?.id || !snapshot?.title && snapshot?.title !== '' || !snapshot?.content && snapshot?.content !== '') {
              store.showToast('Nhật ký không có đủ dữ liệu để khôi phục ký ức.', 'error');
              throw new Error('Snapshot ký ức không hợp lệ');
            }
            await store.restoreStoryFromHistory({
              id: String(snapshot.id),
              member_id: member.id,
              title: String(snapshot.title ?? ''),
              content: String(snapshot.content ?? ''),
              audio_url: String(snapshot.audio_url ?? ''),
            }, store.editorName.trim());
            return;
          }
          // Chặn an toàn ở tầng xử lý: chỉ nhận trường chữ hồ sơ thành viên.
          // Không được ghi nhầm sự kiện ký ức/đề xuất vào một thuộc tính Member.
          const restorableTextFields = new Set([
            'ho_ten', 'vai_tro', 'gioi_tinh', 'trang_thai', 'nam_sinh', 'ngay_mat',
            'ngay_gio_am', 'thong_tin_chong', 'nghe_nghiep', 'noi_cong_tac', 'hoc_vi',
            'hoc_ham', 'giai_thuong', 'so_dien_thoai', 'dia_chi', 'ghi_chu',
            'biet_danh', 'noi_an_tang', 'link_ban_do', 'lien_he_facebook',
          ]);
          if (!restorableTextFields.has(change.field) || change.old_value === null) {
            store.showToast('Không thể khôi phục loại thay đổi này bằng chức năng khôi phục chữ hồ sơ.', 'error');
            throw new Error('Loại nhật ký không hỗ trợ khôi phục chữ hồ sơ');
          }
          // Khôi phục old_value qua đường sửa trực tiếp (ghi dòng nhật ký
          // mới, không xóa dòng cũ). Chưa điền "Bạn là ai" thì nhắc điền
          // trong form sửa Admin trước.
          if (!store.editorName.trim()) {
            store.showToast(
              'Chưa khôi phục được: cần điền "Bạn là ai" trong form Sửa trực tiếp (Admin) trước để ghi nhật ký.',
              'error',
            );
            throw new Error('Thiếu tên người sửa');
          }
          const field = change.field as CsvColumnKey;
          const raw = change.old_value ?? '';
          const restored: Member = {
            ...member,
            [field]:
              field === 'doi' || field === 'thu_tu'
                ? Math.max(1, parseInt(raw, 10) || 1)
                : field === 'chua_xac_minh'
                  ? raw === '1' || raw === 'true'
                  : raw,
          } as Member;
          await store.adminUpdateMembers(
            [restored],
            `Khôi phục ${field} của ${member.ho_ten} từ lịch sử`,
            false,
            {
              source: 'admin_direct',
              confirmedBy: `Khôi phục từ lịch sử ngày ${formatChangeTime(change.created_at)}`,
              changedBy: store.editorName.trim(),
            },
          );
        }}
        showToast={store.showToast}
        onClose={() => setSelectedMemberId(null)}
        onNavigateToMember={(m) => jumpAndFocusMember(m, true)}
        onFocusSubtree={(id) => setFocusedRootId(id)}
        onOpenProposalModal={(member, mode = 'edit') =>
          setProposalState({ open: true, member, mode })
        }
        onTogglePrintVisibility={store.role === 'admin' ? async (member, visible) => {
          await store.adminSetPrintVisibility(member.id, visible, store.editorName.trim());
        } : undefined}
        onOpenDirectAdminEdit={(member) =>
          setDirectEditState({ open: true, member, isNew: false })
        }
        onOpenKinshipFromMember={(member) => {
          setKinshipInitialMember(member);
          setKinshipModalOpen(true);
        }}
        phanThem={xemCay.phanThemChiTiet}
      />
      {xemCay.hienThiThem}

      {/* Modals */}
      <LunarCalendarModal
        open={lunarModalOpen}
        members={store.members}
        onClose={() => setLunarModalOpen(false)}
        onSelectMember={(m) => jumpAndFocusMember(m, true)}
        gioSelectedIds={store.gioSelectedIds}
        gioRemindDays={store.gioRemindDays}
        editorName={store.editorName}
        editorIdentityId={store.editorIdentityId}
        showIdentityRequest={store.role === 'member'}
        isAdmin={store.role === 'admin'}
        onAdminRename={store.setEditorName}
        onToggleGioSelected={store.toggleGioSelected}
        onClearGioSelected={store.clearGioSelected}
        onGioRemindDaysChange={store.setGioRemindDays}
        showToast={store.showToast}
      />

      <StatisticsModal
        open={statsModalOpen}
        members={store.members}
        onClose={() => setStatsModalOpen(false)}
      />

      <PrintModal
        open={printModalOpen}
        members={store.members}
        settings={store.settings}
        avatarUrls={store.avatarUrls}
        onClose={() => setPrintModalOpen(false)}
        isAdmin={store.role === 'admin'}
        editorName={store.editorName}
        onEditorNameChange={store.setEditorName}
        onLogFinalExport={logFinalExport}
      />

      <ConfirmationListModal
        open={confirmationListOpen}
        members={store.members}
        onOpenMember={(member) => {
          setConfirmationListOpen(false);
          jumpAndFocusMember(member, true);
        }}
        onClose={() => setConfirmationListOpen(false)}
        onOpenProgress={
          store.role === 'admin' || store.role === 'member'
            ? () => {
                setConfirmationListOpen(false);
                setConfirmationProgressOpen(true);
              }
            : undefined
        }
      />

      {/* Lệnh 037 + anh Hán 16/12: Tiến độ mở cho cả Thành viên, có Copy link chi;
          phần duyệt/chờ duyệt/tranh chấp chỉ hiện khi isAdmin. */}
      {(store.role === 'admin' || store.role === 'member') && (
        <ConfirmationProgressModal
          open={confirmationProgressOpen}
          isAdmin={store.role === 'admin'}
          members={store.members}
          confirmations={store.confirmations}
          pendingRequests={store.pendingOnly}
          available={store.confirmationAvailable}
          editorName={store.editorName}
          onEditorNameChange={store.setEditorName}
          onApproveConfirmation={store.adminApproveConfirmation}
          onOpenMember={(member) => {
            setConfirmationProgressOpen(false);
            jumpAndFocusMember(member, true);
          }}
          onClose={() => setConfirmationProgressOpen(false)}
        />
      )}

      <KinshipModal
        open={kinshipModalOpen}
        members={store.members}
        initialMemberA={kinshipInitialMember}
        phanThem={xemCay.phanThemXungHo}
        onClose={() => setKinshipModalOpen(false)}
      />

      <ProposalModal
        open={proposalState.open}
        targetMember={proposalState.member}
        initialMode={proposalState.mode}
        allMembers={store.members}
        pendingRequests={store.pendingOnly}
        role={store.role}
        onLoginPassword={store.loginWithPassword}
        generateNextMemberId={store.generateNextMemberId}
        onSubmitProposal={store.submitPendingRequest}
        editorName={store.editorName}
        onEditorNameChange={store.setEditorName}
        onClose={() => setProposalState({ open: false, member: null, mode: 'edit' })}
        startWithAdd={proposalState.startWithAdd === true}
        onSubmitted={(member) => {
          const fresh = store.members.find((m) => m.id === member.id) ?? member;
          jumpAndFocusMember(fresh, true);
        }}
      />

      {store.role === 'admin' && (
        <>
          <ApprovalQueueModal
            open={approvalModalOpen}
            members={store.members}
            requests={store.requests}
            settings={store.settings}
            editorName={store.editorName}
            anhChoXoa={anhChoXoa(store.media)}
            onDuyetXoaAnh={store.duyetXoaAnh}
            onGiuAnh={store.giuAnh}
            onApprove={store.approvePendingRequest}
            onReject={store.rejectPendingRequest}
            onChangePassword={store.changePassword}
            onUpdateReminderSettings={store.updateReminderSettings}
            initialTab={approvalInitialTab}
            onOpenMember={(member) => {
              // Giữ bảng FIFO đang mở phía dưới; chỉ mở hồ sơ thành viên ở lớp trên.
              // Khi đóng hồ sơ bằng X, Admin quay lại đúng hàng chờ đang xem.
              jumpAndFocusMember(member, true);
            }}
            onClose={() => setApprovalModalOpen(false)}
          />

          <AdminBackupModal
            open={backupModalOpen}
            members={store.members}
            requests={store.requests}
            supabaseNeedsSeed={store.supabaseNeedsSeed}
            isSupabaseConfigured={store.isSupabaseConfigured}
            editorName={store.editorName}
            onEditorNameChange={store.setEditorName}
            onSeedBundledToSupabase={store.seedBundledCsvToSupabase}
            onCommitImport={(plan, label, ctx) =>
              store.commitComparedChanges({
                plan,
                label,
                source: 'import_csv',
                confirmedBy: ctx.confirmedBy,
                changedBy: ctx.changedBy,
              })
            }
            fetchAllMemberChanges={store.fetchAllMemberChanges}
            fetchChangesForMembers={store.fetchChangesForMembers}
            fetchChangesSince={store.fetchChangesSince}
            fetchFreshMembers={store.fetchFreshMembers}
            getLastExportAt={store.getLastExportAt}
            recordExport={store.recordExport}
            prepareProposed={store.prepareProposedWithSpouseSync}
            onCheckAdminPassword={store.checkAdminPassword}
            onLogFinalExportReasons={(reasons) =>
              store.logFinalExportReasons(reasons, store.editorName).then(() => undefined)
            }
            onClose={() => setBackupModalOpen(false)}
          />

          <ChangeHistoryModal
            open={changeHistoryModalOpen}
            members={store.members}
            pendingRequests={store.requests}
            storyProposals={store.storyProposals}
            media={store.media}
            fetchChangeHistory={store.fetchChangeHistory}
            onClose={() => setChangeHistoryModalOpen(false)}
            onOpenMember={(member) => {
              setChangeHistoryModalOpen(false);
              jumpAndFocusMember(member, true);
            }}
          />

          <AdminDirectEditModal
            open={directEditState.open}
            member={directEditState.member}
            allMembers={store.members}
            isNew={directEditState.isNew}
            editorName={store.editorName}
            onEditorNameChange={store.setEditorName}
            onSave={(updated, label, ctx) =>
              store.adminUpdateMembers([updated], label, false, ctx)
            }
            onDelete={store.adminDeleteMember}
            onClose={() => setDirectEditState({ open: false, member: null, isNew: false })}
            onSaved={(updated) => {
              const fresh = store.members.find((m) => m.id === updated.id) ?? updated;
              jumpAndFocusMember(fresh, true);
            }}
          />
        </>
      )}
        {store.role === 'admin' && <AdminHiddenMembersModal
        open={hiddenMembersOpen}
        members={store.members}
        onClose={() => setHiddenMembersOpen(false)}
        onToggle={async (member, visible) => {
          await store.adminSetPrintVisibility(member.id, visible, store.editorName.trim());
        }}
      />}
      <LoginModal
        open={loginModalOpen}
        currentRole={store.role}
        onLogin={store.loginWithPassword}
        onPasskeyLogin={store.loginWithPasskey}
        onPasskeyRegister={store.registerPasskey}
        onLogout={store.logout}
        onClose={() => setLoginModalOpen(false)}
      />
      {(store.role === 'member' || store.role === 'admin') && (!store.editorName.trim() || (store.role === 'member' && Boolean(store.pendingEditorNameRequestId))) && (
        <EditorNameRequiredModal
          onSave={store.completeEditorNameChangeRequest}
          isReentry={Boolean(store.pendingEditorNameRequestId)}
        />
      )}

      {guideOpen ? <GuideModal onClose={() => setGuideOpen(false)} showProcess={store.role === 'admin'} /> : null}
      <PwaInstallModal
        open={pwaModalOpen}
        canNativeInstall={Boolean(deferredInstallPrompt)}
        onTriggerNativeInstall={async () => {
          if (!deferredInstallPrompt) return;
          deferredInstallPrompt.prompt();
          await deferredInstallPrompt.userChoice;
          setDeferredInstallPrompt(null);
        }}
        onClose={dismissPwaInstallGuide}
      />

      {store.role === 'member' && <DeviceNotifications members={store.members} editorName={store.editorName} onOpenMember={(member) => jumpAndFocusMember(member, true)} />}
      {(store.role === 'admin' || store.role === 'member') && <FamilyGroupChat role={store.role} editorName={store.editorName} />}
      {store.role === 'member' && <MemberEditorIdentityRequest currentEditorId={store.editorIdentityId} editorName={store.editorName} showToast={store.showToast} watchOnly />}


      {/* Toast Notification */}
      {store.toast && (
        <div
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-[120] px-4 py-2.5 rounded-xl shadow-xl border text-xs sm:text-sm font-bold flex items-center gap-2 max-w-[92vw] ${
            store.toast.tone === 'error'
              ? 'bg-rose-900 text-white border-rose-400'
              : store.toast.tone === 'info'
                ? 'bg-stone-900 text-amber-100 border-amber-400/50'
                : 'bg-emerald-900 text-white border-emerald-400'
          }`}
        >
          <span>{store.toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default App;
