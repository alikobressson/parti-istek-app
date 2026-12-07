import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  ArrowUp,
  ArrowDown,
  Music,
  Plus,
  ArrowLeft,
  Crown,
  Flame,
  RefreshCw,
  Play,
  Pause,
  CheckCircle2,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import EventHeader from "../components/EventHeader";

const VOTER_TOKEN_KEY = "parti_istek_voter_token_v1";

const DJ_REACTION_EMOJI = {
  kabul_edildi: "🔥",
  sirada: "⏳",
  pas_gecildi: "🚫",
  calindi: "✅",
  liked: "👍",
  disliked: "👎",
  surprised: "😮",
};

function getVoterToken() {
  try {
    let token = window.localStorage.getItem(VOTER_TOKEN_KEY);
    if (!token) {
      token =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
      window.localStorage.setItem(VOTER_TOKEN_KEY, token);
    }
    return token;
  } catch {
    return "anonymous-session";
  }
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
  return Boolean(item?.is_played ?? item?.isPlayed ?? item?.played);
}

const DJ_REACTION_META = {
  kabul_edildi: { label: "Kabul Edildi", emoji: "🔥" },
  sirada: { label: "Sırada", emoji: "⏳" },
  pas_gecildi: { label: "Pas Geçildi", emoji: "🚫" },
  calindi: { label: "Çalındı", emoji: "✅" },
  liked: { label: "Beğenildi", emoji: "👍" },
  disliked: { label: "Beğenilmedi", emoji: "👎" },
  surprised: { label: "Şaşırtıcı", emoji: "😮" },
};

function getDjReactionInfo(item) {
  const raw = String(item?.dj_reaction || item?.djReaction || item?.dj_comment || "").trim();
  if (!raw) return null;
  if (DJ_REACTION_META[raw]) return DJ_REACTION_META[raw];
  const normalized = raw.toLowerCase().replace(/\s+/g, "_");
  if (DJ_REACTION_META[normalized]) return DJ_REACTION_META[normalized];
  const emoji = DJ_REACTION_EMOJI[raw] || DJ_REACTION_EMOJI[normalized];
  if (emoji) {
    return { label: raw.replace(/_/g, " "), emoji };
  }
  if (["🔥", "⏳", "🚫", "✅", "👍", "👎", "😮"].includes(raw)) {
    return { label: "DJ Tepkisi", emoji: raw };
  }
  return { label: raw, emoji: "🔥" };
}

const DJ_REACTION_SLOT_WIDTH = 76;

const DjReactionBox = memo(function DjReactionBox({ reactionInfo, large = false }) {
  return (
    <div
      style={{
        width: DJ_REACTION_SLOT_WIDTH,
        minWidth: DJ_REACTION_SLOT_WIDTH,
        maxWidth: DJ_REACTION_SLOT_WIDTH,
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {reactionInfo ? (
        <div
          style={{
            width: "100%",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: large ? 5 : 4,
            padding: large ? "7px 6px" : "6px 6px",
            borderRadius: 10,
            background: "rgba(255,255,255,0.03)",
            border: "1px solid rgba(192,132,252,0.22)",
          }}
        >
          <span
            style={{
              maxWidth: "100%",
              overflow: "hidden",
              textOverflow: "ellipsis",
              fontSize: large ? "0.72rem" : "0.68rem",
              fontWeight: 700,
              lineHeight: 1.15,
              padding: large ? "3px 7px" : "2px 6px",
              borderRadius: 6,
              background: "rgba(139,92,246,0.42)",
              border: "1px solid rgba(192,132,252,0.45)",
              color: "#f5f3ff",
              whiteSpace: "nowrap",
            }}
          >
            {reactionInfo.label}
          </span>

          <span
            title={reactionInfo.label}
            aria-label={reactionInfo.label}
            style={{
              fontSize: large ? "1.32rem" : "1.18rem",
              lineHeight: 1.1,
              display: "grid",
              placeItems: "center",
            }}
          >
            {reactionInfo.emoji}
          </span>
        </div>
      ) : null}
    </div>
  );
});

function getRequesterBadgeText(item) {
  const name = String(item?.requester_name || "").trim();
  const msg = String(item?.message || "").trim();
  if (name && msg && !name.includes(msg)) {
    return `${name} • "${msg}"`;
  }
  return name || (msg ? `"${msg}"` : "");
}

function computeNextScore(row, delta) {
  const currentScore = Number(row?.score ?? 0);
  return currentScore + delta;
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

const VoteControls = memo(function VoteControls({ item, myVote, isBusy, onVote, large = false }) {
  const btnWidth = large ? 28 : 26;
  const btnHeight = large ? 20 : 18;
  const iconSize = large ? 13 : 12;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: large ? 6 : 5, flexShrink: 0 }}>
      <span
        className="font-mono-num"
        style={{
          minWidth: large ? 20 : 18,
          textAlign: "right",
          fontWeight: 800,
          fontSize: large ? "1.08rem" : "0.98rem",
          lineHeight: 1,
          color: (item.score ?? 0) > 0 ? "#f3e8ff" : "#93c5fd",
        }}
      >
        {item.score ?? 0}
      </span>

      <div style={{ display: "flex", flexDirection: "column", gap: 2, flexShrink: 0 }}>
        <button
          type="button"
          className="dj-btn dj-btn-secondary"
          style={{
            width: btnWidth,
            height: btnHeight,
            minHeight: 0,
            padding: 0,
            borderRadius: 6,
            display: "grid",
            placeItems: "center",
            borderColor: myVote === 1 ? "rgba(34,197,94,0.85)" : "rgba(34,197,94,0.32)",
            background: myVote === 1 ? "rgba(34,197,94,0.22)" : "rgba(34,197,94,0.07)",
            color: "#4ade80",
          }}
          disabled={isBusy}
          onClick={() => onVote(item.id, 1)}
          aria-label="Yukarı oy"
        >
          <ArrowUp size={iconSize} strokeWidth={2.5} />
        </button>

        <button
          type="button"
          className="dj-btn dj-btn-secondary"
          style={{
            width: btnWidth,
            height: btnHeight,
            minHeight: 0,
            padding: 0,
            borderRadius: 6,
            display: "grid",
            placeItems: "center",
            borderColor: myVote === -1 ? "rgba(239,68,68,0.85)" : "rgba(239,68,68,0.32)",
            background: myVote === -1 ? "rgba(239,68,68,0.22)" : "rgba(239,68,68,0.07)",
            color: "#f87171",
          }}
          disabled={isBusy}
          onClick={() => onVote(item.id, -1)}
          aria-label="Aşağı oy"
        >
          <ArrowDown size={iconSize} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
});

const StageTrackCard = memo(function StageTrackCard({
  item,
  rank,
  myVote,
  isBusy,
  isUpdatingOrder,
  isRankShifted,
  isPlaying,
  onTogglePreview,
  onVote,
}) {
  const isFirst = rank === 1;
  const played = isTrackPlayed(item);
  const artworkSrc = getArtworkSrc(item);
  const previewSrc = getPreviewSrc(item);
  const reactionInfo = getDjReactionInfo(item);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", minWidth: 0 }}>
      <div
        className={isRankShifted ? "rank-shift-flash" : undefined}
        style={{
          flex: "1 1 0%",
          width: 0,
          boxSizing: "border-box",
          padding: isFirst ? "9px 8px" : "8px 8px",
          borderRadius: 14,
          display: "flex",
          alignItems: "center",
          gap: 6,
          minWidth: 0,
          opacity: played ? 0.78 : 1,
          transition: "border-color 0.25s ease, box-shadow 0.25s ease, background 0.25s ease",
          background: played
            ? "rgba(16,185,129,0.06)"
            : isFirst
            ? "linear-gradient(135deg, rgba(250,204,21,0.14), rgba(168,85,247,0.22))"
            : "rgba(255,255,255,0.045)",
          border: isUpdatingOrder
            ? "1px solid rgba(192,132,252,0.68)"
            : played
            ? "1px solid rgba(52,211,153,0.32)"
            : isFirst
            ? "1px solid rgba(250,204,21,0.52)"
            : "1px solid rgba(192,132,252,0.22)",
          boxShadow: isUpdatingOrder ? "0 0 0 1px rgba(168,85,247,0.25)" : undefined,
        }}
      >
        <div
          className="font-mono-num"
          style={{
            width: isFirst ? 24 : 22,
            height: isFirst ? 24 : 22,
            borderRadius: 7,
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
            fontWeight: 800,
            fontSize: "0.72rem",
            background: isFirst ? "rgba(250,204,21,0.22)" : "rgba(192,132,252,0.16)",
            color: isFirst ? "#fde047" : "#e9d5ff",
            border: isFirst
              ? "1px solid rgba(250,204,21,0.45)"
              : "1px solid rgba(192,132,252,0.28)",
          }}
        >
          {isFirst ? <Crown size={13} /> : `#${rank}`}
        </div>

        <TrackArtwork
          src={artworkSrc}
          alt={item.track_name}
          size={isFirst ? 44 : 38}
          radius={8}
          iconSize={16}
          highlight={!played}
        />

        <div
          style={{
            flex: "1 1 auto",
            minWidth: 0,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <div style={{ flex: "1 1 auto", minWidth: 0, overflow: "hidden" }}>
            <div
              style={{
                fontWeight: 700,
                fontSize: isFirst ? "0.92rem" : "0.86rem",
                lineHeight: 1.25,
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
                display: "flex",
                alignItems: "center",
                gap: 4,
                minWidth: 0,
                marginTop: 2,
              }}
            >
              <span
                style={{
                  fontSize: isFirst ? "0.76rem" : "0.72rem",
                  color: "var(--text-secondary)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {item.artist_name}
              </span>

              {isUpdatingOrder && (
                <span
                  className="font-mono-num"
                  style={{
                    fontSize: "0.65rem",
                    fontWeight: 700,
                    color: "#e9d5ff",
                    background: "rgba(168,85,247,0.22)",
                    border: "1px solid rgba(192,132,252,0.42)",
                    borderRadius: 6,
                    padding: "1px 6px",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  Sıralama güncelleniyor...
                </span>
              )}
            </div>
          </div>

          <PreviewButton
            previewUrl={previewSrc}
            isPlaying={isPlaying}
            onToggle={onTogglePreview}
            size={isFirst ? 34 : 30}
            iconSize={isFirst ? 15 : 14}
          />
        </div>

        <VoteControls item={item} myVote={myVote} isBusy={isBusy} onVote={onVote} large />
      </div>

      <DjReactionBox reactionInfo={reactionInfo} large />
    </div>
  );
});

const CompactTrackRow = memo(function CompactTrackRow({
  item,
  rank,
  myVote,
  isBusy,
  isUpdatingOrder,
  isRankShifted,
  isPlaying,
  onTogglePreview,
  onVote,
}) {
  const played = isTrackPlayed(item);
  const artworkSrc = getArtworkSrc(item);
  const previewSrc = getPreviewSrc(item);
  const reactionInfo = getDjReactionInfo(item);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", minWidth: 0 }}>
      <div
        className={isRankShifted ? "dj-card rank-shift-flash" : "dj-card"}
        style={{
          flex: "1 1 0%",
          width: 0,
          boxSizing: "border-box",
          padding: "7px 8px",
          display: "flex",
          alignItems: "center",
          gap: 6,
          minWidth: 0,
          opacity: played ? 0.74 : 1,
          transition: "border-color 0.25s ease, box-shadow 0.25s ease",
          borderColor: isUpdatingOrder
            ? "rgba(192,132,252,0.68)"
            : played
            ? "rgba(52,211,153,0.28)"
            : undefined,
        }}
      >
        <span
          className="font-mono-num"
          style={{
            width: 20,
            textAlign: "center",
            fontSize: "0.7rem",
            color: "var(--text-secondary)",
            flexShrink: 0,
          }}
        >
          #{rank}
        </span>

        <TrackArtwork src={artworkSrc} alt={item.track_name} size={36} radius={8} iconSize={15} />

        <div
          style={{
            flex: "1 1 auto",
            minWidth: 0,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <div style={{ flex: "1 1 auto", minWidth: 0, overflow: "hidden" }}>
            <div
              style={{
                fontWeight: 600,
                fontSize: "0.86rem",
                lineHeight: 1.25,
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
                display: "flex",
                alignItems: "center",
                gap: 4,
                minWidth: 0,
                marginTop: 2,
              }}
            >
              <span
                style={{
                  fontSize: "0.72rem",
                  color: "var(--text-secondary)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {item.artist_name}
              </span>

              {isUpdatingOrder && (
                <span
                  className="font-mono-num"
                  style={{
                    fontSize: "0.63rem",
                    fontWeight: 700,
                    color: "#e9d5ff",
                    background: "rgba(168,85,247,0.22)",
                    border: "1px solid rgba(192,132,252,0.42)",
                    borderRadius: 6,
                    padding: "1px 6px",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  Sıralama güncelleniyor...
                </span>
              )}
            </div>
          </div>

          <PreviewButton
            previewUrl={previewSrc}
            isPlaying={isPlaying}
            onToggle={onTogglePreview}
            size={30}
            iconSize={14}
          />
        </div>

        <VoteControls item={item} myVote={myVote} isBusy={isBusy} onVote={onVote} />
      </div>

      <DjReactionBox reactionInfo={reactionInfo} />
    </div>
  );
});

export default function EventRequestsPage() {
  const { slug } = useParams();
  const location = useLocation();
  const voterToken = useMemo(() => getVoterToken(), []);

  const [eventInfo, setEventInfo] = useState(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [eventNotFound, setEventNotFound] = useState(false);

  const [requests, setRequests] = useState([]);
  const [displayOrderIds, setDisplayOrderIds] = useState([]);
  const [reorderingIds, setReorderingIds] = useState(() => new Set());
  const [shiftedIds, setShiftedIds] = useState(() => new Set());
  const [userVotes, setUserVotes] = useState({});
  const [votingIds, setVotingIds] = useState(() => new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [playingPreviewUrl, setPlayingPreviewUrl] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const audioRef = useRef(null);
  const realtimeTimerRef = useRef(null);
  const noticeTimerRef = useRef(null);
  const resortTimerRef = useRef(null);
  const shiftClearTimerRef = useRef(null);
  const lastSyncRef = useRef(0);
  const requestsRef = useRef([]);
  const displayOrderIdsRef = useRef([]);
  const userVotesRef = useRef({});
  const votingIdsRef = useRef(new Set());

  requestsRef.current = requests;
  displayOrderIdsRef.current = displayOrderIds;
  userVotesRef.current = userVotes;
  votingIdsRef.current = votingIds;

  const sortRowsByScore = useCallback((rows) => {
    return [...rows].sort((a, b) => {
      const scoreDiff = (b.score ?? 0) - (a.score ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
    });
  }, []);

  const applySortedOrderNow = useCallback(
    (rows) => {
      const sorted = sortRowsByScore(rows);
      const nextIds = sorted.map((r) => r.id);
      const prevIds = displayOrderIdsRef.current;

      const changed = new Set();
      if (prevIds.length > 0) {
        const prevIndexMap = new Map(prevIds.map((id, idx) => [id, idx]));
        nextIds.forEach((id, idx) => {
          const prevIdx = prevIndexMap.get(id);
          if (prevIdx !== undefined && prevIdx !== idx) {
            changed.add(id);
          }
        });
      }

      setDisplayOrderIds(nextIds);
      setReorderingIds(new Set());

      if (changed.size > 0) {
        setShiftedIds(changed);
        if (shiftClearTimerRef.current) {
          clearTimeout(shiftClearTimerRef.current);
        }
        shiftClearTimerRef.current = setTimeout(() => {
          setShiftedIds(new Set());
        }, 900);
      }

      return sorted;
    },
    [sortRowsByScore]
  );

  const scheduleDelayedReorder = useCallback(
    (votedId, delayMs = 700) => {
      if (votedId) {
        setReorderingIds((prev) => {
          const next = new Set(prev);
          next.add(votedId);
          return next;
        });
      }

      if (resortTimerRef.current) {
        clearTimeout(resortTimerRef.current);
      }

      resortTimerRef.current = setTimeout(() => {
        applySortedOrderNow(requestsRef.current);
      }, delayMs);
    },
    [applySortedOrderNow]
  );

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
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
      if (resortTimerRef.current) {
        clearTimeout(resortTimerRef.current);
      }
      if (shiftClearTimerRef.current) {
        clearTimeout(shiftClearTimerRef.current);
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

  const showTemporaryNotice = useCallback((text, durationMs = 2000) => {
    setNotice(text);
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = setTimeout(() => {
      setNotice("");
    }, durationMs);
  }, []);

  const refreshRequestsOnly = useCallback(async (eventId, force = false) => {
    if (!eventId) return;
    const now = Date.now();
    if (!force && now - lastSyncRef.current < 450) return;
    lastSyncRef.current = now;

    const { data: reqRows, error: reqErr } = await supabase
      .from("song_requests")
      .select("*")
      .eq("event_id", eventId)
      .order("score", { ascending: false })
      .order("created_at", { ascending: true });

    if (reqErr) {
      setError("İstek listesi güncellenemedi. Lütfen tekrar dene.");
      return;
    }

    if (Array.isArray(reqRows)) {
      setRequests(reqRows);
      applySortedOrderNow(reqRows);
    }
  }, [applySortedOrderNow]);

  const handleManualRefresh = useCallback(async () => {
    if (!eventInfo?.id || refreshing) return;
    setRefreshing(true);
    setError("");
    try {
      await refreshRequestsOnly(eventInfo.id, true);
      showTemporaryNotice("Liste güncellendi.", 1800);
    } finally {
      setRefreshing(false);
    }
  }, [eventInfo?.id, refreshing, refreshRequestsOnly, showTemporaryNotice]);

  useEffect(() => {
    let active = true;

    async function loadInitial() {
      setInitialLoading(true);
      setEventNotFound(false);
      setError("");

      const { data: evData, error: evErr } = await supabase
        .from("events")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();

      if (!active) return;

      if (evErr || !evData) {
        setEventNotFound(true);
        setInitialLoading(false);
        return;
      }

      setEventInfo(evData);

      const [reqRes, voteRes] = await Promise.all([
        supabase
          .from("song_requests")
          .select("*")
          .eq("event_id", evData.id)
          .order("score", { ascending: false })
          .order("created_at", { ascending: true }),
        supabase
          .from("request_votes")
          .select("request_id, vote_value")
          .eq("voter_id", voterToken),
      ]);

      if (!active) return;

      lastSyncRef.current = Date.now();

      if (reqRes.error) {
        setError("İstek listesi yüklenemedi. Lütfen tekrar dene.");
        setRequests([]);
      } else {
        const list = reqRes.data || [];
        setRequests(list);
        setDisplayOrderIds(sortRowsByScore(list).map((r) => r.id));

        const allowedIds = new Set(list.map((r) => r.id));
        const nextVotes = {};
        for (const v of voteRes.data || []) {
          if (allowedIds.has(v.request_id)) {
            nextVotes[v.request_id] = Number(v.vote_value || 0);
          }
        }
        setUserVotes(nextVotes);
      }

      setInitialLoading(false);
    }

    if (slug) {
      loadInitial();
    }

    return () => {
      active = false;
    };
  }, [slug, voterToken, sortRowsByScore]);

  useEffect(() => {
    const state = location.state;
    if (!state?.addedRequestRow && !state?.addedTrackName) return;

    if (state.addedRequestRow) {
      setRequests((prev) => {
        const exists = prev.some((r) => r.id === state.addedRequestRow.id);
        return exists ? prev : [...prev, state.addedRequestRow];
      });
    }

    if (state.addedTrackName) {
      showTemporaryNotice(`"${state.addedTrackName}" listeye eklendi.`, 2600);
    }
  }, [location.state, showTemporaryNotice]);

  useEffect(() => {
    if (!eventInfo?.id) return;

    const scheduleRefresh = () => {
      if (realtimeTimerRef.current) {
        clearTimeout(realtimeTimerRef.current);
      }
      realtimeTimerRef.current = setTimeout(() => {
        refreshRequestsOnly(eventInfo.id, true);
      }, 450);
    };

    const channel = supabase
      .channel(`event-requests-${eventInfo.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "song_requests",
          filter: `event_id=eq.${eventInfo.id}`,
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
  }, [eventInfo?.id, refreshRequestsOnly]);

  async function syncSongRequestCounters(targetRow, prevVote, finalVote, delta) {
    if (!targetRow?.id || delta === 0) return null;

    const nextScore = computeNextScore(targetRow, delta);
    const updates = { score: nextScore };

    if (typeof targetRow.upvotes === "number") {
      let upDelta = 0;
      if (prevVote === 1) upDelta -= 1;
      if (finalVote === 1) upDelta += 1;
      updates.upvotes = Math.max(0, targetRow.upvotes + upDelta);
    }

    if (typeof targetRow.downvotes === "number") {
      let downDelta = 0;
      if (prevVote === -1) downDelta -= 1;
      if (finalVote === -1) downDelta += 1;
      updates.downvotes = Math.max(0, targetRow.downvotes + downDelta);
    }

    const { data } = await supabase
      .from("song_requests")
      .update(updates)
      .eq("id", targetRow.id)
      .select("*")
      .maybeSingle();

    return data || updates;
  }

  async function persistVote(requestId, nextValue, isRemoving) {
    if (isRemoving) {
      const { error: delErr } = await supabase
        .from("request_votes")
        .delete()
        .eq("request_id", requestId)
        .eq("voter_id", voterToken);
      if (delErr) throw delErr;
      return;
    }

    const { error: upErr } = await supabase
      .from("request_votes")
      .upsert(
        {
          request_id: requestId,
          voter_id: voterToken,
          vote_value: nextValue,
        },
        { onConflict: "request_id,voter_id" }
      );

    if (!upErr) return;

    const { data: existingRow, error: selErr } = await supabase
      .from("request_votes")
      .select("id")
      .eq("request_id", requestId)
      .eq("voter_id", voterToken)
      .maybeSingle();

    if (selErr) throw upErr;

    if (existingRow?.id) {
      const { error: updErr } = await supabase
        .from("request_votes")
        .update({ vote_value: nextValue })
        .eq("id", existingRow.id);
      if (updErr) throw updErr;
    } else {
      const { error: insErr } = await supabase
        .from("request_votes")
        .insert({
          request_id: requestId,
          voter_id: voterToken,
          vote_value: nextValue,
        });
      if (insErr) throw insErr;
    }
  }

  const handleVote = useCallback(
    async (requestId, nextValue) => {
      if (!eventInfo || votingIdsRef.current.has(requestId)) return;

      setError("");
      const prevVote = Number(userVotesRef.current[requestId] || 0);
      const isRemoving = prevVote === nextValue;
      const finalVote = isRemoving ? 0 : nextValue;
      const delta = finalVote - prevVote;
      const currentRow = requestsRef.current.find((r) => r.id === requestId);

      setVotingIds((prev) => {
        const next = new Set(prev);
        next.add(requestId);
        return next;
      });

      setUserVotes((prev) => ({ ...prev, [requestId]: finalVote }));
      setRequests((prev) =>
        prev.map((row) =>
          row.id === requestId ? { ...row, score: computeNextScore(row, delta) } : row
        )
      );
      scheduleDelayedReorder(requestId, 700);

      try {
        await persistVote(requestId, nextValue, isRemoving);
        if (currentRow) {
          const synced = await syncSongRequestCounters(currentRow, prevVote, finalVote, delta);
          if (synced) {
            setRequests((prev) =>
              prev.map((row) => (row.id === requestId ? { ...row, ...synced } : row))
            );
          }
        }
      } catch (err) {
        if (resortTimerRef.current) {
          clearTimeout(resortTimerRef.current);
        }
        setReorderingIds((prev) => {
          const next = new Set(prev);
          next.delete(requestId);
          return next;
        });
        setUserVotes((prev) => ({ ...prev, [requestId]: prevVote }));
        const reverted = requestsRef.current.map((row) =>
          row.id === requestId ? { ...row, score: computeNextScore(row, -delta) } : row
        );
        setRequests(reverted);
        applySortedOrderNow(reverted);
        setError(`Oy kaydedilemedi${err?.message ? ` (${err.message})` : ""}.`);
      } finally {
        setVotingIds((prev) => {
          const next = new Set(prev);
          next.delete(requestId);
          return next;
        });
      }
    },
    [eventInfo, voterToken, scheduleDelayedReorder, applySortedOrderNow]
  );

  const sortedRequests = useMemo(() => {
    if (!requests.length) return [];
    if (!displayOrderIds.length) {
      return sortRowsByScore(requests);
    }

    const byId = new Map(requests.map((r) => [r.id, r]));
    const ordered = [];

    for (const id of displayOrderIds) {
      const row = byId.get(id);
      if (row) {
        ordered.push(row);
        byId.delete(id);
      }
    }

    if (byId.size > 0) {
      ordered.push(...sortRowsByScore(Array.from(byId.values())));
    }

    return ordered;
  }, [requests, displayOrderIds, sortRowsByScore]);

  const topFiveRequests = useMemo(() => sortedRequests.slice(0, 5), [sortedRequests]);
  const remainingRequests = useMemo(() => sortedRequests.slice(5), [sortedRequests]);

  const shellStyle = {
    width: "100%",
    maxWidth: 640,
    margin: "0 auto",
    padding: "14px 12px 36px",
    boxSizing: "border-box",
  };

  if (initialLoading) {
    return (
      <div className="page-shell" style={shellStyle}>
        <div
          className="dj-card"
          style={{ padding: 18, color: "var(--text-secondary)", fontSize: "0.9rem" }}
        >
          Etkinlik ve istekler yükleniyor...
        </div>
      </div>
    );
  }

  if (eventNotFound || !eventInfo) {
    return (
      <div className="page-shell" style={shellStyle}>
        <section className="dj-card" style={{ padding: 20, textAlign: "center" }}>
          <h1 style={{ margin: "0 0 10px", fontSize: "1.15rem" }}>Etkinlik Bulunamadı</h1>
          <Link
            to="/"
            className="dj-btn dj-btn-primary"
            style={{
              textDecoration: "none",
              padding: "10px 16px",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <ArrowLeft size={16} />
            Ana Sayfa
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div className="page-shell" style={shellStyle}>
      <style>{`
        @keyframes spinRefresh {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .refresh-spin {
          animation: spinRefresh 0.75s linear infinite;
        }
        @keyframes rankShiftFlash {
          0% {
            box-shadow: 0 0 0 2px rgba(192, 132, 252, 0.75), 0 8px 22px rgba(168, 85, 247, 0.28);
          }
          100% {
            box-shadow: none;
          }
        }
        .rank-shift-flash {
          animation: rankShiftFlash 0.85s ease-out;
        }
      `}</style>

      <EventHeader eventInfo={eventInfo}>
        {eventInfo.is_requests_open && (
          <Link
            to={`/e/${slug}/iste`}
            className="dj-btn dj-btn-primary"
            style={{
              textDecoration: "none",
              height: 44,
              padding: "0 18px",
              fontSize: "0.95rem",
              fontWeight: 700,
              borderRadius: 14,
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              whiteSpace: "nowrap",
            }}
          >
            <Plus size={18} />
            Yeni Şarkı İste
          </Link>
        )}
      </EventHeader>

      {error && (
        <div
          className="dj-card"
          style={{
            padding: "10px 14px",
            marginBottom: 12,
            borderColor: "rgba(244,63,94,0.45)",
            color: "#fda4af",
            fontSize: "0.86rem",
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
            borderColor: "rgba(16,185,129,0.45)",
            color: "#6ee7b7",
            fontSize: "0.86rem",
          }}
        >
          {notice}
        </div>
      )}

      {sortedRequests.length === 0 ? (
        <div
          className="dj-card"
          style={{
            padding: 20,
            textAlign: "center",
            color: "var(--text-secondary)",
            fontSize: "0.9rem",
          }}
        >
          Henüz şarkı isteği yok.
        </div>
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
                  onClick={handleManualRefresh}
                  disabled={refreshing}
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
                  <RefreshCw size={12} className={refreshing ? "refresh-spin" : undefined} />
                  <span>{refreshing ? "Yenileniyor" : "Yenile"}</span>
                </button>
              </div>
            </div>

            <div style={{ display: "grid", gap: 9 }}>
              {topFiveRequests.map((item, idx) => {
                const previewSrc = getPreviewSrc(item);
                return (
                  <StageTrackCard
                    key={item.id}
                    item={item}
                    rank={idx + 1}
                    myVote={userVotes[item.id] || 0}
                    isBusy={votingIds.has(item.id)}
                    isUpdatingOrder={reorderingIds.has(item.id)}
                    isRankShifted={shiftedIds.has(item.id)}
                    isPlaying={Boolean(previewSrc && playingPreviewUrl === previewSrc)}
                    onTogglePreview={handleTogglePreview}
                    onVote={handleVote}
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
                  <CompactTrackRow
                    key={item.id}
                    item={item}
                    rank={idx + 6}
                    myVote={userVotes[item.id] || 0}
                    isBusy={votingIds.has(item.id)}
                    isUpdatingOrder={reorderingIds.has(item.id)}
                    isRankShifted={shiftedIds.has(item.id)}
                    isPlaying={Boolean(previewSrc && playingPreviewUrl === previewSrc)}
                    onTogglePreview={handleTogglePreview}
                    onVote={handleVote}
                  />
                );
              })}
            </section>
          )}
        </div>
      )}
    </div>
  );
}