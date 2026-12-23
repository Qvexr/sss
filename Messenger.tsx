import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Check,
  CheckCheck,
  ImagePlus,
  Link2,
  LogOut,
  Send,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteChatMessage,
  fetchChatAuthStatus,
  loginChat,
  logoutChat,
  markChatRead,
  sendChatMessage,
  setupChatPassword,
  syncChat,
} from './api.ts';
import type {
  ChatAuthStatusResponse,
  ChatMessage,
  ChatPresence,
  ChatUsername,
} from './types.ts';
import { isSafeChatImageUrl } from './urls.ts';
import './Messenger.css';

const EMOJI_LIST = [
  '❤️', '🥺', '😊', '😂', '😭', '✨', '🌙', '☀️',
  '🐱', '🐶', '🌸', '🍓', '🍵', '🎧', '📸', '💌',
  '🫶', '🤗', '😴', '🤍', '🧸', '🌿', '⭐', '🔥',
  '😌', '🥰', '😳', '🙏', '🎉', '🍰', '☁️', '💫',
];

const POLL_INTERVAL_MS = 2500;
const MAX_UPLOAD_DIMENSION = 960;

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function formatDayHeading(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatLastSeen(iso: string | null): string {
  if (!iso) return 'not seen yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'offline';
  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return formatDayHeading(iso);
}

/**
 * Compresses a user-selected image file client-side via Canvas into a safe JPEG data URL
 * so images fit reliably inside Cloudflare D1 rows with zero paid storage services.
 */
function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 440_000 && quality > 0.35) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 475_000) {
          const small = document.createElement('canvas');
          small.width = Math.max(1, Math.round(width * 0.65));
          small.height = Math.max(1, Math.round(height * 0.65));
          const sctx = small.getContext('2d');
          if (sctx) {
            sctx.drawImage(img, 0, 0, small.width, small.height);
            dataUrl = small.toDataURL('image/jpeg', 0.68);
          }
        }
        if (dataUrl.length > 475_000) {
          reject(new Error('Image is still too large after compression. Try a smaller photo.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function AvatarBadge({ username }: { username: ChatUsername }) {
  const isCat = username === 'sugupa';
  const petName = isCat ? 'Arlene' : 'Tiki';
  return (
    <img
      src={
        isCat
          ? '/assets/aistudio/pixel_cat_32945147.png'
          : '/assets/aistudio/pixel_dog_5996eda2.png'
      }
      alt={`${username} (${petName})`}
      title={petName}
      className="pixelated h-9 w-9 shrink-0 object-contain"
    />
  );
}

export default function Messenger() {
  const [auth, setAuth] = useState<ChatAuthStatusResponse | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [selectedUser, setSelectedUser] = useState<ChatUsername>('sugupa');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [partner, setPartner] = useState<ChatPresence | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const [draft, setDraft] = useState('');
  const [pendingImage, setPendingImage] = useState<string>('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [viewerImage, setViewerImage] = useState<string | null>(null);

  const streamEndRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prevMsgCountRef = useRef(0);

  const checkAuth = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const status = await fetchChatAuthStatus();
      setAuth(status);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to check messaging session.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkAuth();
  }, [checkAuth]);

  const runSync = useCallback(async () => {
    try {
      const data = await syncChat();
      setMessages(data.messages);
      setPartner(data.partner);
      setChatError(null);

      // Mark unread incoming messages as read when tab is visible
      const hasUnread = data.messages.some(
        (m) => m.recipient === data.me && !m.readAt && !m.deletedAt
      );
      if (hasUnread && document.visibilityState === 'visible') {
        await markChatRead();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sync messages.';
      if (msg.toLowerCase().includes('sign-in')) {
        void checkAuth();
      } else {
        setChatError(msg);
      }
    }
  }, [checkAuth]);

  useEffect(() => {
    if (!auth?.authenticated) return;
    void runSync();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void runSync();
      }
    }, POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runSync();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [auth?.authenticated, runSync]);

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current) {
      streamEndRef.current?.scrollIntoView({ behavior: prevMsgCountRef.current === 0 ? 'auto' : 'smooth' });
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmittingAuth(true);
    try {
      if (auth?.needsSetup) {
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        await setupChatPassword(selectedUser, password);
      } else {
        await loginChat(selectedUser, password);
      }
      setPassword('');
      setConfirmPassword('');
      prevMsgCountRef.current = 0;
      await checkAuth();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logoutChat();
    } finally {
      setMessages([]);
      setPartner(null);
      setPendingImage('');
      setDraft('');
      prevMsgCountRef.current = 0;
      await checkAuth();
    }
  };

  const handleSend = async (e?: FormEvent) => {
    e?.preventDefault();
    if (sending) return;
    const text = draft.trim();
    const img = pendingImage.trim();
    if (!text && !img) return;

    setSending(true);
    setChatError(null);
    try {
      const res = await sendChatMessage({ body: text, imageUrl: img });
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setDraft('');
      setPendingImage('');
      setImageUrlInput('');
      setShowUrlInput(false);
      setShowEmoji(false);
      void runSync();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setChatError(null);
    try {
      const dataUrl = await compressImageFile(file);
      setPendingImage(dataUrl);
      setShowUrlInput(false);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not attach image.');
    }
  };

  const handleAttachUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    if (!isSafeChatImageUrl(trimmed) || trimmed.startsWith('data:')) {
      setChatError('Enter a valid https:// or http:// image URL.');
      return;
    }
    setPendingImage(trimmed);
    setShowUrlInput(false);
    setImageUrlInput('');
    setChatError(null);
  };

  const handleDeleteConfirm = async () => {
    if (!confirmDeleteId) return;
    const target = confirmDeleteId;
    setConfirmDeleteId(null);
    try {
      await deleteChatMessage(target);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === target
            ? { ...m, body: '', imageUrl: '', deletedAt: new Date().toISOString() }
            : m
        )
      );
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Failed to delete message.');
    }
  };

  const groupedItems = useMemo(() => {
    const items: Array<{ type: 'day'; key: string; label: string } | { type: 'msg'; key: string; message: ChatMessage }> = [];
    let lastDay = '';
    for (const msg of messages) {
      const day = formatDayHeading(msg.createdAt);
      if (day && day !== lastDay) {
        items.push({ type: 'day', key: `day-${msg.id}`, label: day });
        lastDay = day;
      }
      items.push({ type: 'msg', key: msg.id, message: msg });
    }
    return items;
  }, [messages]);

  return (
    <div className="w-full">
      <div className="mb-6 border-b-2 border-[#023e8a] pb-4">
        <p className="messenger-quote text-2xl leading-snug text-[#023e8a] sm:text-3xl">
          &ldquo;a connection, at this point im adding it just because i can&rdquo;
        </p>
        <p className="mt-1.5 text-xs text-[#023e8a]/75">
          private room for sugupa and suguma only
        </p>
      </div>

      {authLoading ? (
        <p className="text-xs text-[#023e8a]/75">checking messaging session...</p>
      ) : !auth?.authenticated ? (
        <div className="messenger-card mx-auto max-w-md p-6">
          <h1 className="text-sm font-bold text-[#023e8a]">
            {auth?.needsSetup ? 'Set shared password' : 'Sign in to private chat'}
          </h1>

          {auth?.needsSetup ? (
            <p className="mt-2 text-xs leading-relaxed text-[#023e8a]/85">
              No <code className="font-mono">MESSAGING_PASSWORD</code> secret is set yet. Choose
              the shared password used by both <strong>sugupa</strong> and{' '}
              <strong>suguma</strong>. It is stored hashed on the server and never sent to the
              browser.
            </p>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-[#023e8a]/85">
              Pick your identity and enter the shared password.
            </p>
          )}

          {authError && (
            <div className="mt-3 border border-[#900] bg-[#fff5f5] p-2.5 text-xs text-[#900]">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {(['sugupa', 'suguma'] as ChatUsername[]).map((acct) => {
                const selected = selectedUser === acct;
                return (
                  <button
                    key={acct}
                    type="button"
                    onClick={() => setSelectedUser(acct)}
                    className={`messenger-account-btn ${selected ? 'is-selected' : ''}`}
                    aria-pressed={selected}
                  >
                    <AvatarBadge username={acct} />
                    <span className="text-xs font-semibold">{acct}</span>
                  </button>
                );
              })}
            </div>

            <div>
              <label htmlFor="chat-password" className="mb-1 block text-xs">
                Shared password
              </label>
              <input
                id="chat-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={auth?.needsSetup ? 'new-password' : 'current-password'}
                required
                className="w-full border-2 border-[#023e8a] bg-[#fff] px-3 py-2 text-xs text-[#023e8a] outline-none focus:bg-[#f2fbfe]"
              />
            </div>

            {auth?.needsSetup && (
              <div>
                <label htmlFor="chat-password-confirm" className="mb-1 block text-xs">
                  Confirm password (min 6 chars)
                </label>
                <input
                  id="chat-password-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                  className="w-full border-2 border-[#023e8a] bg-[#fff] px-3 py-2 text-xs text-[#023e8a] outline-none focus:bg-[#f2fbfe]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submittingAuth}
              className="w-full border-2 border-[#023e8a] bg-[#023e8a] px-4 py-2 text-xs font-semibold text-[#f2fbfe] transition-colors hover:bg-[#00b4d8] hover:text-[#023e8a] disabled:opacity-50"
            >
              {submittingAuth
                ? 'signing in...'
                : auth?.needsSetup
                  ? `save password & enter as ${selectedUser}`
                  : `enter as ${selectedUser}`}
            </button>
          </form>
        </div>
      ) : (
        <div className="messenger-card mx-auto max-w-3xl overflow-hidden">
          {/* Chat Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#023e8a] bg-[#ade8f4]/55 px-4 py-3">
            <div className="flex items-center gap-3">
              <AvatarBadge username={(auth.partner as ChatUsername) || 'suguma'} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[#023e8a]">{auth.partner}</span>
                  <span
                    className={`msg-presence-dot ${partner?.online ? 'is-online' : 'is-offline'}`}
                    aria-hidden="true"
                  />
                  <span className="text-[11px] text-[#023e8a]/80">
                    {partner?.online
                      ? 'online'
                      : `offline, last seen ${formatLastSeen(partner?.lastSeenAt ?? null)}`}
                  </span>
                </div>
                <p className="text-[11px] text-[#023e8a]/70">
                  signed in as <strong>{auth.username}</strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 border border-[#023e8a] bg-[#fff] px-3 py-1.5 text-xs text-[#023e8a] hover:bg-[#023e8a] hover:text-[#f2fbfe]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>

          {chatError && (
            <div className="border-b border-[#900] bg-[#fff5f5] px-4 py-2 text-xs text-[#900]">
              {chatError}
            </div>
          )}

          {/* Message Stream */}
          <div ref={streamRef} className="messenger-stream space-y-3">
            {groupedItems.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-xs text-[#023e8a]/70">
                <p className="messenger-quote text-lg text-[#023e8a]">Quiet in here.</p>
                <p className="mt-1">Send the first note to {auth.partner}.</p>
              </div>
            ) : (
              groupedItems.map((item) => {
                if (item.type === 'day') {
                  return (
                    <div key={item.key} className="my-3 text-center text-[11px] text-[#023e8a]/65">
                      {item.label}
                    </div>
                  );
                }

                const msg = item.message;
                const mine = msg.sender === auth.username;
                const deleted = Boolean(msg.deletedAt);

                return (
                  <div
                    key={item.key}
                    className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                  >
                    <div className="group flex max-w-full items-end gap-2">
                      {mine && !deleted && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(msg.id)}
                          className="mb-1 p-1 text-[#888] opacity-60 transition-opacity hover:text-[#900] hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                          aria-label="Delete message"
                          title="Delete message"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <div
                        className={`msg-bubble ${
                          deleted
                            ? 'msg-bubble-deleted'
                            : mine
                              ? 'msg-bubble-mine'
                              : 'msg-bubble-theirs'
                        }`}
                      >
                        {deleted ? (
                          <span className="text-xs">message deleted</span>
                        ) : (
                          <>
                            {msg.imageUrl && isSafeChatImageUrl(msg.imageUrl) && (
                              <button
                                type="button"
                                onClick={() => setViewerImage(msg.imageUrl)}
                                className="mb-2 block overflow-hidden border border-current/20"
                              >
                                <img
                                  src={msg.imageUrl}
                                  alt="Shared attachment"
                                  referrerPolicy="no-referrer"
                                  className="block max-h-64 max-w-full object-cover"
                                />
                              </button>
                            )}
                            {msg.body && <p className="text-xs leading-relaxed">{msg.body}</p>}
                          </>
                        )}
                      </div>
                    </div>

                    <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[#023e8a]/65 tabular-nums">
                      <span>{formatTime(msg.createdAt)}</span>
                      {mine && !deleted && (
                        <span className="inline-flex items-center gap-0.5">
                          {msg.readAt ? (
                            <>
                              <CheckCheck className="h-3 w-3 text-[#00b4d8]" />
                              <span>read</span>
                            </>
                          ) : (
                            <>
                              <Check className="h-3 w-3 text-[#023e8a]/50" />
                              <span>sent</span>
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={streamEndRef} />
          </div>

          {/* Pending Image Preview */}
          {pendingImage && (
            <div className="flex items-center gap-3 border-t border-[#ade8f4] bg-[#f2fbfe] px-4 py-2">
              <img
                src={pendingImage}
                alt="Pending attachment"
                className="h-14 w-14 border border-[#023e8a] object-cover"
              />
              <span className="flex-1 truncate text-[11px] text-[#023e8a]/80">
                Image ready to send
              </span>
              <button
                type="button"
                onClick={() => setPendingImage('')}
                className="border border-[#023e8a] p-1 text-[#023e8a] hover:bg-[#023e8a] hover:text-[#f2fbfe]"
                aria-label="Remove attached image"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Optional Image URL Bar */}
          {showUrlInput && (
            <div className="flex gap-2 border-t border-[#ade8f4] bg-[#f2fbfe] px-4 py-2">
              <input
                type="url"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="https://example.com/photo.jpg"
                className="flex-1 border border-[#023e8a] bg-[#fff] px-2.5 py-1.5 text-xs text-[#023e8a] outline-none"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAttachUrl();
                  }
                }}
              />
              <button
                type="button"
                onClick={handleAttachUrl}
                className="border border-[#023e8a] bg-[#023e8a] px-3 py-1.5 text-xs text-[#f2fbfe]"
              >
                Attach
              </button>
              <button
                type="button"
                onClick={() => setShowUrlInput(false)}
                className="border border-[#023e8a] bg-[#fff] px-2.5 py-1.5 text-xs text-[#023e8a]"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Emoji Picker Popover */}
          {showEmoji && (
            <div className="border-t border-[#ade8f4] bg-[#fff] px-4 py-2.5">
              <div className="msg-emoji-grid">
                {EMOJI_LIST.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setDraft((prev) => prev + emoji)}
                    className="msg-emoji-btn"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={handleSend}
            className="flex items-end gap-2 border-t-2 border-[#023e8a] bg-[#fff] p-3"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFilePick}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => setShowEmoji((v) => !v)}
              className={`border border-[#023e8a] p-2 ${showEmoji ? 'bg-[#023e8a] text-[#f2fbfe]' : 'bg-[#fff] text-[#023e8a] hover:bg-[#ade8f4]'}`}
              aria-label="Insert emoji"
              title="Emoji"
            >
              <Smile className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="border border-[#023e8a] bg-[#fff] p-2 text-[#023e8a] hover:bg-[#ade8f4]"
              aria-label="Upload image"
              title="Upload image"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowUrlInput((v) => !v)}
              className={`border border-[#023e8a] p-2 ${showUrlInput ? 'bg-[#023e8a] text-[#f2fbfe]' : 'bg-[#fff] text-[#023e8a] hover:bg-[#ade8f4]'}`}
              aria-label="Attach image URL"
              title="Attach image URL"
            >
              <Link2 className="h-4 w-4" />
            </button>
            <textarea
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={`Write to ${auth.partner}...`}
              className="max-h-28 flex-1 resize-none border border-[#023e8a] bg-[#f2fbfe] px-3 py-2 text-xs leading-relaxed text-[#023e8a] outline-none focus:bg-[#fff]"
            />
            <button
              type="submit"
              disabled={sending || (!draft.trim() && !pendingImage)}
              className="inline-flex items-center gap-1.5 border-2 border-[#023e8a] bg-[#00b4d8] px-3.5 py-2 text-xs font-semibold text-[#023e8a] hover:bg-[#023e8a] hover:text-[#f2fbfe] disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#023e8a]/55 p-4">
          <div className="messenger-card w-full max-w-xs p-4 text-xs text-[#023e8a]">
            <p className="font-bold">Delete message?</p>
            <p className="mt-2 text-[#023e8a]/80">This removes the message for both of you.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="border border-[#023e8a] bg-[#fff] px-3 py-1.5 hover:bg-[#ade8f4]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="border border-[#900] bg-[#900] px-3 py-1.5 text-[#fff]"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Image Viewer */}
      {viewerImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#023e8a]/92 p-4"
          onClick={() => setViewerImage(null)}
        >
          <button
            type="button"
            onClick={() => setViewerImage(null)}
            className="absolute top-4 right-4 border border-[#ade8f4] px-3 py-1.5 text-xs text-[#f2fbfe]"
          >
            Close
          </button>
          <img
            src={viewerImage}
            alt="Shared photo"
            className="max-h-[85vh] max-w-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
