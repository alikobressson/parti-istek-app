import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { QRCodeCanvas } from "qrcode.react";
import {
  Disc3,
  PlusCircle,
  LogOut,
  ExternalLink,
  Copy,
  Check,
  Lock,
  Unlock,
  Trash2,
  Pencil,
  X,
  Save,
  Upload,
  Image as ImageIcon,
  ListMusic,
  Music,
  Clock,
  Printer,
  Eraser,
  Play,
  Pause,
  Crown,
  Flame,
  RefreshCw,
  MessageSquare,
  Settings,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import AdminMessagesSection from "../components/AdminMessagesSection";

const COVER_BUCKET = "event-covers";

const DJ_REACTIONS = [
  { key: "kabul_edildi", emoji: "🔥", label: "Kabul", fullLabel: "Kabul Edildi" },
  { key: "sirada", emoji: "⏳", label: "Sırada", fullLabel: "Sırada" },
  { key: "pas_gecildi", emoji: "🚫", label: "Pas", fullLabel: "Pas Geçildi" },
  { key: "calindi", emoji: "✅", label: "Çalındı", fullLabel: "Çalındı" },
];

const REQUEST_FILTERS = [
  { key: "all", label: "Tümü" },
  { key: "pending", label: "Bekleyen" },
  { key: "sirada", label: "Sırada" },
  { key: "calindi", label: "Çalındı" },
];

function slugifyTitle(title) {
  const trMap = {
    ç: "c",
    ğ: "g",
    ı: "i",
    i: "i",
    ö: "o",
    ş: "s",
    ü: "u",
    Ç: "c",
    Ğ: "g",
    İ: "i",
    I: "i",
    Ö: "o",
    Ş: "s",
    Ü: "u",
  };

  const base = title
    .split("")
    .map((ch) => trMap[ch] ?? ch)
    .join("")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "parti"}-${suffix}`;
}

function toDatetimeLocalValue(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  const offsetMs = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

function fromDatetimeLocalValue(localValue) {
  if (!localValue) return null;
  const d = new Date(localValue);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function formatEventStartDisplay(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function uploadCoverFile(file, slug) {
  if (!file) return null;

  if (!file.type.startsWith("image/")) {
    throw new Error("Lütfen geçerli bir görsel dosyası seç.");
  }

  const maxBytes = 5 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error("Görsel boyutu en fazla 5 MB olabilir.");
  }

  const extFromName = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const safeExt = extFromName.replace(/[^a-z0-9]/g, "") || "jpg";
  const filePath = `${slug}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${safeExt}`;

  const { error: uploadErr } = await supabase.storage
    .from(COVER_BUCKET)
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type,
    });

  if (uploadErr) {
    throw new Error("Görsel yüklenemedi. Supabase 'event-covers' bucket ve izinlerini kontrol et.");
  }

  const { data: pubData } = supabase.storage.from(COVER_BUCKET).getPublicUrl(filePath);
  return pubData?.publicUrl || null;
}

function extractMissingColumn(message) {
  if (!message) return null;
  const match = message.match(/Could not find the '([^']+)' column/i);
  return match ? match[1] : null;
}

function getArtworkSrc(item) {
  const raw =
    item?.artwork_url ||
    item?.album_art_url ||
    item?.cover_url ||
    item?.artworkUrl ||
    "";
  return typeof raw === "string" ? raw.trim() : "";
}

function getPreviewSrc(item) {
  const raw = item?.preview_url || item?.previewUrl || "";
  return typeof raw === "string" ? raw.trim() : "";
}

function isTrackPlayed(item) {
  const rawStatus = String(item?.dj_reaction || item?.djReaction || "").trim();
  return Boolean(item?.is_played ?? item?.isPlayed ?? item?.played) || rawStatus === "calindi";
}

function getRequesterBadgeText(item) {
  const name = String(item?.requester_name || "").trim();
  const msg = String(item?.message || "").trim();
  if (name && msg && !name.includes(msg)) {
    return `${name} • "${msg}"`;
  }
  return name || (msg ? `"${msg}"` : "");
}

function hasRequesterNote(item) {
  return Boolean(
    String(item?.requester_name || "").trim() || String(item?.message || "").trim()
  );
}

const TrackArtwork = memo(function TrackArtwork({
  src,
  alt,
  size = 42,
  radius = 8,
  iconSize = 17,
  highlight = false,
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          background: highlight ? "rgba(192,132,252,0.14)" : "rgba(255,255,255,0.06)",
          border: highlight
            ? "1px solid rgba(192,132,252,0.38)"
            : "1px solid rgba(255,255,255,0.08)",
          display: "grid",
          placeItems: "center",
          flexShrink: 0,
          color: highlight ? "#e9d5ff" : "var(--text-secondary)",
        }}
      >
        <Music size={iconSize} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        objectFit: "cover",
        display: "block",
        flexShrink: 0,
        border: highlight
          ? "1px solid rgba(192,132,252,0.45)"
          : "1px solid rgba(255,255,255,0.1)",
        boxShadow: highlight ? "0 6px 18px rgba(0,0,0,0.35)" : "none",
      }}
    />
  );
});

const PreviewButton = memo(function PreviewButton({
  previewUrl,
  isPlaying,
  onToggle,
  size = 32,
  iconSize = 14,
}) {
  if (!previewUrl) return null;

  return (
    <button
      type="button"
      className="dj-btn dj-btn-secondary"
      onClick={(e) => {
        e.stopPropagation();
        onToggle(previewUrl);
      }}
      aria-label={isPlaying ? "Önizlemeyi durdur" : "Önizlemeyi dinle"}
      title={isPlaying ? "Durdur" : "Dinle"}
      style={{
        width: size,
        height: size,
        padding: 0,
        flexShrink: 0,
        display: "grid",
        placeItems: "center",
        borderColor: isPlaying ? "rgba(192,132,252,0.8)" : "rgba(255,255,255,0.16)",
        background: isPlaying ? "rgba(168,85,247,0.22)" : "rgba(255,255,255,0.04)",
        color: isPlaying ? "#f3e8ff" : "var(--text-secondary)",
      }}
    >
      {isPlaying ? <Pause size={iconSize} /> : <Play size={iconSize} />}
    </button>
  );
});

const AdminActionControls = memo(function AdminActionControls({
  item,
  played,
  busy,
  onTogglePlayed,
  onSetReaction,
  onClearNote,
  onRemove,
  large = false,
}) {
  const activeReaction =
    item?.dj_reaction || item?.djReaction || (played ? "calindi" : null);
  const noteExists = hasRequesterNote(item);
  const btnHeight = large ? 28 : 26;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        justifyContent: "space-between",
        gap: 6,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "flex-end",
          flexWrap: "wrap",
          gap: 4,
        }}
      >
        {DJ_REACTIONS.map((rx) => {
          const isSelected = activeReaction === rx.key;
          const isPlayedRx = rx.key === "calindi";
          const isPassedRx = rx.key === "pas_gecildi";

          return (
            <button
              key={rx.key}
              type="button"
              className="dj-btn dj-btn-secondary"
              disabled={busy}
              onClick={() =>
                isPlayedRx ? onTogglePlayed(item) : onSetReaction(item, rx.key)
              }
              aria-label={rx.fullLabel}
              aria-pressed={isSelected}
              title={rx.fullLabel}
              style={{
                height: 24,
                minHeight: 24,
                padding: "0 6px",
                borderRadius: 7,
                fontSize: "0.7rem",
                fontWeight: 700,
                lineHeight: 1,
                display: "inline-flex",
                alignItems: "center",
                gap: 3,
                whiteSpace: "nowrap",
                borderColor: isSelected
                  ? isPlayedRx
                    ? "rgba(52,211,153,0.75)"
                    : isPassedRx
                    ? "rgba(248,113,113,0.75)"
                    : "rgba(192,132,252,0.85)"
                  : "rgba(255,255,255,0.12)",
                background: isSelected
                  ? isPlayedRx
                    ? "rgba(16,185,129,0.22)"
                    : isPassedRx
                    ? "rgba(239,68,68,0.22)"
                    : "rgba(168,85,247,0.26)"
                  : "rgba(255,255,255,0.03)",
                color: isSelected
                  ? isPlayedRx
                    ? "#6ee7b7"
                    : isPassedRx
                    ? "#fca5a5"
                    : "#f3e8ff"
                  : "var(--text-secondary)",
              }}
            >
              <span style={{ fontSize: "0.76rem", lineHeight: 1 }}>{rx.emoji}</span>
              <span>{rx.label}</span>
            </button>
          );
        })}
      </div>

      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: 5,
        }}
      >
        <span
          className="font-mono-num"
          title="Toplam Oy Puanı"
          style={{
            minWidth: 32,
            height: btnHeight,
            padding: "0 7px",
            borderRadius: 8,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 800,
            fontSize: "0.78rem",
            background:
              (item.score ?? 0) > 0
                ? "rgba(192,132,252,0.16)"
                : "rgba(255,255,255,0.05)",
            border:
              (item.score ?? 0) > 0
                ? "1px solid rgba(192,132,252,0.34)"
                : "1px solid rgba(255,255,255,0.1)",
            color: (item.score ?? 0) > 0 ? "#f3e8ff" : "var(--text-secondary)",
          }}
        >
          {item.score ?? 0} oy
        </span>

        {noteExists && (
          <button
            type="button"
            className="dj-btn dj-btn-secondary"
            disabled={busy}
            onClick={() => onClearNote(item)}
            title="İsim ve mesajı sil"
            aria-label="İsim ve mesajı sil"
            style={{
              width: btnHeight,
              height: btnHeight,
              padding: 0,
              color: "#fde68a",
              borderColor: "rgba(245,158,11,0.35)",
              display: "grid",
              placeItems: "center",
            }}
          >
            <Eraser size={13} />
          </button>
        )}

        <button
          type="button"
          className="dj-btn dj-btn-secondary"
          disabled={busy}
          onClick={() => onRemove(item.id, item.track_name)}
          title="Listeden çıkar"
          aria-label="Listeden çıkar"
          style={{
            width: btnHeight,
            height: btnHeight,
            padding: 0,
            color: "#fda4af",
            borderColor: "rgba(244,63,94,0.34)",
            display: "grid",
            placeItems: "center",
          }}
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
});

const AdminStageTrackCard = memo(function AdminStageTrackCard({
  item,
  rank,
  isBusy,
  isPlaying,
  onTogglePreview,
  onTogglePlayed,
  onSetReaction,
  onClearNote,
  onRemove,
}) {
  const isFirst = rank === 1;
  const played = isTrackPlayed(item);
  const artworkSrc = getArtworkSrc(item);
  const previewSrc = getPreviewSrc(item);
  const badgeText = getRequesterBadgeText(item);

  return (
    <div
      style={{
        padding: isFirst ? "10px 12px" : "8px 10px",
        borderRadius: 12,
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        minWidth: 0,
        opacity: played ? 0.78 : 1,
        background: played
          ? "rgba(16,185,129,0.06)"
          : isFirst
          ? "linear-gradient(135deg, rgba(250,204,21,0.14), rgba(168,85,247,0.22))"
          : "rgba(255,255,255,0.045)",
        border: played
          ? "1px solid rgba(52,211,153,0.32)"
          : isFirst
          ? "1px solid rgba(250,204,21,0.52)"
          : "1px solid rgba(192,132,252,0.22)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flex: "1 1 220px",
          minWidth: 0,
        }}
      >
        <div
          className="font-mono-num"
          style={{
            width: isFirst ? 28 : 26,
            height: isFirst ? 28 : 26,
            borderRadius: 8,
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
            fontWeight: 800,
            fontSize: "0.78rem",
            background: isFirst ? "rgba(250,204,21,0.22)" : "rgba(192,132,252,0.16)",
            color: isFirst ? "#fde047" : "#e9d5ff",
            border: isFirst
              ? "1px solid rgba(250,204,21,0.45)"
              : "1px solid rgba(192,132,252,0.28)",
          }}
        >
          {isFirst ? <Crown size={14} /> : `#${rank}`}
        </div>

        <TrackArtwork
          src={artworkSrc}
          alt={item.track_name}
          size={isFirst ? 50 : 44}
          radius={9}
          iconSize={18}
          highlight={!played}
        />

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontWeight: 700,
              fontSize: isFirst ? "0.96rem" : "0.9rem",
              lineHeight: 1.2,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              color: played ? "#d1fae5" : isFirst ? "#fef9c3" : "inherit",
            }}
          >
            {item.track_name}
          </div>

          <div
            style={{
              fontSize: "0.76rem",
              color: "var(--text-secondary)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              marginTop: 2,
            }}
          >
            {item.artist_name}
          </div>

          {badgeText && (
            <div
              style={{
                marginTop: 3,
                display: "inline-block",
                maxWidth: "100%",
                fontSize: "0.7rem",
                color: "#e9d5ff",
                background: "rgba(192,132,252,0.14)",
                border: "1px solid rgba(192,132,252,0.25)",
                borderRadius: 6,
                padding: "1px 6px",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {badgeText}
            </div>
          )}
        </div>

        <PreviewButton
          previewUrl={previewSrc}
          isPlaying={isPlaying}
          onToggle={onTogglePreview}
          size={32}
          iconSize={14}
        />
      </div>

      <AdminActionControls
        item={item}
        played={played}
        busy={isBusy}
        onTogglePlayed={onTogglePlayed}
        onSetReaction={onSetReaction}
        onClearNote={onClearNote}
        onRemove={onRemove}
        large
      />
    </div>
  );
});

const AdminCompactTrackRow = memo(function AdminCompactTrackRow({
  item,
  rank,
  isBusy,
  isPlaying,
  onTogglePreview,
  onTogglePlayed,
  onSetReaction,
  onClearNote,
  onRemove,
}) {
  const played = isTrackPlayed(item);
  const artworkSrc = getArtworkSrc(item);
  const previewSrc = getPreviewSrc(item);
  const badgeText = getRequesterBadgeText(item);

  return (
    <div
      className="dj-card"
      style={{
        padding: "8px 10px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        minWidth: 0,
        opacity: played ? 0.74 : 1,
        borderColor: played ? "rgba(52,211,153,0.28)" : undefined,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flex: "1 1 220px",
          minWidth: 0,
        }}
      >
        <span
          className="font-mono-num"
          style={{
            width: 22,
            textAlign: "center",
            fontSize: "0.74rem",
            color: "var(--text-secondary)",
            flexShrink: 0,
          }}
        >
          #{rank}
        </span>

        <TrackArtwork src={artworkSrc} alt={item.track_name} size={40} radius={8} iconSize={16} />

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontWeight: 600,
              fontSize: "0.88rem",
              lineHeight: 1.2,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              color: played ? "#d1fae5" : "inherit",
            }}
          >
            {item.track_name}
          </div>

          <div
            style={{
              fontSize: "0.74rem",
              color: "var(--text-secondary)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              marginTop: 2,
            }}
          >
            {item.artist_name}
            {badgeText ? ` • ${badgeText}` : ""}
          </div>
        </div>

        <PreviewButton
          previewUrl={previewSrc}
          isPlaying={isPlaying}
          onToggle={onTogglePreview}
          size={30}
          iconSize={13}
        />
      </div>

      <AdminActionControls
        item={item}
        played={played}
        busy={isBusy}
        onTogglePlayed={onTogglePlayed}
        onSetReaction={onSetReaction}
        onClearNote={onClearNote}
        onRemove={onRemove}
      />
    </div>
  );
});

export default function AdminPage() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState("");

  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(false);

  const [selectedEventId, setSelectedEventId] = useState(null);
  const [activeTab, setActiveTab] = useState("requests");
  const [requestFilter, setRequestFilter] = useState("all");

  const [eventRequests, setEventRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [refreshingRequests, setRefreshingRequests] = useState(false);
  const [updatingRequestId, setUpdatingRequestId] = useState(null);
  const [playingPreviewUrl, setPlayingPreviewUrl] = useState("");
  const [unreadNotesCount, setUnreadNotesCount] = useState(0);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startsAtLocal, setStartsAtLocal] = useState("");
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingEvent, setEditingEvent] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editStartsAtLocal, setEditStartsAtLocal] = useState("");
  const [editExistingCoverUrl, setEditExistingCoverUrl] = useState("");
  const [editNewCoverFile, setEditNewCoverFile] = useState(null);
  const [editNewCoverPreview, setEditNewCoverPreview] = useState("");
  const [editRequestsOpen, setEditRequestsOpen] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copiedSlug, setCopiedSlug] = useState("");

  const audioRef = useRef(null);
  const realtimeTimerRef = useRef(null);

  const stopPreviewAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingPreviewUrl("");
  }, []);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      if (realtimeTimerRef.current) {
        clearTimeout(realtimeTimerRef.current);
      }
    };
  }, []);

  const handleTogglePreview = useCallback(
    (previewUrl) => {
      if (!previewUrl) return;
      if (playingPreviewUrl === previewUrl) {
        stopPreviewAudio();
        return;
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(previewUrl);
      audio.onended = () => setPlayingPreviewUrl("");
      audio.onerror = () => setPlayingPreviewUrl("");
      audioRef.current = audio;
      setPlayingPreviewUrl(previewUrl);
      audio.play().catch(() => setPlayingPreviewUrl(""));
    },
    [playingPreviewUrl, stopPreviewAudio]
  );

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session ?? null);
      setAuthLoading(false);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      setAuthLoading(false);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!coverFile) {
      setCoverPreviewUrl("");
      return;
    }
    const objectUrl = URL.createObjectURL(coverFile);
    setCoverPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [coverFile]);

  useEffect(() => {
    if (!editNewCoverFile) {
      setEditNewCoverPreview("");
      return;
    }
    const objectUrl = URL.createObjectURL(editNewCoverFile);
    setEditNewCoverPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [editNewCoverFile]);

  const sortedEvents = useMemo(() => {
    return [...events].sort((a, b) => {
      if (a.is_requests_open !== b.is_requests_open) {
        return a.is_requests_open ? -1 : 1;
      }
      const dateA = new Date(a.created_at || 0).getTime();
      const dateB = new Date(b.created_at || 0).getTime();
      return dateB - dateA;
    });
  }, [events]);

  const selectedEvent = useMemo(
    () => sortedEvents.find((e) => e.id === selectedEventId) || null,
    [sortedEvents, selectedEventId]
  );

  const loadEvents = useCallback(async () => {
    setEventsLoading(true);
    setError("");
    const { data, error: fetchErr } = await supabase
      .from("events")
      .select("*")
      .order("is_requests_open", { ascending: false })
      .order("created_at", { ascending: false });

    if (fetchErr) {
      setError(`Etkinlikler yüklenemedi (${fetchErr.message}).`);
    } else {
      const list = data || [];
      setEvents(list);
      setSelectedEventId((prev) =>
        prev && list.some((e) => e.id === prev) ? prev : list[0]?.id || null
      );
    }
    setEventsLoading(false);
  }, []);

  useEffect(() => {
    if (session) {
      loadEvents();
    } else {
      stopPreviewAudio();
      setEvents([]);
      setSelectedEventId(null);
      setEditingEvent(null);
      setShowCreateModal(false);
      setEventRequests([]);
      setUnreadNotesCount(0);
    }
  }, [session, loadEvents, stopPreviewAudio]);

  const fetchUnreadCount = useCallback(async (eventId) => {
    if (!eventId) {
      setUnreadNotesCount(0);
      return;
    }
    const { count, error: countErr } = await supabase
      .from("event_messages")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .eq("status", "unread");

    if (!countErr && typeof count === "number") {
      setUnreadNotesCount(count);
    }
  }, []);

  const fetchEventRequestsSilent = useCallback(async (eventId) => {
    if (!eventId) return;
    const { data, error: reqErr } = await supabase
      .from("song_requests")
      .select("*")
      .eq("event_id", eventId)
      .order("score", { ascending: false })
      .order("created_at", { ascending: true });

    if (!reqErr && Array.isArray(data)) {
      setEventRequests(data);
    }
  }, []);

  const loadEventRequests = useCallback(async (eventId) => {
    if (!eventId) {
      setEventRequests([]);
      return;
    }
    setLoadingRequests(true);
    setError("");

    const { data, error: reqErr } = await supabase
      .from("song_requests")
      .select("*")
      .eq("event_id", eventId)
      .order("score", { ascending: false })
      .order("created_at", { ascending: true });

    if (reqErr) {
      setError(`İstek şarkılar yüklenemedi (${reqErr.message}).`);
      setEventRequests([]);
    } else {
      setEventRequests(data || []);
    }
    setLoadingRequests(false);
  }, []);

  useEffect(() => {
    if (!selectedEventId) return undefined;
    stopPreviewAudio();
    setRequestFilter("all");
    loadEventRequests(selectedEventId);
    fetchUnreadCount(selectedEventId);

    const scheduleRefresh = () => {
      if (realtimeTimerRef.current) {
        clearTimeout(realtimeTimerRef.current);
      }
      realtimeTimerRef.current = setTimeout(() => {
        fetchEventRequestsSilent(selectedEventId);
      }, 400);
    };

    const reqChannel = supabase
      .channel(`admin-event-requests-${selectedEventId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "song_requests",
          filter: `event_id=eq.${selectedEventId}`,
        },
        scheduleRefresh
      )
      .subscribe();

    const msgChannel = supabase
      .channel(`admin-event-msg-count-${selectedEventId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "event_messages",
          filter: `event_id=eq.${selectedEventId}`,
        },
        () => fetchUnreadCount(selectedEventId)
      )
      .subscribe();

    return () => {
      if (realtimeTimerRef.current) {
        clearTimeout(realtimeTimerRef.current);
      }
      supabase.removeChannel(reqChannel);
      supabase.removeChannel(msgChannel);
    };
  }, [
    selectedEventId,
    stopPreviewAudio,
    loadEventRequests,
    fetchEventRequestsSilent,
    fetchUnreadCount,
  ]);

  async function handleManualRefreshRequests() {
    if (!selectedEventId || refreshingRequests) return;
    setRefreshingRequests(true);
    setError("");
    try {
      await fetchEventRequestsSilent(selectedEventId);
      setNotice("İstek listesi güncellendi.");
    } finally {
      setRefreshingRequests(false);
    }
  }

  const handleTogglePlayed = useCallback(
    async (reqItem) => {
      if (!reqItem?.id || updatingRequestId) return;
      setError("");
      setNotice("");
      setUpdatingRequestId(reqItem.id);

      const nextPlayed = !isTrackPlayed(reqItem);
      const nextReaction = nextPlayed ? "calindi" : null;
      let payload = {
        is_played: nextPlayed,
        dj_reaction: nextReaction,
        dj_comment: nextPlayed ? "Çalındı" : null,
      };

      try {
        let updatedRow = { ...reqItem, is_played: nextPlayed, dj_reaction: nextReaction };

        for (let attempt = 0; attempt < 4; attempt += 1) {
          const { data, error: updErr } = await supabase
            .from("song_requests")
            .update(payload)
            .eq("id", reqItem.id)
            .select("*")
            .single();

          if (!updErr) {
            updatedRow = data || updatedRow;
            break;
          }

          const missingCol = extractMissingColumn(updErr.message);
          if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
            const nextPayload = { ...payload };
            delete nextPayload[missingCol];
            payload = nextPayload;
            continue;
          }

          throw updErr;
        }

        setEventRequests((prev) =>
          prev.map((item) =>
            item.id === reqItem.id
              ? { ...item, ...updatedRow, is_played: nextPlayed, dj_reaction: nextReaction }
              : item
          )
        );
      } catch (err) {
        setError(`Çalındı durumu güncellenemedi${err?.message ? ` (${err.message})` : ""}.`);
      } finally {
        setUpdatingRequestId(null);
      }
    },
    [updatingRequestId]
  );

  const handleSetDjReaction = useCallback(
    async (reqItem, reactionKey) => {
      if (!reqItem || updatingRequestId) return;
      setError("");
      setUpdatingRequestId(reqItem.id);

      const currentReaction =
        reqItem.dj_reaction || reqItem.djReaction || (isTrackPlayed(reqItem) ? "calindi" : null);
      const nextReaction = currentReaction === reactionKey ? null : reactionKey;
      const nextPlayed = nextReaction === "calindi";

      let payload = {
        dj_reaction: nextReaction,
        dj_comment: nextReaction
          ? DJ_REACTIONS.find((r) => r.key === nextReaction)?.fullLabel || null
          : null,
        is_played: nextPlayed,
      };

      try {
        let updatedRow = { ...reqItem, dj_reaction: nextReaction, is_played: nextPlayed };

        for (let attempt = 0; attempt < 4; attempt += 1) {
          const { data, error: updErr } = await supabase
            .from("song_requests")
            .update(payload)
            .eq("id", reqItem.id)
            .select("*")
            .single();

          if (!updErr) {
            updatedRow = data || updatedRow;
            break;
          }

          const missingCol = extractMissingColumn(updErr.message);
          if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
            const nextPayload = { ...payload };
            delete nextPayload[missingCol];
            payload = nextPayload;
            continue;
          }

          throw updErr;
        }

        setEventRequests((prev) =>
          prev.map((item) =>
            item.id === reqItem.id
              ? { ...item, ...updatedRow, dj_reaction: nextReaction, is_played: nextPlayed }
              : item
          )
        );
      } catch (err) {
        setError(
          `DJ statüsü kaydedilemedi${err?.message ? ` (${err.message})` : ""}.`
        );
      } finally {
        setUpdatingRequestId(null);
      }
    },
    [updatingRequestId]
  );

  const handleClearRequesterNote = useCallback(
    async (reqItem) => {
      if (!reqItem?.id || updatingRequestId) return;
      setError("");
      setNotice("");
      setUpdatingRequestId(reqItem.id);

      try {
        const { data, error: updErr } = await supabase
          .from("song_requests")
          .update({ requester_name: null, message: null })
          .eq("id", reqItem.id)
          .select("*")
          .single();

        if (updErr) throw updErr;

        setEventRequests((prev) =>
          prev.map((item) =>
            item.id === reqItem.id
              ? { ...item, ...(data || {}), requester_name: null, message: null }
              : item
          )
        );
        setNotice(`"${reqItem.track_name}" şarkısındaki isim ve mesaj silindi.`);
      } catch (err) {
        setError(`İsim ve mesaj silinemedi${err?.message ? ` (${err.message})` : ""}.`);
      } finally {
        setUpdatingRequestId(null);
      }
    },
    [updatingRequestId]
  );

  const handleRemoveSongRequest = useCallback(
    async (requestId, trackName) => {
      if (!requestId || updatingRequestId) return;
      setError("");
      setNotice("");
      setUpdatingRequestId(requestId);

      const { error: delErr } = await supabase
        .from("song_requests")
        .delete()
        .eq("id", requestId);

      setUpdatingRequestId(null);

      if (delErr) {
        setError(`"${trackName}" listeden çıkarılamadı.`);
        return;
      }

      setEventRequests((prev) => prev.filter((item) => item.id !== requestId));
      setNotice(`"${trackName}" istek listesinden çıkarıldı.`);
    },
    [updatingRequestId]
  );

  const filteredRequests = useMemo(() => {
    const sorted = [...eventRequests].sort((a, b) => {
      const scoreDiff = (b.score ?? 0) - (a.score ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
    });

    if (requestFilter === "all") return sorted;
    if (requestFilter === "calindi") return sorted.filter((r) => isTrackPlayed(r));
    if (requestFilter === "sirada") {
      return sorted.filter(
        (r) => String(r.dj_reaction || r.djReaction || "") === "sirada"
      );
    }
    return sorted.filter((r) => {
      const rx = String(r.dj_reaction || r.djReaction || "");
      return !isTrackPlayed(r) && rx !== "sirada" && rx !== "pas_gecildi";
    });
  }, [eventRequests, requestFilter]);

  const topFiveRequests = useMemo(
    () => (requestFilter === "all" ? filteredRequests.slice(0, 5) : []),
    [filteredRequests, requestFilter]
  );
  const remainingRequests = useMemo(
    () => (requestFilter === "all" ? filteredRequests.slice(5) : filteredRequests),
    [filteredRequests, requestFilter]
  );

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError("");
    setAuthSubmitting(true);

    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInErr) {
      setAuthError("Giriş başarısız. E-posta veya şifreyi kontrol et.");
    } else {
      setPassword("");
    }
    setAuthSubmitting(false);
  }

  async function handleLogout() {
    stopPreviewAudio();
    setError("");
    setNotice("");
    await supabase.auth.signOut();
  }

  async function handleCreateEvent(e) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Etkinlik adı zorunlu.");
      return;
    }

    setCreating(true);
    setError("");
    setNotice("");

    const slug = slugifyTitle(title.trim());

    try {
      let uploadedCoverUrl = null;
      if (coverFile) {
        uploadedCoverUrl = await uploadCoverFile(coverFile, slug);
      }

      const { data, error: insErr } = await supabase
        .from("events")
        .insert({
          title: title.trim(),
          description: description.trim() || null,
          starts_at: fromDatetimeLocalValue(startsAtLocal),
          cover_image_url: uploadedCoverUrl,
          slug,
          is_requests_open: true,
        })
        .select()
        .single();

      setCreating(false);

      if (insErr) {
        setError("Etkinlik oluşturulamadı. Yetki veya bağlantı ayarını kontrol et.");
        return;
      }

      setTitle("");
      setDescription("");
      setStartsAtLocal("");
      setCoverFile(null);
      setShowCreateModal(false);
      setNotice("Yeni etkinlik oluşturuldu.");

      if (data) {
        setEvents((prev) => [data, ...prev]);
        setSelectedEventId(data.id);
        setActiveTab("requests");
      } else {
        await loadEvents();
      }
    } catch (uploadErr) {
      setCreating(false);
      setError(uploadErr.message || "Görsel yüklenirken hata oluştu.");
    }
  }

  function openEditModal(ev) {
    setError("");
    setNotice("");
    setEditingEvent(ev);
    setEditTitle(ev.title || "");
    setEditDescription(ev.description || "");
    setEditStartsAtLocal(toDatetimeLocalValue(ev.starts_at));
    setEditExistingCoverUrl(ev.cover_image_url || "");
    setEditNewCoverFile(null);
    setEditRequestsOpen(Boolean(ev.is_requests_open));
  }

  async function handleSaveEventEdit(e) {
    e.preventDefault();
    if (!editingEvent) return;
    if (!editTitle.trim()) {
      setError("Etkinlik adı zorunlu.");
      return;
    }

    setSavingEdit(true);
    setError("");
    setNotice("");

    try {
      let finalCoverUrl = editExistingCoverUrl.trim() || null;
      if (editNewCoverFile) {
        finalCoverUrl = await uploadCoverFile(editNewCoverFile, editingEvent.slug);
      }

      const updates = {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
        starts_at: fromDatetimeLocalValue(editStartsAtLocal),
        cover_image_url: finalCoverUrl,
        is_requests_open: editRequestsOpen,
      };

      const { data, error: updErr } = await supabase
        .from("events")
        .update(updates)
        .eq("id", editingEvent.id)
        .select()
        .single();

      setSavingEdit(false);

      if (updErr) {
        setError("Etkinlik bilgileri güncellenemedi.");
        return;
      }

      const updatedRow = data ? data : { ...editingEvent, ...updates };
      setEvents((prev) =>
        prev.map((item) => (item.id === editingEvent.id ? updatedRow : item))
      );
      setEditingEvent(null);
      setEditNewCoverFile(null);
      setNotice("Etkinlik bilgileri güncellendi.");
    } catch (err) {
      setSavingEdit(false);
      setError(err.message || "Güncelleme sırasında hata oluştu.");
    }
  }

  async function handleToggleRequests(ev) {
    setError("");
    setNotice("");
    const nextState = !ev.is_requests_open;

    const { error: updErr } = await supabase
      .from("events")
      .update({ is_requests_open: nextState })
      .eq("id", ev.id);

    if (updErr) {
      setError("İstek durumu güncellenemedi.");
      return;
    }

    setEvents((prev) =>
      prev.map((item) =>
        item.id === ev.id ? { ...item, is_requests_open: nextState } : item
      )
    );
  }

  async function handleDeleteEvent(evId) {
    setError("");
    setNotice("");

    const { error: delErr } = await supabase.from("events").delete().eq("id", evId);

    if (delErr) {
      setError("Etkinlik silinemedi.");
      return;
    }

    const remaining = events.filter((item) => item.id !== evId);
    setEvents(remaining);
    if (editingEvent?.id === evId) {
      setEditingEvent(null);
    }
    if (selectedEventId === evId) {
      stopPreviewAudio();
      setSelectedEventId(remaining[0]?.id || null);
      setEventRequests([]);
    }
    setNotice("Etkinlik silindi.");
  }

  async function handleCopyLink(slug) {
    const shareUrl = `${window.location.origin}/e/${slug}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(""), 1800);
    } catch {
      setNotice(`Bağlantı: ${shareUrl}`);
    }
  }

  if (authLoading) {
    return (
      <div className="page-shell">
        <p style={{ color: "var(--text-secondary)", textAlign: "center", paddingTop: 48 }}>
          Oturum kontrol ediliyor...
        </p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="page-shell" style={{ display: "grid", placeItems: "center", minHeight: "80vh" }}>
        <section className="dj-card" style={{ width: "100%", maxWidth: 420, padding: 28 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <Disc3 size={24} color="#c084fc" />
            <h1 style={{ margin: 0, fontSize: "1.35rem" }}>DJ Paneli Giriş</h1>
          </div>
          <p style={{ margin: "0 0 20px", color: "var(--text-secondary)", fontSize: "0.9rem" }}>
            Parti etkinliklerini ve şarkı isteklerini yönetmek için giriş yap.
          </p>

          <form onSubmit={handleLogin} style={{ display: "grid", gap: 14 }}>
            <div>
              <label style={{ display: "block", marginBottom: 6, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                E-posta
              </label>
              <input
                className="dj-input"
                type="email"
                required
                autoComplete="email"
                placeholder="dj@ornek.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label style={{ display: "block", marginBottom: 6, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                Şifre
              </label>
              <input
                className="dj-input"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {authError && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: "rgba(244, 63, 94, 0.14)",
                  border: "1px solid rgba(244, 63, 94, 0.4)",
                  color: "#fda4af",
                  fontSize: "0.85rem",
                }}
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              className="dj-btn dj-btn-primary"
              disabled={authSubmitting}
              style={{ padding: "11px 16px", marginTop: 4 }}
            >
              {authSubmitting ? "Giriş yapılıyor..." : "Giriş Yap"}
            </button>
          </form>
        </section>
      </div>
    );
  }

  const publicPath = selectedEvent ? `/e/${selectedEvent.slug}` : "";
  const posterPath = selectedEvent ? `/e/${selectedEvent.slug}/afis` : "";
  const fullPublicUrl = selectedEvent ? `${window.location.origin}${publicPath}` : "";

  return (
    <div className="page-shell" style={{ maxWidth: 1180, margin: "0 auto", padding: "18px 16px 48px" }}>
      <style>{`
        @keyframes spinRefresh {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .refresh-spin {
          animation: spinRefresh 0.75s linear infinite;
        }
        .admin-layout {
          display: grid;
          grid-template-columns: 300px minmax(0, 1fr);
          gap: 16px;
          align-items: start;
        }
        @media (max-width: 860px) {
          .admin-layout {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <header
        className="dj-card"
        style={{
          padding: "14px 18px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Disc3 size={22} color="#c084fc" />
          <div>
            <h1 style={{ margin: 0, fontSize: "1.12rem" }}>DJ Etkinlik Yönetimi</h1>
            <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
              {session.user?.email}
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            className="dj-btn dj-btn-primary"
            onClick={() => {
              setError("");
              setNotice("");
              setShowCreateModal(true);
            }}
            style={{
              padding: "8px 12px",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: "0.84rem",
            }}
          >
            <PlusCircle size={15} />
            Yeni Etkinlik
          </button>

          <button
            type="button"
            className="dj-btn dj-btn-secondary"
            onClick={handleLogout}
            style={{
              padding: "8px 11px",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: "0.84rem",
            }}
          >
            <LogOut size={15} />
            Çıkış
          </button>
        </div>
      </header>

      {error && (
        <div
          className="dj-card"
          style={{
            padding: "10px 14px",
            marginBottom: 12,
            borderColor: "rgba(244, 63, 94, 0.45)",
            color: "#fda4af",
            fontSize: "0.85rem",
          }}
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          className="dj-card"
          style={{
            padding: "10px 14px",
            marginBottom: 12,
            borderColor: "rgba(16, 185, 129, 0.45)",
            color: "#6ee7b7",
            fontSize: "0.85rem",
          }}
        >
          {notice}
        </div>
      )}

      <div className="admin-layout">
        {/* Sol Panel: Kompakt Etkinlik Listesi */}
        <aside className="dj-card" style={{ padding: 12, display: "grid", gap: 8 }}>
          <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-secondary)", padding: "2px 4px" }}>
            ETKİNLİKLER ({sortedEvents.length})
          </div>

          {eventsLoading ? (
            <div style={{ padding: 12, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
              Yükleniyor...
            </div>
          ) : sortedEvents.length === 0 ? (
            <div style={{ padding: 12, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
              Henüz etkinlik yok.
            </div>
          ) : (
            sortedEvents.map((ev) => {
              const isActive = ev.id === selectedEventId;
              const startShort = formatEventStartDisplay(ev.starts_at);
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedEventId(ev.id)}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "9px 10px",
                    borderRadius: 10,
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    cursor: "pointer",
                    border: isActive
                      ? "1px solid rgba(192,132,252,0.75)"
                      : "1px solid rgba(255,255,255,0.08)",
                    background: isActive
                      ? "rgba(168,85,247,0.18)"
                      : "rgba(255,255,255,0.02)",
                    color: "inherit",
                  }}
                >
                  {ev.cover_image_url ? (
                    <img
                      src={ev.cover_image_url}
                      alt={ev.title}
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 8,
                        objectFit: "cover",
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 8,
                        background: "rgba(255,255,255,0.06)",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                        color: "var(--text-secondary)",
                      }}
                    >
                      <ImageIcon size={16} />
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: "0.86rem",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {ev.title}
                    </div>
                    <div
                      style={{
                        marginTop: 2,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: "0.7rem",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: 999,
                          background: ev.is_requests_open ? "#34d399" : "#fbbf24",
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {startShort || (ev.is_requests_open ? "İstekler Açık" : "Kapalı")}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </aside>

        {/* Sağ Panel: Seçili Etkinlik Çalışma Alanı */}
        <main style={{ minWidth: 0, display: "grid", gap: 14 }}>
          {!selectedEvent ? (
            <div className="dj-card" style={{ padding: 28, textAlign: "center", color: "var(--text-secondary)" }}>
              Soldan bir etkinlik seç veya <strong>Yeni Etkinlik</strong> oluştur.
            </div>
          ) : (
            <section className="dj-card" style={{ padding: 16, display: "grid", gap: 14 }}>
              {/* Seçili Etkinlik Üst Özeti */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                  {selectedEvent.cover_image_url ? (
                    <img
                      src={selectedEvent.cover_image_url}
                      alt={selectedEvent.title}
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 10,
                        objectFit: "cover",
                        flexShrink: 0,
                      }}
                    />
                  ) : null}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{selectedEvent.title}</h2>
                      <span
                        style={{
                          fontSize: "0.7rem",
                          padding: "2px 8px",
                          borderRadius: 999,
                          background: selectedEvent.is_requests_open
                            ? "rgba(16, 185, 129, 0.15)"
                            : "rgba(245, 158, 11, 0.15)",
                          color: selectedEvent.is_requests_open ? "#6ee7b7" : "#fcd34d",
                          border: selectedEvent.is_requests_open
                            ? "1px solid rgba(16, 185, 129, 0.35)"
                            : "1px solid rgba(245, 158, 11, 0.35)",
                        }}
                      >
                        {selectedEvent.is_requests_open ? "İstekler Açık" : "İstekler Kapalı"}
                      </span>
                    </div>
                    {selectedEvent.starts_at && (
                      <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)", marginTop: 3, display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Clock size={12} />
                        {formatEventStartDisplay(selectedEvent.starts_at)}
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  <Link
                    to={publicPath}
                    className="dj-btn dj-btn-secondary"
                    style={{ padding: "6px 10px", fontSize: "0.78rem", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 5 }}
                  >
                    <ExternalLink size={13} />
                    İstek Sayfası
                  </Link>
                  <button
                    type="button"
                    className="dj-btn dj-btn-secondary"
                    onClick={() => handleCopyLink(selectedEvent.slug)}
                    style={{ padding: "6px 10px", fontSize: "0.78rem", display: "inline-flex", alignItems: "center", gap: 5 }}
                  >
                    {copiedSlug === selectedEvent.slug ? <Check size={13} color="#6ee7b7" /> : <Copy size={13} />}
                    {copiedSlug === selectedEvent.slug ? "Kopyalandı" : "Link"}
                  </button>
                </div>
              </div>

              {/* Sekme Çubuğu */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 6,
                  borderBottom: "1px solid rgba(255,255,255,0.08)",
                  paddingBottom: 10,
                }}
              >
                <button
                  type="button"
                  className="dj-btn dj-btn-secondary"
                  onClick={() => setActiveTab("requests")}
                  style={{
                    padding: "7px 12px",
                    fontSize: "0.82rem",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    borderColor: activeTab === "requests" ? "rgba(192,132,252,0.85)" : undefined,
                    background: activeTab === "requests" ? "rgba(168,85,247,0.24)" : undefined,
                    color: activeTab === "requests" ? "#f3e8ff" : undefined,
                  }}
                >
                  <ListMusic size={14} />
                  İstekler ({eventRequests.length})
                </button>

                <button
                  type="button"
                  className="dj-btn dj-btn-secondary"
                  onClick={() => setActiveTab("notes")}
                  style={{
                    padding: "7px 12px",
                    fontSize: "0.82rem",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    borderColor: activeTab === "notes" ? "rgba(192,132,252,0.85)" : undefined,
                    background: activeTab === "notes" ? "rgba(168,85,247,0.24)" : undefined,
                    color: activeTab === "notes" ? "#f3e8ff" : undefined,
                  }}
                >
                  <MessageSquare size={14} />
                  DJ Notları
                  {unreadNotesCount > 0 && (
                    <span
                      style={{
                        minWidth: 18,
                        height: 18,
                        padding: "0 5px",
                        borderRadius: 999,
                        background: "#f43f5e",
                        color: "#fff",
                        fontSize: "0.68rem",
                        fontWeight: 800,
                        display: "inline-grid",
                        placeItems: "center",
                      }}
                    >
                      {unreadNotesCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  className="dj-btn dj-btn-secondary"
                  onClick={() => setActiveTab("settings")}
                  style={{
                    padding: "7px 12px",
                    fontSize: "0.82rem",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    borderColor: activeTab === "settings" ? "rgba(192,132,252,0.85)" : undefined,
                    background: activeTab === "settings" ? "rgba(168,85,247,0.24)" : undefined,
                    color: activeTab === "settings" ? "#f3e8ff" : undefined,
                  }}
                >
                  <Settings size={14} />
                  Ayarlar & QR
                </button>
              </div>

              {/* Sekme 1: İstekler */}
              {activeTab === "requests" && (
                <div style={{ display: "grid", gap: 12 }}>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {REQUEST_FILTERS.map((f) => (
                        <button
                          key={f.key}
                          type="button"
                          className="dj-btn dj-btn-secondary"
                          onClick={() => setRequestFilter(f.key)}
                          style={{
                            height: 28,
                            padding: "0 10px",
                            fontSize: "0.74rem",
                            borderRadius: 999,
                            borderColor: requestFilter === f.key ? "rgba(192,132,252,0.8)" : undefined,
                            background: requestFilter === f.key ? "rgba(139,92,246,0.26)" : undefined,
                          }}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      onClick={handleManualRefreshRequests}
                      disabled={refreshingRequests}
                      style={{
                        height: 28,
                        padding: "0 9px",
                        fontSize: "0.72rem",
                        fontWeight: 700,
                        borderRadius: 8,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <RefreshCw
                        size={12}
                        className={refreshingRequests ? "refresh-spin" : undefined}
                      />
                      <span>{refreshingRequests ? "Yenileniyor" : "Yenile"}</span>
                    </button>
                  </div>

                  {loadingRequests ? (
                    <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                      İstek şarkılar yükleniyor...
                    </p>
                  ) : filteredRequests.length === 0 ? (
                    <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                      Bu görünümde şarkı isteği bulunmuyor.
                    </p>
                  ) : (
                    <div style={{ display: "grid", gap: 12 }}>
                      {topFiveRequests.length > 0 && (
                        <section
                          className="dj-card"
                          style={{
                            padding: 12,
                            background:
                              "linear-gradient(160deg, rgba(168,85,247,0.16) 0%, rgba(15,23,42,0.88) 55%, rgba(236,72,153,0.1) 100%)",
                            borderColor: "rgba(192,132,252,0.38)",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                            <Flame size={15} color="#f59e0b" />
                            <span className="font-mono-num" style={{ fontSize: "0.75rem", fontWeight: 800, letterSpacing: "0.06em" }}>
                              TOP {topFiveRequests.length}
                            </span>
                          </div>
                          <div style={{ display: "grid", gap: 8 }}>
                            {topFiveRequests.map((item, idx) => {
                              const previewSrc = getPreviewSrc(item);
                              return (
                                <AdminStageTrackCard
                                  key={item.id}
                                  item={item}
                                  rank={idx + 1}
                                  isBusy={updatingRequestId === item.id}
                                  isPlaying={Boolean(previewSrc && playingPreviewUrl === previewSrc)}
                                  onTogglePreview={handleTogglePreview}
                                  onTogglePlayed={handleTogglePlayed}
                                  onSetReaction={handleSetDjReaction}
                                  onClearNote={handleClearRequesterNote}
                                  onRemove={handleRemoveSongRequest}
                                />
                              );
                            })}
                          </div>
                        </section>
                      )}

                      {remainingRequests.length > 0 && (
                        <div style={{ display: "grid", gap: 7 }}>
                          {remainingRequests.map((item, idx) => {
                            const previewSrc = getPreviewSrc(item);
                            const rank = requestFilter === "all" ? idx + 6 : idx + 1;
                            return (
                              <AdminCompactTrackRow
                                key={item.id}
                                item={item}
                                rank={rank}
                                isBusy={updatingRequestId === item.id}
                                isPlaying={Boolean(previewSrc && playingPreviewUrl === previewSrc)}
                                onTogglePreview={handleTogglePreview}
                                onTogglePlayed={handleTogglePlayed}
                                onSetReaction={handleSetDjReaction}
                                onClearNote={handleClearRequesterNote}
                                onRemove={handleRemoveSongRequest}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Sekme 2: DJ Notları */}
              {activeTab === "notes" && (
                <AdminMessagesSection eventId={selectedEvent.id} />
              )}

              {/* Sekme 3: Ayarlar & QR */}
              {activeTab === "settings" && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16, alignItems: "start" }}>
                  <div className="dj-card" style={{ padding: 16, display: "grid", justifyItems: "center", gap: 12 }}>
                    <div style={{ padding: 12, borderRadius: 12, background: "#fff" }}>
                      <QRCodeCanvas value={fullPublicUrl} size={156} />
                    </div>
                    <code style={{ fontSize: "0.78rem", color: "#e9d5ff", wordBreak: "break-all" }}>
                      {publicPath}
                    </code>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
                      <button
                        type="button"
                        className="dj-btn dj-btn-secondary"
                        onClick={() => handleCopyLink(selectedEvent.slug)}
                        style={{ padding: "7px 12px", fontSize: "0.8rem", display: "inline-flex", alignItems: "center", gap: 5 }}
                      >
                        {copiedSlug === selectedEvent.slug ? <Check size={14} color="#6ee7b7" /> : <Copy size={14} />}
                        {copiedSlug === selectedEvent.slug ? "Kopyalandı" : "Linki Kopyala"}
                      </button>
                      <Link
                        to={posterPath}
                        className="dj-btn dj-btn-secondary"
                        style={{ padding: "7px 12px", fontSize: "0.8rem", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 5 }}
                      >
                        <Printer size={14} />
                        Afiş & QR
                      </Link>
                    </div>
                  </div>

                  <div className="dj-card" style={{ padding: 16, display: "grid", gap: 10 }}>
                    {selectedEvent.description && (
                      <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                        {selectedEvent.description}
                      </p>
                    )}

                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      onClick={() => openEditModal(selectedEvent)}
                      style={{ padding: "9px 12px", fontSize: "0.84rem", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}
                    >
                      <Pencil size={14} />
                      Etkinliği Düzenle
                    </button>

                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      onClick={() => handleToggleRequests(selectedEvent)}
                      style={{ padding: "9px 12px", fontSize: "0.84rem", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}
                    >
                      {selectedEvent.is_requests_open ? <Lock size={14} /> : <Unlock size={14} />}
                      {selectedEvent.is_requests_open ? "İstekleri Kapat" : "İstekleri Aç"}
                    </button>

                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      onClick={() => handleDeleteEvent(selectedEvent.id)}
                      style={{
                        padding: "9px 12px",
                        fontSize: "0.84rem",
                        color: "#fda4af",
                        borderColor: "rgba(244, 63, 94, 0.35)",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                      }}
                    >
                      <Trash2 size={14} />
                      Etkinliği Sil
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      {/* Modal: Yeni Etkinlik */}
      {showCreateModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            background: "rgba(0,0,0,0.68)",
            display: "grid",
            placeItems: "center",
            padding: 16,
          }}
        >
          <section className="dj-card" style={{ width: "100%", maxWidth: 520, padding: 20, maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Yeni Parti Etkinliği Oluştur</h2>
              <button
                type="button"
                className="dj-btn dj-btn-secondary"
                onClick={() => {
                  setShowCreateModal(false);
                  setCoverFile(null);
                }}
                style={{ width: 32, height: 32, padding: 0, display: "grid", placeItems: "center" }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateEvent} style={{ display: "grid", gap: 12 }}>
              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  Etkinlik Adı *
                </label>
                <input
                  className="dj-input"
                  type="text"
                  required
                  placeholder="Örn: Cuma Gecesi House Parti"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  Açıklama
                </label>
                <input
                  className="dj-input"
                  type="text"
                  placeholder="Örn: En sevdiğin parçaları oyla"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  Başlangıç Zamanı
                </label>
                <input
                  className="dj-input"
                  type="datetime-local"
                  value={startsAtLocal}
                  onChange={(e) => setStartsAtLocal(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  Kapak Görseli
                </label>
                <label
                  className="dj-btn dj-btn-secondary"
                  style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "10px 12px", fontSize: "0.84rem", cursor: "pointer" }}
                >
                  <Upload size={15} />
                  <span>{coverFile ? coverFile.name : "Görsel Seç"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
                    style={{ display: "none" }}
                  />
                </label>
              </div>

              {coverPreviewUrl && (
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <img src={coverPreviewUrl} alt="Önizleme" style={{ width: 56, height: 56, borderRadius: 10, objectFit: "cover" }} />
                  <button type="button" className="dj-btn dj-btn-secondary" onClick={() => setCoverFile(null)} style={{ padding: "6px 10px", fontSize: "0.78rem" }}>
                    Kaldır
                  </button>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
                <button type="button" className="dj-btn dj-btn-secondary" onClick={() => setShowCreateModal(false)} style={{ padding: "8px 14px" }}>
                  İptal
                </button>
                <button type="submit" className="dj-btn dj-btn-primary" disabled={creating} style={{ padding: "8px 16px" }}>
                  {creating ? "Oluşturuluyor..." : "Kaydet"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Modal: Etkinlik Düzenle */}
      {editingEvent && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            background: "rgba(0,0,0,0.68)",
            display: "grid",
            placeItems: "center",
            padding: 16,
          }}
        >
          <section className="dj-card" style={{ width: "100%", maxWidth: 520, padding: 20, maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Etkinliği Düzenle</h2>
              <button
                type="button"
                className="dj-btn dj-btn-secondary"
                onClick={() => setEditingEvent(null)}
                style={{ width: 32, height: 32, padding: 0, display: "grid", placeItems: "center" }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveEventEdit} style={{ display: "grid", gap: 12 }}>
              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  Etkinlik Adı *
                </label>
                <input
                  className="dj-input"
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  Açıklama
                </label>
                <input
                  className="dj-input"
                  type="text"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  Başlangıç Zamanı
                </label>
                <input
                  className="dj-input"
                  type="datetime-local"
                  value={editStartsAtLocal}
                  onChange={(e) => setEditStartsAtLocal(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  Yeni Kapak Görseli
                </label>
                <label
                  className="dj-btn dj-btn-secondary"
                  style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "10px 12px", fontSize: "0.84rem", cursor: "pointer" }}
                >
                  <Upload size={14} />
                  <span>{editNewCoverFile ? editNewCoverFile.name : "Dosya Seç"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setEditNewCoverFile(e.target.files?.[0] || null)}
                    style={{ display: "none" }}
                  />
                </label>
              </div>

              {(editNewCoverPreview || editExistingCoverUrl) && (
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <img
                    src={editNewCoverPreview || editExistingCoverUrl}
                    alt="Etkinlik kapağı"
                    style={{ width: 56, height: 56, borderRadius: 10, objectFit: "cover" }}
                  />
                  {editExistingCoverUrl && !editNewCoverFile && (
                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      onClick={() => setEditExistingCoverUrl("")}
                      style={{ padding: "6px 10px", fontSize: "0.78rem", color: "#fda4af" }}
                    >
                      Kapağı Kaldır
                    </button>
                  )}
                </div>
              )}

              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.86rem", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={editRequestsOpen}
                  onChange={(e) => setEditRequestsOpen(e.target.checked)}
                />
                İstek alımı açık olsun
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
                <button type="button" className="dj-btn dj-btn-secondary" onClick={() => setEditingEvent(null)} style={{ padding: "8px 12px" }}>
                  Vazgeç
                </button>
                <button type="submit" className="dj-btn dj-btn-primary" disabled={savingEdit} style={{ padding: "8px 14px", display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Save size={14} />
                  {savingEdit ? "Kaydediliyor..." : "Kaydet"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}