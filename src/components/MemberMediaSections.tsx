import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  ImagePlus,
  Mic,
  Pencil,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Member, MemberMedia, MemberStory, MemberStoryProposal, UserRole } from '../types/genealogy';
import { CHO_XOA_THONG_BAO, isChoXoa } from '../utils/moPhan';

interface Props {
  member: Member;
  role: UserRole;
  /** Toàn bộ media của người này (avatar + photo). */
  media: MemberMedia[];
  stories: MemberStory[];
  mediaAvailable: boolean;
  storiesAvailable: boolean;
  onUploadAvatar: (memberId: string, file: File) => Promise<void>;
  onRemoveAvatar: (memberId: string) => Promise<void>;
  onAddPhotos: (memberId: string, files: File[], caption: string) => Promise<void>;
  onUpdateCaption: (mediaId: string, caption: string) => Promise<void>;
  onDeleteMedia: (item: MemberMedia) => Promise<void>;
  /** Lệnh 031: nút xóa ở góc ảnh đại diện — Admin xóa ngay, Thành viên gửi đề xuất. */
  onXoaAnh?: (item: MemberMedia) => Promise<void>;
  onSaveStory: (params: {
    id?: string;
    memberId: string;
    title: string;
    content: string;
    audioBlob?: Blob | null;
    removeAudio?: boolean;
  }) => Promise<void>;
  onDeleteStory: (story: MemberStory) => Promise<void>;
  storyProposals?: MemberStoryProposal[];
  requesterName?: string;
  editorName?: string;
  onSubmitStoryProposal?: (params: { memberId: string; action: 'add' | 'update' | 'delete'; storyId?: string; title?: string; content?: string; audioBlob?: Blob | null; audioUrl?: string; requesterName: string; editorName?: string }) => Promise<void>;
  onCancelStoryProposal?: (proposalId: string) => Promise<void>;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

/**
 * Bản Nâng cấp trong bảng chi tiết: ảnh đại diện, kho ảnh tư liệu,
 * ký ức & lời kể kèm ghi âm. Thành viên có thể gửi đề xuất thêm/sửa/xóa ký ức; Admin duyệt và ghi trực tiếp.
 * Bảng chưa tồn tại trên Supabase (chưa chạy migration) thì mục tương ứng
 * ẩn đi; Admin thấy một dòng nhắc kích hoạt.
 */
export function MemberMediaSections(props: Props) {
  const { member, role, media, stories, mediaAvailable, storiesAvailable } = props;
  const isAdmin = role === 'admin';
  const avatar = media.find((x) => x.kind === 'avatar');
  const photos = media.filter((x) => x.kind === 'photo');

  if (!mediaAvailable && !storiesAvailable) {
    if (!isAdmin) return null;
    return (
      <div className="rounded-xl border border-dashed border-amber-400 bg-amber-50 p-3 text-xs text-amber-900">
        Ảnh đại diện, kho ảnh, ký ức &amp; lời kể chưa bật trên Supabase. Admin chạy lại file{' '}
        <span className="font-mono">supabase/schema.sql</span> trong SQL Editor rồi tải lại trang là
        dùng được.
      </div>
    );
  }

  return (
    <>
      {mediaAvailable && (
        <PhotoSection {...props} isAdmin={isAdmin} canEditAvatar={role !== 'guest'} avatar={avatar} photos={photos} />
      )}
      {storiesAvailable && <StorySection {...props} isAdmin={isAdmin} stories={stories} />}
    </>
  );
}

function PhotoSection({
  member,
  isAdmin,
  canEditAvatar,
  avatar,
  photos,
  onUploadAvatar,
  onRemoveAvatar,
  onXoaAnh,
  onAddPhotos,
  onUpdateCaption,
  onDeleteMedia,
  showToast,
}: Props & { isAdmin: boolean; canEditAvatar: boolean; avatar?: MemberMedia; photos: MemberMedia[] }) {
  const [busy, setBusy] = useState(false);
  const [caption, setCaption] = useState('');
  const [lightbox, setLightbox] = useState<MemberMedia | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err: any) {
      showToast(err?.message || 'Có lỗi xảy ra, vui lòng thử lại.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h3 className="flex items-center gap-1.5 font-bold text-stone-900 mb-2">
        <Camera className="w-4 h-4" /> Ảnh đại diện &amp; kho ảnh tư liệu
      </h3>

      {avatar && (
        <>
        <div className="mb-3 relative w-32 mx-auto rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-stone-100 p-1.5 shadow-md ring-1 ring-amber-100">
          <button
            type="button"
            onClick={() => setLightbox(avatar)}
            className="block w-full rounded-xl overflow-hidden border border-white cursor-pointer"
            title="Bấm để xem ảnh lớn"
          >
            <img src={avatar.url} alt={member.ho_ten} className="w-full aspect-square object-cover" />
          </button>
          {isChoXoa(avatar) ? (
            <div className="absolute inset-x-0 bottom-0 rounded-b-xl bg-amber-500/95 text-amber-950 text-[11px] font-bold px-1 py-0.5 text-center" data-cho-xoa="true">
              Chờ Admin duyệt xóa
            </div>
          ) : null}
        </div>
        {canEditAvatar && (onXoaAnh || isAdmin) && (!isChoXoa(avatar) || isAdmin) ? (
          <div className="mb-3 flex justify-center">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const ok = window.confirm(
                  isAdmin
                    ? isChoXoa(avatar)
                      ? 'Duyệt xóa ảnh đại diện này?'
                      : 'Xóa ảnh đại diện của người này?'
                    : 'Gửi đề xuất xóa ảnh đại diện? Admin duyệt xong mới tải ảnh mới được. Muốn đổi ảnh thì bấm "Đổi ảnh đại diện", không cần chờ duyệt.',
                );
                if (!ok) return;
                void run(() => (onXoaAnh ? onXoaAnh(avatar) : onRemoveAvatar(member.id)));
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 shadow-sm hover:border-rose-300 hover:bg-rose-100 hover:text-rose-800 cursor-pointer disabled:opacity-50"
              aria-label={isAdmin ? 'Xóa ảnh đại diện' : 'Đề xuất xóa ảnh đại diện'}
              title={isAdmin ? 'Xóa ảnh đại diện' : 'Đề xuất xóa ảnh đại diện (chờ Admin duyệt)'}
              data-nut-xoa-anh="true"
            >
              <Pencil className="h-3.5 w-3.5" /> Gỡ ảnh đại diện
            </button>
          </div>
        ) : null}
        </>
      )}

      {canEditAvatar && (
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void run(() => onUploadAvatar(member.id, file));
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (avatar && isChoXoa(avatar)) {
                showToast(CHO_XOA_THONG_BAO, 'info');
                return;
              }
              avatarInputRef.current?.click();
            }}
            className="px-3 py-1.5 rounded-lg bg-red-800 hover:bg-red-900 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5" /> {avatar ? 'Đổi ảnh đại diện' : 'Tải ảnh đại diện'}
          </button>
        </div>
      )}

      {photos.length === 0 ? (
        <p className="text-stone-500 text-xs">
          Chưa có ảnh tư liệu nào.{isAdmin ? ' Bấm "Thêm ảnh tư liệu" để tải ảnh cũ, ảnh nhà thờ họ, giấy tờ…' : ''}
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((photo) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setLightbox(photo)}
              className="relative rounded-lg overflow-hidden border border-stone-200 aspect-square cursor-pointer group"
              title={photo.caption || 'Xem ảnh lớn'}
            >
              <img src={photo.url} alt={photo.caption || ''} loading="lazy" className="w-full h-full object-cover" />
              {photo.caption && (
                <span className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-[10px] px-1.5 py-0.5 truncate text-left">
                  {photo.caption}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {isAdmin && (
        <div className="mt-3 space-y-2">
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Chú thích cho đợt ảnh sắp tải (vd: Ảnh chụp tại nhà thờ họ, Tết 1998)"
            className="w-full px-3 py-2 border border-stone-300 rounded-lg text-xs"
          />
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (files.length > 0) {
                void run(async () => {
                  await onAddPhotos(member.id, files, caption);
                  setCaption('');
                });
              }
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => photoInputRef.current?.click()}
            className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 hover:bg-stone-50 disabled:opacity-50 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> {busy ? 'Đang tải ảnh…' : 'Thêm ảnh tư liệu (chọn nhiều ảnh)'}
          </button>
        </div>
      )}

      {lightbox && (
        <Lightbox
          photo={lightbox}
          isAdmin={isAdmin}
          busy={busy}
          onClose={() => setLightbox(null)}
          onSaveCaption={(text) =>
            run(async () => {
              await onUpdateCaption(lightbox.id, text);
              setLightbox({ ...lightbox, caption: text });
            })
          }
          onDelete={() =>
            run(async () => {
              await onDeleteMedia(lightbox);
              setLightbox(null);
            })
          }
        />
      )}
    </section>
  );
}

function Lightbox({
  photo,
  isAdmin,
  busy,
  onClose,
  onSaveCaption,
  onDelete,
}: {
  photo: MemberMedia;
  isAdmin: boolean;
  busy: boolean;
  onClose: () => void;
  onSaveCaption: (text: string) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(photo.caption);
  return (
    <div className="fixed inset-0 z-[60] bg-black/85 flex flex-col items-center justify-center p-4" onClick={onClose}>
      <button
        type="button"
        aria-label="Đóng"
        className="absolute top-3 right-3 p-2 rounded-full bg-white/15 hover:bg-white/30 text-white cursor-pointer"
        onClick={onClose}
      >
        <X className="w-5 h-5" />
      </button>
      <img
        src={photo.url}
        alt={photo.caption || ''}
        className="max-w-full max-h-[78vh] rounded-lg object-contain"
        onClick={(e) => e.stopPropagation()}
      />
      <div className="mt-3 w-full max-w-lg text-center" onClick={(e) => e.stopPropagation()}>
        {editing ? (
          <div className="flex gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Chú thích ảnh…"
              className="flex-1 px-3 py-2 rounded-lg text-sm"
              autoFocus
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onSaveCaption(text);
                setEditing(false);
              }}
              className="px-3 py-2 rounded-lg bg-red-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              Lưu
            </button>
          </div>
        ) : (
          <>
            {photo.caption && <p className="text-white text-sm">{photo.caption}</p>}
            {isAdmin && (
              <div className="mt-2 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setText(photo.caption);
                    setEditing(true);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/30 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" /> Sửa chú thích
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm('Xóa ảnh này khỏi kho tư liệu?')) onDelete();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Xóa ảnh
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function StorySection({
  member, isAdmin, stories, onSaveStory, onDeleteStory, onSubmitStoryProposal,
  onCancelStoryProposal, storyProposals = [], requesterName = '', editorName = '', showToast,
}: Props & { isAdmin: boolean }) {
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [speakingStoryId, setSpeakingStoryId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toggleStorySpeech = (story: MemberStory) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      showToast('Thiết bị hoặc trình duyệt chưa hỗ trợ đọc lời kể tự động.', 'info');
      return;
    }
    if (speakingStoryId === story.id) {
      window.speechSynthesis.cancel();
      setSpeakingStoryId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const textToRead = [story.title, story.content].filter(Boolean).join('. ').trim();
    if (!textToRead) return;
    const utterance = new SpeechSynthesisUtterance(textToRead);
    utterance.lang = 'vi-VN';
    utterance.onend = () => setSpeakingStoryId(null);
    utterance.onerror = () => setSpeakingStoryId(null);
    setSpeakingStoryId(story.id);
    window.speechSynthesis.speak(utterance);
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (err: any) { showToast(err?.message || 'Có lỗi xảy ra, vui lòng thử lại.', 'error'); }
    finally { setBusy(false); }
  };
  const ownProposals = storyProposals.filter((p) => p.member_id === member.id && p.requester_name.trim().toLocaleLowerCase('vi') === requesterName.trim().toLocaleLowerCase('vi'));
  // Khóa đúng bài ký ức đã có đề xuất, không khóa các bài khác cùng hồ sơ.
  const hasPendingStoryProposalForStory = (storyId: string) => storyProposals.some(
    (p) => p.member_id === member.id && p.story_id === storyId && p.status === 'PENDING',
  );
  const submit = async (params: { action: 'add' | 'update' | 'delete'; storyId?: string; title?: string; content?: string; audioBlob?: Blob | null; audioUrl?: string }) => {
    if (!onSubmitStoryProposal) throw new Error('Chức năng gửi đề xuất chưa sẵn sàng.');
    const duplicate = params.storyId ? hasPendingStoryProposalForStory(params.storyId) : false;
    if (duplicate) {
      throw new Error('Bài ký ức này đã có đề xuất đang chờ Admin phê duyệt. Vui lòng chờ Admin xử lý trước khi gửi lại. Các bài ký ức khác vẫn có thể đề xuất riêng.');
    }
    const name = requesterName.trim();
    if (!name) throw new Error('Chưa xác định được Người sửa. Vui lòng chọn tên trong mục “Bạn là ai” rồi thử lại.');
    await onSubmitStoryProposal({ memberId: member.id, ...params, requesterName: name, editorName: editorName.trim() });
  };
  return (
    <section>
      <h3 className="flex items-center gap-1.5 font-bold text-stone-900 mb-2"><BookOpen className="w-4 h-4" /> Ký ức &amp; lời kể</h3>
      {stories.length === 0 && editingId !== 'new' && <p className="text-stone-500 text-xs">Chưa có bài kể nào.{isAdmin ? ' Ghi lại chuyện kể, lời dặn dò của người này để con cháu sau này còn nghe được.' : ''}</p>}
      <div className="space-y-3">
        {stories.map((story) => editingId === story.id ? (
          <StoryForm key={story.id} initial={story} preventUnchanged={!isAdmin} busy={busy} onCancel={() => setEditingId(null)}
            onSave={(title, content, audioBlob, removeAudio) => run(async () => {
              if (isAdmin) await onSaveStory({ id: story.id, memberId: member.id, title, content, audioBlob, removeAudio });
              else await submit({ action: 'update', storyId: story.id, title, content, audioBlob, audioUrl: removeAudio ? '' : story.audio_url });
              setEditingId(null);
            })} showToast={showToast} />
        ) : (
          <article key={story.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3">
            <div className="max-h-60 overflow-y-auto touch-pan-y">
              {story.title && <h4 className="font-bold text-stone-900">{story.title}</h4>}
              {story.content && <p className="mt-1 text-stone-700 whitespace-pre-wrap break-words">{story.content}</p>}
              {story.audio_url && <audio controls preload="none" src={story.audio_url} className="mt-2 w-full" />}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {story.content && <button type="button" onClick={() => toggleStorySpeech(story)} className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer ${speakingStoryId === story.id ? 'border-amber-400 bg-amber-50 text-amber-900' : 'border-stone-300 bg-white text-stone-700'}`}>
                {speakingStoryId === story.id ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                {speakingStoryId === story.id ? 'Tắt đọc' : 'Nghe lời kể'}
              </button>}
              {(isAdmin || onSubmitStoryProposal) && <>
              <button type="button" onClick={() => {
                if (!isAdmin && hasPendingStoryProposalForStory(story.id)) {
                  showToast('Bài ký ức này đã có đề xuất đang chờ Admin phê duyệt. Vui lòng chờ Admin xử lý trước khi gửi lại. Các bài ký ức khác vẫn có thể đề xuất riêng.', 'info');
                  return;
                }
                setEditingId(story.id);
              }} className="px-2.5 py-1 rounded-lg border border-stone-300 bg-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"><Pencil className="w-3.5 h-3.5" /> {isAdmin ? 'Sửa' : 'Đề xuất sửa'}</button>
              <button type="button" disabled={busy} onClick={() => {
                if (!isAdmin && hasPendingStoryProposalForStory(story.id)) {
                  showToast('Bài ký ức này đã có đề xuất đang chờ Admin phê duyệt. Vui lòng chờ Admin xử lý trước khi gửi lại. Các bài ký ức khác vẫn có thể đề xuất riêng.', 'info');
                  return;
                }
                if (window.confirm(isAdmin ? 'Xóa bài kể này?' : 'Gửi đề xuất xóa bài kể này? Admin duyệt xong mới xóa.')) {
                  void run(() => isAdmin ? onDeleteStory(story) : submit({ action: 'delete', storyId: story.id }));
                }
              }} className="px-2.5 py-1 rounded-lg border border-rose-300 bg-white text-rose-800 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"><Trash2 className="w-3.5 h-3.5" /> {isAdmin ? 'Xóa' : 'Đề xuất xóa'}</button>
              </>}
            </div>
          </article>
        ))}
      </div>
      {(isAdmin || onSubmitStoryProposal) && (editingId === 'new' ? (
        <div className="mt-3"><StoryForm busy={busy} onCancel={() => setEditingId(null)} onSave={(title, content, audioBlob) => run(async () => {
          if (isAdmin) await onSaveStory({ memberId: member.id, title, content, audioBlob });
          else await submit({ action: 'add', title, content, audioBlob });
          setEditingId(null);
        })} showToast={showToast} /></div>
) : <button type="button" onClick={() => setEditingId('new')} className="mt-3 px-3 py-1.5 rounded-lg bg-red-800 hover:bg-red-900 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"><BookOpen className="w-3.5 h-3.5" /> {isAdmin ? 'Thêm bài ký ức & lời kể' : 'Đề xuất thêm ký ức & lời kể'}</button>)}
      {!isAdmin && ownProposals.length > 0 && <StoryProposalHistory
        proposals={ownProposals}
        busy={busy}
        onCancel={onCancelStoryProposal ? (id) => run(() => onCancelStoryProposal(id)) : undefined}
      />}
    </section>
  );
}

function StoryForm({
  initial,
  preventUnchanged = false,
  busy,
  onCancel,
  onSave,
  showToast,
}: {
  initial?: MemberStory;
  preventUnchanged?: boolean;
  busy: boolean;
  onCancel: () => void;
  onSave: (title: string, content: string, audioBlob: Blob | null, removeAudio: boolean) => void;
  showToast: Props['showToast'];
}) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [content, setContent] = useState(initial?.content ?? '');
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [removeAudio, setRemoveAudio] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSecs, setRecordSecs] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrl = audioBlob ? URL.createObjectURL(audioBlob) : '';

  useEffect(
    () => () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('Trình duyệt này không hỗ trợ ghi âm trực tiếp. Hãy tải file ghi âm lên.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(
        (t) => MediaRecorder.isTypeSupported(t),
      );
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 0) {
          setAudioBlob(blob);
          setRemoveAudio(false);
        }
        setRecording(false);
        if (timerRef.current) window.clearInterval(timerRef.current);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSecs(0);
      timerRef.current = window.setInterval(() => setRecordSecs((s) => s + 1), 1000);
    } catch {
      showToast('Không mở được micro. Hãy cấp quyền micro cho trình duyệt hoặc tải file ghi âm lên.', 'error');
    }
  };

  const stopRecording = () => recorderRef.current?.stop();

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2">
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Tiêu đề bài kể (vd: Chuyện cụ kể về những năm kháng chiến)"
        className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white"
      />
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Nội dung ký ức, lời kể, lời dặn dò con cháu…"
        rows={5}
        className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm bg-white"
      />

      <div className="flex flex-wrap items-center gap-2">
        {recording ? (
          <button
            type="button"
            onClick={stopRecording}
            className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold flex items-center gap-1 cursor-pointer animate-pulse"
          >
            <Square className="w-3.5 h-3.5" /> Dừng ghi ({Math.floor(recordSecs / 60)}:
            {String(recordSecs % 60).padStart(2, '0')})
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void startRecording()}
            className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 hover:bg-stone-50 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5" /> Ghi âm trực tiếp
          </button>
        )}
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) {
              setAudioBlob(file);
              setRemoveAudio(false);
            }
          }}
        />
        <button
          type="button"
          onClick={() => audioInputRef.current?.click()}
          className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 hover:bg-stone-50 text-xs font-bold flex items-center gap-1 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" /> Tải file ghi âm
        </button>
        {initial?.audio_url && !audioBlob && !removeAudio && (
          <button
            type="button"
            onClick={() => setRemoveAudio(true)}
            className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-800 text-xs font-bold cursor-pointer"
          >
            Gỡ ghi âm hiện có
          </button>
        )}
      </div>

      {audioBlob && previewUrl && (
        <div>
          <p className="text-xs text-stone-600 mb-1">Nghe thử bản ghi mới:</p>
          <audio controls src={previewUrl} className="w-full" />
        </div>
      )}
      {initial?.audio_url && !audioBlob && !removeAudio && (
        <div>
          <p className="text-xs text-stone-600 mb-1">Ghi âm hiện có:</p>
          <audio controls preload="none" src={initial.audio_url} className="w-full" />
        </div>
      )}
      {removeAudio && <p className="text-xs text-rose-700">Ghi âm hiện có sẽ bị gỡ khi lưu.</p>}

      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || recording || (!title.trim() && !content.trim() && !audioBlob && !initial?.audio_url)}
          onClick={() => {
            if (
              preventUnchanged &&
              initial &&
              title === (initial.title ?? '') &&
              content === (initial.content ?? '') &&
              !audioBlob &&
              !removeAudio
            ) {
              showToast('Bạn chưa thay đổi nội dung nào. Vui lòng chỉnh sửa thông tin trước khi gửi đề xuất.', 'info');
              return;
            }
            onSave(title, content, audioBlob, removeAudio);
          }}
          className="px-4 py-2 rounded-lg bg-red-800 hover:bg-red-900 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
        >
          {busy ? 'Đang lưu…' : 'Lưu bài kể'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="px-4 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          Hủy
        </button>
      </div>
    </div>
  );
}


function StoryProposalHistory({
  proposals,
  busy,
  onCancel,
}: {
  proposals: MemberStoryProposal[];
  busy: boolean;
  onCancel?: (proposalId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const sorted = [...proposals].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
  const visible = expanded ? sorted : sorted.slice(0, 2);

  return (
    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-amber-900">Lịch sử đề xuất ký ức ({sorted.length})</p>
        {sorted.length > 2 && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
            className="shrink-0 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100"
          >
            {expanded ? 'Thu gọn' : 'Xem tất cả'}
          </button>
        )}
      </div>
      <div className={expanded ? 'mt-1 max-h-40 space-y-0 overflow-y-auto overscroll-contain pr-1' : 'mt-1 space-y-0'}>
        {visible.map((p) => (
          <div key={p.id} className="mt-2 border-t border-amber-200 pt-2 text-xs">
            <p className="font-semibold">{p.action === 'add' ? 'Thêm bài' : p.action === 'update' ? 'Sửa bài' : 'Xóa bài'} · {p.status === 'PENDING' ? 'Đang chờ duyệt' : p.status === 'APPROVED' ? 'Đã duyệt' : p.status === 'REJECTED' ? 'Bị từ chối' : 'Đã hủy'}</p>
            <p className="text-stone-600">{new Date(p.created_at).toLocaleString('vi-VN')} · Người đề xuất: {p.requester_name}</p>
            {p.editor_name?.trim() && <p className="text-stone-600">Người sửa: {p.editor_name}</p>}
            {p.reviewed_by && <p className="text-stone-600">Admin xử lý: {p.reviewed_by}{p.reviewed_at ? ' · ' + new Date(p.reviewed_at).toLocaleString('vi-VN') : ''}</p>}
            {p.review_note && <p className="text-stone-600">Ghi chú: {p.review_note}</p>}
            {p.status === 'PENDING' && onCancel && <button type="button" disabled={busy} onClick={() => onCancel(p.id)} className="mt-1 rounded border border-rose-200 px-2 py-1 text-rose-700 disabled:opacity-50">Hủy đề xuất</button>}
          </div>
        ))}
      </div>
    </div>
  );
}
