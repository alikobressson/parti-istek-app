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
  CheckCircle2,
  Crown,
  Flame,
  RefreshCw,
} from "lucide-react";
import { supabase } from "../lib/supabase";

const COVER_BUCKET = "event-covers";

const DJ_REACTIONS = [
  { key: "kabul_edildi", emoji: "🔥", label: "Kabul Edildi" },
  { key: "sirada", emoji: "⏳", label: "Sırada" },
  { key: "pas_gecildi", emoji: "🚫", label: "Pas Geçildi" },
  { key: "calindi", emoji: "✅", label: "Çalındı" },
];

const DJ_REACTION_EMOJI = {
  kabul_edildi: "🔥",
  sirada: "⏳",
  pas_gecildi: "🚫",
  calindi: "✅",
};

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

function getDjEmoji(item) {
  const key = item?.dj_reaction || item?.djReaction || item?.dj_comment || "";
  if (DJ_REACTION_EMOJI[key]) return DJ_REACTION_EMOJI[key];
  if (Boolean(item?.is_played ?? item?.isPlayed ?? item?.played)) return "✅";
  return null;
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

const PlayedBadge = memo(function PlayedBadge({ compact = false }) {
  return (
    <span
      title="Çalındı"
      aria-label="Çalındı"
      className="font-mono-num"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 3,
        padding: compact ? "1px 6px" : "2px 7px",
        borderRadius: 999,
        fontSize: compact ? "0.65rem" : "0.68rem",
        fontWeight: 700,
        lineHeight: 1.2,
        flexShrink: 0,
        background: "rgba(16,185,129,0.16)",
        border: "1px solid rgba(52,211,153,0.42)",
        color: "#6ee7b7",
      }}
    >
      <CheckCircle2 size={compact ? 11 : 12} strokeWidth={2.5} />
      <span>Çalındı</span>
    </span>
  );
});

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
  const rxWidth = large ? 28 : 26;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        justifyContent: "space-between",
        gap: 8,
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
              aria-label={rx.label}
              aria-pressed={isSelected}
              title={rx.label}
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
                  : "rgba(255,255,255,0.14)",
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
              <span style={{ fontSize: "0.78rem", lineHeight: 1 }}>{rx.emoji}</span>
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
          flexWrap: "wrap",
          gap: 5,
        }}
      >
        <span
          className="font-mono-num"
          title="Toplam Oy Puanı"
          style={{
            minWidth: large ? 34 : 30,
            height: btnHeight,
            padding: "0 7px",
            borderRadius: 8,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 800,
            fontSize: large ? "0.84rem" : "0.78rem",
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
              width: rxWidth,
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
            width: rxWidth,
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
  const djEmoji = getDjEmoji(item);
  const badgeText = getRequesterBadgeText(item);

  return (
    <div
      style={{
        padding: isFirst ? "11px 12px" : "9px 11px",
        borderRadius: 12,
        display: "flex",
        flexWrap: "wrap",
        alignItems: "flex-start",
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
            width: isFirst ? 30 : 26,
            height: isFirst ? 30 : 26,
            borderRadius: 8,
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
            fontWeight: 800,
            fontSize: isFirst ? "0.84rem" : "0.78rem",
            background: isFirst ? "rgba(250,204,21,0.22)" : "rgba(192,132,252,0.16)",
            color: isFirst ? "#fde047" : "#e9d5ff",
            border: isFirst
              ? "1px solid rgba(250,204,21,0.45)"
              : "1px solid rgba(192,132,252,0.28)",
          }}
        >
          {isFirst ? <Crown size={15} /> : `#${rank}`}
        </div>

        <TrackArtwork
          src={artworkSrc}
          alt={item.track_name}
          size={isFirst ? 58 : 50}
          radius={10}
          iconSize={20}
          highlight={!played}
        />

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              minWidth: 0,
            }}
          >
            <span
              style={{
                fontWeight: 700,
                fontSize: isFirst ? "1rem" : "0.94rem",
                lineHeight: 1.25,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                color: played ? "#d1fae5" : isFirst ? "#fef9c3" : "inherit",
              }}
            >
              {item.track_name}
            </span>

            {played && <PlayedBadge />}

            {djEmoji && (
              <span
                title="DJ Statüsü"
                aria-label={`DJ statüsü ${djEmoji}`}
                style={{
                  fontSize: isFirst ? "1.1rem" : "1rem",
                  lineHeight: 1,
                  flexShrink: 0,
                }}
              >
                {djEmoji}
              </span>
            )}
          </div>

          <div
            style={{
              fontSize: isFirst ? "0.82rem" : "0.78rem",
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
                marginTop: 4,
                display: "inline-block",
                maxWidth: "100%",
                fontSize: "0.72rem",
                color: "#e9d5ff",
                background: "rgba(192,132,252,0.14)",
                border: "1px solid rgba(192,132,252,0.25)",
                borderRadius: 6,
                padding: "1px 7px",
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
          size={isFirst ? 36 : 32}
          iconSize={isFirst ? 15 : 14}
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
  const djEmoji = getDjEmoji(item);
  const badgeText = getRequesterBadgeText(item);

  return (
    <div
      className="dj-card"
      style={{
        padding: "8px 10px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "flex-start",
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

        <TrackArtwork src={artworkSrc} alt={item.track_name} size={42} radius={8} iconSize={17} />

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              minWidth: 0,
            }}
          >
            <span
              style={{
                fontWeight: 600,
                fontSize: "0.9rem",
                lineHeight: 1.25,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                color: played ? "#d1fae5" : "inherit",
              }}
            >
              {item.track_name}
            </span>

            {played && <PlayedBadge compact />}

            {djEmoji && (
              <span
                title="DJ Statüsü"
                aria-label={`DJ statüsü ${djEmoji}`}
                style={{
                  fontSize: "0.95rem",
                  lineHeight: 1,
                  flexShrink: 0,
                }}
              >
                {djEmoji}
              </span>
            )}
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
            {badgeText ? ` • ${badgeText}` : ""}
          </div>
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

  const [openRequestsEventId, setOpenRequestsEventId] = useState(null);
  const [eventRequests, setEventRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [refreshingRequests, setRefreshingRequests] = useState(false);
  const [updatingRequestId, setUpdatingRequestId] = useState(null);
  const [playingPreviewUrl, setPlayingPreviewUrl] = useState("");

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startsAtLocal, setStartsAtLocal] = useState("");
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingEventId, setEditingEventId] = useState(null);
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

  async function loadEvents() {
    setEventsLoading(true);
    setError("");
    const { data, error: fetchErr } = await supabase
      .from("events")
      .select("*")
      .order("is_requests_open", { ascending: false })
      .order("created_at", { ascending: false });

    if (fetchErr) {
      setError("Etkinlikler yüklenemedi.");
    } else {
      setEvents(data || []);
    }
    setEventsLoading(false);
  }

  useEffect(() => {
    if (session) {
      loadEvents();
    } else {
      stopPreviewAudio();
      setEvents([]);
      setEditingEventId(null);
      setShowCreateForm(false);
      setOpenRequestsEventId(null);
      setEventRequests([]);
    }
  }, [session, stopPreviewAudio]);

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

  async function loadEventRequests(eventId) {
    setLoadingRequests(true);
    setError("");

    const { data, error: reqErr } = await supabase
      .from("song_requests")
      .select("*")
      .eq("event_id", eventId)
      .order("score", { ascending: false })
      .order("created_at", { ascending: true });

    if (reqErr) {
      setError("İstek şarkılar yüklenemedi.");
      setEventRequests([]);
    } else {
      setEventRequests(data || []);
    }
    setLoadingRequests(false);
  }

  useEffect(() => {
    if (!openRequestsEventId) return;

    const scheduleRefresh = () => {
      if (realtimeTimerRef.current) {
        clearTimeout(realtimeTimerRef.current);
      }
      realtimeTimerRef.current = setTimeout(() => {
        fetchEventRequestsSilent(openRequestsEventId);
      }, 400);
    };

    const channel = supabase
      .channel(`admin-event-requests-${openRequestsEventId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "song_requests",
          filter: `event_id=eq.${openRequestsEventId}`,
        },
        scheduleRefresh
      )
      .subscribe();

    return () => {
      if (realtimeTimerRef.current) {
        clearTimeout(realtimeTimerRef.current);
      }
      supabase.removeChannel(channel);
    };
  }, [openRequestsEventId, fetchEventRequestsSilent]);

  async function handleManualRefreshRequests(eventId) {
    if (!eventId || refreshingRequests) return;
    setRefreshingRequests(true);
    setError("");
    try {
      await fetchEventRequestsSilent(eventId);
      setNotice("İstek listesi güncellendi.");
    } finally {
      setRefreshingRequests(false);
    }
  }

  async function handleToggleEventRequestsPanel(eventId) {
    stopPreviewAudio();
    if (openRequestsEventId === eventId) {
      setOpenRequestsEventId(null);
      setEventRequests([]);
      return;
    }
    setOpenRequestsEventId(eventId);
    await loadEventRequests(eventId);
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
        setNotice(
          nextPlayed
            ? `"${reqItem.track_name}" çalındı olarak işaretlendi.`
            : `"${reqItem.track_name}" çalındı işareti kaldırıldı.`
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
          ? DJ_REACTIONS.find((r) => r.key === nextReaction)?.label || null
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
          `DJ statüsü kaydedilemedi${
            err?.message ? ` (${err.message})` : ""
          }. Gerekirse song_requests tablosuna dj_reaction kolonu ekleyin.`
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

      let payload = {
        requester_name: null,
        message: null,
      };

      try {
        let updatedRow = { ...reqItem, requester_name: null, message: null };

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
              ? { ...item, ...updatedRow, requester_name: null, message: null }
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

  const sortedEventRequests = useMemo(() => {
    return [...eventRequests].sort((a, b) => {
      const scoreDiff = (b.score ?? 0) - (a.score ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
    });
  }, [eventRequests]);

  const topFiveRequests = useMemo(
    () => sortedEventRequests.slice(0, 5),
    [sortedEventRequests]
  );
  const remainingRequests = useMemo(
    () => sortedEventRequests.slice(5),
    [sortedEventRequests]
  );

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

  function handleCreateFileChange(e) {
    const file = e.target.files?.[0] || null;
    setCoverFile(file);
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
      setShowCreateForm(false);
      setNotice("Yeni etkinlik oluşturuldu.");

      if (data) {
        setEvents((prev) => [data, ...prev]);
      } else {
        await loadEvents();
      }
    } catch (uploadErr) {
      setCreating(false);
      setError(uploadErr.message || "Görsel yüklenirken hata oluştu.");
    }
  }

  function startEditingEvent(ev) {
    setError("");
    setNotice("");
    setEditingEventId(ev.id);
    setEditTitle(ev.title || "");
    setEditDescription(ev.description || "");
    setEditStartsAtLocal(toDatetimeLocalValue(ev.starts_at));
    setEditExistingCoverUrl(ev.cover_image_url || "");
    setEditNewCoverFile(null);
    setEditRequestsOpen(Boolean(ev.is_requests_open));
  }

  function cancelEditingEvent() {
    setEditingEventId(null);
    setEditTitle("");
    setEditDescription("");
    setEditStartsAtLocal("");
    setEditExistingCoverUrl("");
    setEditNewCoverFile(null);
  }

  function handleEditFileChange(e) {
    const file = e.target.files?.[0] || null;
    setEditNewCoverFile(file);
  }

  async function handleSaveEventEdit(e, ev) {
    e.preventDefault();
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
        finalCoverUrl = await uploadCoverFile(editNewCoverFile, ev.slug);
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
        .eq("id", ev.id)
        .select()
        .single();

      setSavingEdit(false);

      if (updErr) {
        setError("Etkinlik bilgileri güncellenemedi.");
        return;
      }

      const updatedRow = data ? data : { ...ev, ...updates };
      setEvents((prev) => prev.map((item) => (item.id === ev.id ? updatedRow : item)));
      setEditingEventId(null);
      setEditNewCoverFile(null);
      setNotice("Etkinlik bilgileri ve başlangıç saati güncellendi.");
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
      prev.map((item) => (item.id === ev.id ? { ...item, is_requests_open: nextState } : item))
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

    if (editingEventId === evId) {
      setEditingEventId(null);
    }
    if (openRequestsEventId === evId) {
      stopPreviewAudio();
      setOpenRequestsEventId(null);
      setEventRequests([]);
    }
    setEvents((prev) => prev.filter((item) => item.id !== evId));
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

  return (
    <div className="page-shell" style={{ maxWidth: 820, margin: "0 auto", padding: "20px 16px 48px" }}>
      <style>{`
        @keyframes spinRefresh {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .refresh-spin {
          animation: spinRefresh 0.75s linear infinite;
        }
      `}</style>

      <header
        className="dj-card"
        style={{
          padding: "16px 20px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Disc3 size={24} color="#c084fc" />
          <div>
            <h1 style={{ margin: 0, fontSize: "1.2rem" }}>DJ Etkinlik Yönetimi</h1>
            <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
              {session.user?.email}
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            className="dj-btn dj-btn-primary"
            onClick={() => {
              setError("");
              setNotice("");
              setShowCreateForm((prev) => !prev);
            }}
            style={{
              padding: "9px 14px",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: "0.88rem",
            }}
          >
            <PlusCircle size={16} />
            Yeni Etkinlik
          </button>

          <button
            type="button"
            className="dj-btn dj-btn-secondary"
            onClick={handleLogout}
            style={{
              padding: "9px 12px",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: "0.88rem",
            }}
          >
            <LogOut size={16} />
            Çıkış
          </button>
        </div>
      </header>

      {error && (
        <div
          className="dj-card"
          style={{
            padding: "12px 16px",
            marginBottom: 14,
            borderColor: "rgba(244, 63, 94, 0.45)",
            color: "#fda4af",
            fontSize: "0.88rem",
          }}
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          className="dj-card"
          style={{
            padding: "12px 16px",
            marginBottom: 14,
            borderColor: "rgba(16, 185, 129, 0.45)",
            color: "#6ee7b7",
            fontSize: "0.88rem",
          }}
        >
          {notice}
        </div>
      )}

      {showCreateForm && (
        <section className="dj-card" style={{ padding: 20, marginBottom: 20 }}>
          <h2 style={{ margin: "0 0 14px", fontSize: "1.05rem" }}>Yeni Parti Etkinliği Oluştur</h2>
          <form onSubmit={handleCreateEvent} style={{ display: "grid", gap: 14 }}>
            <div>
              <label style={{ display: "block", marginBottom: 6, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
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
              <label style={{ display: "block", marginBottom: 6, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                Açıklama
              </label>
              <input
                className="dj-input"
                type="text"
                placeholder="Örn: En sevdiğin parçaları oyla, kabin sırasını belirle"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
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
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  Kapak Görseli (Cihazdan Yükle)
                </label>
                <label
                  className="dj-btn dj-btn-secondary"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    padding: "10px 12px",
                    fontSize: "0.85rem",
                    cursor: "pointer",
                  }}
                >
                  <Upload size={15} />
                  <span>{coverFile ? coverFile.name : "Görsel Seç (JPG, PNG, WEBP)"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCreateFileChange}
                    style={{ display: "none" }}
                  />
                </label>
              </div>
            </div>

            {coverPreviewUrl && (
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <img
                  src={coverPreviewUrl}
                  alt="Kapak önizleme"
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 10,
                    objectFit: "cover",
                    border: "1px solid rgba(255,255,255,0.14)",
                  }}
                />
                <button
                  type="button"
                  className="dj-btn dj-btn-secondary"
                  onClick={() => setCoverFile(null)}
                  style={{ padding: "6px 10px", fontSize: "0.8rem" }}
                >
                  Görseli Kaldır
                </button>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="dj-btn dj-btn-secondary"
                onClick={() => {
                  setShowCreateForm(false);
                  setCoverFile(null);
                }}
                style={{ padding: "9px 14px", fontSize: "0.88rem" }}
              >
                İptal
              </button>
              <button
                type="submit"
                className="dj-btn dj-btn-primary"
                disabled={creating}
                style={{ padding: "9px 16px", fontSize: "0.88rem" }}
              >
                {creating ? "Oluşturuluyor..." : "Etkinliği Kaydet"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section style={{ display: "grid", gap: 14 }}>
        {eventsLoading ? (
          <div className="dj-card" style={{ padding: 24, color: "var(--text-secondary)" }}>
            Etkinlikler yükleniyor...
          </div>
        ) : sortedEvents.length === 0 ? (
          <div className="dj-card" style={{ padding: 24, color: "var(--text-secondary)" }}>
            Henüz etkinlik yok. "Yeni Etkinlik" butonu ile ilk partini oluştur.
          </div>
        ) : (
          sortedEvents.map((ev) => {
            const publicPath = `/e/${ev.slug}`;
            const posterPath = `/e/${ev.slug}/afis`;
            const fullPublicUrl = `${window.location.origin}${publicPath}`;
            const isEditing = editingEventId === ev.id;
            const isRequestsOpen = openRequestsEventId === ev.id;
            const startFormatted = formatEventStartDisplay(ev.starts_at);

            return (
              <article key={ev.id} className="dj-card" style={{ padding: 18 }}>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: 16,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 14, flex: "1 1 320px", minWidth: 0 }}>
                    {ev.cover_image_url ? (
                      <img
                        src={ev.cover_image_url}
                        alt={ev.title}
                        style={{
                          width: 68,
                          height: 68,
                          borderRadius: 12,
                          objectFit: "cover",
                          flexShrink: 0,
                          border: "1px solid rgba(255,255,255,0.12)",
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 68,
                          height: 68,
                          borderRadius: 12,
                          background: "rgba(255,255,255,0.05)",
                          border: "1px solid rgba(255,255,255,0.08)",
                          display: "grid",
                          placeItems: "center",
                          flexShrink: 0,
                          color: "var(--text-secondary)",
                        }}
                      >
                        <ImageIcon size={24} />
                      </div>
                    )}

                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{ev.title}</h2>
                        <span
                          style={{
                            fontSize: "0.75rem",
                            padding: "2px 8px",
                            borderRadius: 999,
                            background: ev.is_requests_open
                              ? "rgba(16, 185, 129, 0.15)"
                              : "rgba(245, 158, 11, 0.15)",
                            color: ev.is_requests_open ? "#6ee7b7" : "#fcd34d",
                            border: ev.is_requests_open
                              ? "1px solid rgba(16, 185, 129, 0.35)"
                              : "1px solid rgba(245, 158, 11, 0.35)",
                          }}
                        >
                          {ev.is_requests_open ? "İstekler Açık" : "İstekler Kapalı"}
                        </span>
                      </div>

                      {ev.description && (
                        <p style={{ margin: "6px 0 0", color: "var(--text-secondary)", fontSize: "0.88rem" }}>
                          {ev.description}
                        </p>
                      )}

                      <div
                        style={{
                          marginTop: 8,
                          display: "flex",
                          flexWrap: "wrap",
                          alignItems: "center",
                          gap: 12,
                          fontSize: "0.8rem",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <span>
                          Link: <code style={{ color: "#e9d5ff" }}>{publicPath}</code>
                        </span>
                        {startFormatted && (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#ddd6fe" }}>
                            <Clock size={13} />
                            {startFormatted}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      padding: 10,
                      borderRadius: 12,
                      background: "#ffffff",
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                    }}
                  >
                    <QRCodeCanvas value={fullPublicUrl} size={84} />
                  </div>
                </div>

                <div
                  style={{
                    marginTop: 14,
                    paddingTop: 14,
                    borderTop: "1px solid rgba(255,255,255,0.07)",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      onClick={() => handleToggleEventRequestsPanel(ev.id)}
                      style={{
                        padding: "7px 12px",
                        fontSize: "0.82rem",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        borderColor: isRequestsOpen ? "rgba(192,132,252,0.55)" : undefined,
                        color: isRequestsOpen ? "#f3e8ff" : undefined,
                      }}
                    >
                      <ListMusic size={14} />
                      {isRequestsOpen ? "İstekleri Gizle" : "İstekleri Gör"}
                    </button>

                    <Link
                      to={publicPath}
                      className="dj-btn dj-btn-secondary"
                      style={{
                        padding: "7px 12px",
                        fontSize: "0.82rem",
                        textDecoration: "none",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <ExternalLink size={14} />
                      İstek Sayfası
                    </Link>

                    <Link
                      to={posterPath}
                      className="dj-btn dj-btn-secondary"
                      style={{
                        padding: "7px 12px",
                        fontSize: "0.82rem",
                        textDecoration: "none",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        color: "#f3e8ff",
                        borderColor: "rgba(192,132,252,0.35)",
                      }}
                    >
                      <Printer size={14} />
                      Afiş & QR
                    </Link>

                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      onClick={() => handleCopyLink(ev.slug)}
                      style={{
                        padding: "7px 12px",
                        fontSize: "0.82rem",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      {copiedSlug === ev.slug ? <Check size={14} color="#6ee7b7" /> : <Copy size={14} />}
                      {copiedSlug === ev.slug ? "Kopyalandı" : "Linki Kopyala"}
                    </button>

                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      onClick={() => (isEditing ? cancelEditingEvent() : startEditingEvent(ev))}
                      style={{
                        padding: "7px 12px",
                        fontSize: "0.82rem",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <Pencil size={14} />
                      Düzenle
                    </button>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      onClick={() => handleToggleRequests(ev)}
                      style={{
                        padding: "7px 12px",
                        fontSize: "0.82rem",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      {ev.is_requests_open ? <Lock size={14} /> : <Unlock size={14} />}
                      {ev.is_requests_open ? "İstekleri Kapat" : "İstekleri Aç"}
                    </button>

                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      onClick={() => handleDeleteEvent(ev.id)}
                      style={{
                        padding: "7px 10px",
                        fontSize: "0.82rem",
                        color: "#fda4af",
                        borderColor: "rgba(244, 63, 94, 0.3)",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                      }}
                    >
                      <Trash2 size={14} />
                      Sil
                    </button>
                  </div>
                </div>

                {isRequestsOpen && (
                  <div
                    style={{
                      marginTop: 16,
                      paddingTop: 16,
                      borderTop: "1px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        marginBottom: 10,
                      }}
                    >
                      <h3 style={{ margin: 0, fontSize: "0.96rem" }}>
                        Gelen İstek Şarkılar ({sortedEventRequests.length})
                      </h3>
                    </div>

                    {loadingRequests ? (
                      <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                        İstek şarkılar yükleniyor...
                      </p>
                    ) : sortedEventRequests.length === 0 ? (
                      <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                        Bu etkinlik için henüz şarkı isteği yapılmamış.
                      </p>
                    ) : (
                      <div style={{ display: "grid", gap: 14 }}>
                        <section
                          className="dj-card"
                          style={{
                            padding: "12px 12px 14px",
                            background:
                              "linear-gradient(160deg, rgba(168,85,247,0.16) 0%, rgba(15,23,42,0.88) 55%, rgba(236,72,153,0.1) 100%)",
                            borderColor: "rgba(192,132,252,0.38)",
                            boxShadow: "0 12px 32px rgba(0,0,0,0.35)",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 8,
                              marginBottom: 10,
                              padding: "0 2px",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                              <Flame size={15} color="#f59e0b" />
                              <span
                                className="font-mono-num"
                                style={{
                                  fontSize: "0.75rem",
                                  fontWeight: 800,
                                  letterSpacing: "0.06em",
                                  color: "#f3e8ff",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                TOP {topFiveRequests.length} • CANLI SAHNE
                              </span>
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                              <span
                                className="font-mono-num"
                                style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }}
                              >
                                EN ÇOK OY ALANLAR
                              </span>

                              <button
                                type="button"
                                className="dj-btn dj-btn-secondary"
                                onClick={() => handleManualRefreshRequests(ev.id)}
                                disabled={refreshingRequests}
                                aria-label="Listeyi yenile"
                                title="Listeyi yenile"
                                style={{
                                  height: 26,
                                  padding: "0 8px",
                                  fontSize: "0.7rem",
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
                          </div>

                          <div style={{ display: "grid", gap: 9 }}>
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

                        {remainingRequests.length > 0 && (
                          <section style={{ display: "grid", gap: 8 }}>
                            {remainingRequests.map((item, idx) => {
                              const previewSrc = getPreviewSrc(item);
                              return (
                                <AdminCompactTrackRow
                                  key={item.id}
                                  item={item}
                                  rank={idx + 6}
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
                          </section>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {isEditing && (
                  <form
                    onSubmit={(e) => handleSaveEventEdit(e, ev)}
                    style={{
                      marginTop: 16,
                      paddingTop: 16,
                      borderTop: "1px solid rgba(255,255,255,0.08)",
                      display: "grid",
                      gap: 12,
                    }}
                  >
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

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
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
                          Yeni Kapak Görseli Yükle
                        </label>
                        <label
                          className="dj-btn dj-btn-secondary"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 8,
                            padding: "10px 12px",
                            fontSize: "0.84rem",
                            cursor: "pointer",
                          }}
                        >
                          <Upload size={14} />
                          <span>{editNewCoverFile ? editNewCoverFile.name : "Dosya Seç"}</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleEditFileChange}
                            style={{ display: "none" }}
                          />
                        </label>
                      </div>
                    </div>

                    {(editNewCoverPreview || editExistingCoverUrl) && (
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <img
                          src={editNewCoverPreview || editExistingCoverUrl}
                          alt="Etkinlik kapağı"
                          style={{
                            width: 58,
                            height: 58,
                            borderRadius: 10,
                            objectFit: "cover",
                            border: "1px solid rgba(255,255,255,0.14)",
                          }}
                        />
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          {editNewCoverFile && (
                            <button
                              type="button"
                              className="dj-btn dj-btn-secondary"
                              onClick={() => setEditNewCoverFile(null)}
                              style={{ padding: "6px 10px", fontSize: "0.78rem" }}
                            >
                              Yeni Seçimi İptal Et
                            </button>
                          )}
                          {editExistingCoverUrl && !editNewCoverFile && (
                            <button
                              type="button"
                              className="dj-btn dj-btn-secondary"
                              onClick={() => setEditExistingCoverUrl("")}
                              style={{ padding: "6px 10px", fontSize: "0.78rem", color: "#fda4af" }}
                            >
                              Mevcut Kapağı Kaldır
                            </button>
                          )}
                        </div>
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

                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                      <button
                        type="button"
                        className="dj-btn dj-btn-secondary"
                        onClick={cancelEditingEvent}
                        style={{
                          padding: "8px 12px",
                          fontSize: "0.84rem",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                        }}
                      >
                        <X size={14} />
                        Vazgeç
                      </button>
                      <button
                        type="submit"
                        className="dj-btn dj-btn-primary"
                        disabled={savingEdit}
                        style={{
                          padding: "8px 14px",
                          fontSize: "0.84rem",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                        }}
                      >
                        <Save size={14} />
                        {savingEdit ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}