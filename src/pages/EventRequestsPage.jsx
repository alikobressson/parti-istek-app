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
} from "lucide-react";
import { supabase } from "../lib/supabase";
import EventHeader from "../components/EventHeader";

const VOTER_TOKEN_KEY = "parti_istek_voter_token_v1";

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
  const rawStatus = String(item?.dj_reaction || item?.djReaction || "").trim();
  return Boolean(item?.is_played ?? item?.isPlayed ?? item?.played) || rawStatus === "calindi";
}

function getActiveStatusKey(item) {
  const raw = String(item?.dj_reaction || item?.djReaction || "").trim();
  if (DJ_REACTION_EMOJI[raw]) return raw;
  if (Boolean(item?.is_played ?? item?.isPlayed ?? item?.played)) return "calindi";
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

function computeNextScore(row, delta) {
  const currentScore = Number(row?.score ?? 0);
  return currentScore + delta;
}

function extractMissingColumn(message) {
  if (!message) return null;
  const match = String(message).match(/Could not find the '([^']+)' column/i);
  return match ? match[1] : null;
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
        borderRadius: 8,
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

const StatusControls = memo(function StatusControls({ item, isBusy, onSelectStatus }) {
  const activeKey = getActiveStatusKey(item);

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "flex-end",
        gap: 4,
        flexWrap: "wrap",
      }}
    >
      {DJ_REACTIONS.map((st) => {
        const isSelected = activeKey === st.key;
        const isPassed = st.key === "pas_gecildi";
        const isPlayed = st.key === "calindi";

        return (
          <button
            key={st.key}
            type="button"
            className="dj-btn dj-btn-secondary"
            disabled={isBusy}
            onClick={(e) => {
              e.stopPropagation();
              onSelectStatus(item, st.key);
            }}
            aria-label={st.label}
            aria-pressed={isSelected}
            title={st.label}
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
                ? isPlayed
                  ? "rgba(52,211,153,0.75)"
                  : isPassed
                  ? "rgba(248,113,113,0.75)"
                  : "rgba(192,132,252,0.85)"
                : "rgba(255,255,255,0.12)",
              background: isSelected
                ? isPlayed
                  ? "rgba(16,185,129,0.22)"
                  : isPassed
                  ? "rgba(239,68,68,0.22)"
                  : "rgba(168,85,247,0.26)"
                : "rgba(255,255,255,0.03)",
              color: isSelected
                ? isPlayed
                  ? "#6ee7b7"
                  : isPassed
                  ? "#fca5a5"
                  : "#f3e8ff"
                : "var(--text-secondary)",
            }}
          >
            <span style={{ fontSize: "0.78rem", lineHeight: 1 }}>{st.emoji}</span>
            <span>{st.label}</span>
          </button>
        );
      })}
    </div>
  );
});

const VoteControls = memo(function VoteControls({ item, myVote, isBusy, onVote }) {
  const rowHeight = 22;
  const iconSize = 12;

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        height: rowHeight,
        flexShrink: 0,
      }}
    >
      <button
        type="button"
        className="dj-btn dj-btn-secondary"
        style={{
          width: rowHeight,
          height: rowHeight,
          minHeight: rowHeight,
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

      <span
        className="font-mono-num"
        style={{
          minWidth: 20,
          height: rowHeight,
          lineHeight: `${rowHeight}px`,
          textAlign: "center",
          fontWeight: 700,
          fontSize: "0.72rem",
          color: (item.score ?? 0) > 0 ? "#f3e8ff" : "var(--text-secondary)",
        }}
      >
        {item.score ?? 0}
      </span>

      <button
        type="button"
        className="dj-btn dj-btn-secondary"
        style={{
          width: rowHeight,
          height: rowHeight,
          minHeight: rowHeight,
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
  );
});

const StageTrackCard = memo(function StageTrackCard({
  item,
  rank,
  myVote,
  isBusy,
  isPlaying,
  onTogglePreview,
  onSelectStatus,
  onVote,
}) {
  const isFirst = rank === 1;
  const activeStatus = getActiveStatusKey(item);
  const played = activeStatus === "calindi" || isTrackPlayed(item);
  const passed = activeStatus === "pas_gecildi";
  const artworkSrc = getArtworkSrc(item);
  const previewSrc = getPreviewSrc(item);
  const badgeText = getRequesterBadgeText(item);

  return (
    <div
      style={{
        padding: isFirst ? "11px 12px" : "9px 11px",
        borderRadius: 12,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 10,
        minWidth: 0,
        opacity: passed ? 0.62 : played ? 0.8 : 1,
        background: played
          ? "rgba(16,185,129,0.06)"
          : passed
          ? "rgba(239,68,68,0.05)"
          : isFirst
          ? "linear-gradient(135deg, rgba(250,204,21,0.14), rgba(168,85,247,0.22))"
          : "rgba(255,255,255,0.045)",
        border: played
          ? "1px solid rgba(52,211,153,0.32)"
          : passed
          ? "1px solid rgba(248,113,113,0.32)"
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
          flex: 1,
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
          highlight={!played && !passed}
        />

        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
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

            <PreviewButton
              previewUrl={previewSrc}
              isPlaying={isPlaying}
              onToggle={onTogglePreview}
              size={isFirst ? 32 : 28}
              iconSize={isFirst ? 14 : 13}
            />
          </div>

          <div
            style={{
              fontSize: isFirst ? "0.82rem" : "0.78rem",
              color: "var(--text-secondary)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {item.artist_name}
          </div>

          {badgeText && (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                height: 22,
                maxWidth: "100%",
                fontSize: "0.72rem",
                lineHeight: 1,
                color: "#e9d5ff",
                background: "rgba(192,132,252,0.14)",
                border: "1px solid rgba(192,132,252,0.25)",
                borderRadius: 6,
                padding: "0 7px",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {badgeText}
              </span>
            </div>
          )}
        </div>
      </div>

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
        <StatusControls item={item} isBusy={isBusy} onSelectStatus={onSelectStatus} />
        <VoteControls item={item} myVote={myVote} isBusy={isBusy} onVote={onVote} />
      </div>
    </div>
  );
});

const CompactTrackRow = memo(function CompactTrackRow({
  item,
  rank,
  myVote,
  isBusy,
  isPlaying,
  onTogglePreview,
  onSelectStatus,
  onVote,
}) {
  const activeStatus = getActiveStatusKey(item);
  const played = activeStatus === "calindi" || isTrackPlayed(item);
  const passed = activeStatus === "pas_gecildi";
  const artworkSrc = getArtworkSrc(item);
  const previewSrc = getPreviewSrc(item);
  const badgeText = getRequesterBadgeText(item);

  return (
    <div
      className="dj-card"
      style={{
        padding: "8px 10px",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 10,
        minWidth: 0,
        opacity: passed ? 0.6 : played ? 0.76 : 1,
        borderColor: played
          ? "rgba(52,211,153,0.28)"
          : passed
          ? "rgba(248,113,113,0.28)"
          : undefined,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flex: 1,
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

        <TrackArtwork src={artworkSrc} alt={item.track_name} size={44} radius={8} iconSize={17} />

        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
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

            <PreviewButton
              previewUrl={previewSrc}
              isPlaying={isPlaying}
              onToggle={onTogglePreview}
              size={28}
              iconSize={12}
            />
          </div>

          <div
            style={{
              fontSize: "0.76rem",
              color: "var(--text-secondary)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {item.artist_name}
          </div>

          {badgeText && (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                height: 22,
                maxWidth: "100%",
                fontSize: "0.72rem",
                lineHeight: 1,
                color: "#e9d5ff",
                background: "rgba(192,132,252,0.14)",
                border: "1px solid rgba(192,132,252,0.25)",
                borderRadius: 6,
                padding: "0 7px",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {badgeText}
              </span>
            </div>
          )}
        </div>
      </div>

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
        <StatusControls item={item} isBusy={isBusy} onSelectStatus={onSelectStatus} />
        <VoteControls item={item} myVote={myVote} isBusy={isBusy} onVote={onVote} />
      </div>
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
  const [userVotes, setUserVotes] = useState({});
  const [votingIds, setVotingIds] = useState(() => new Set());
  const [statusBusyIds, setStatusBusyIds] = useState(() => new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [playingPreviewUrl, setPlayingPreviewUrl] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const audioRef = useRef(null);
  const realtimeTimerRef = useRef(null);
  const noticeTimerRef = useRef(null);
  const lastSyncRef = useRef(0);
  const requestsRef = useRef([]);
  const userVotesRef = useRef({});
  const votingIdsRef = useRef(new Set());
  const statusBusyIdsRef = useRef(new Set());

  requestsRef.current = requests;
  userVotesRef.current = userVotes;
  votingIdsRef.current = votingIds;
  statusBusyIdsRef.current = statusBusyIds;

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
    }
  }, []);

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
  }, [slug, voterToken]);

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

  const handleSelectStatus = useCallback(
    async (reqItem, statusKey) => {
      if (!reqItem?.id || statusBusyIdsRef.current.has(reqItem.id)) return;

      setError("");
      const currentKey = getActiveStatusKey(reqItem);
      const nextKey = currentKey === statusKey ? null : statusKey;
      const nextPlayed = nextKey === "calindi";
      const statusObj = DJ_REACTIONS.find((r) => r.key === nextKey) || null;

      setStatusBusyIds((prev) => {
        const next = new Set(prev);
        next.add(reqItem.id);
        return next;
      });

      const optimisticPatch = {
        dj_reaction: nextKey,
        dj_comment: statusObj ? statusObj.label : null,
        is_played: nextPlayed,
      };

      setRequests((prev) =>
        prev.map((row) => (row.id === reqItem.id ? { ...row, ...optimisticPatch } : row))
      );

      let payload = { ...optimisticPatch };

      try {
        let updatedRow = { ...reqItem, ...optimisticPatch };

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

        setRequests((prev) =>
          prev.map((row) =>
            row.id === reqItem.id
              ? { ...row, ...updatedRow, dj_reaction: nextKey, is_played: nextPlayed }
              : row
          )
        );

        if (statusObj) {
          showTemporaryNotice(`"${reqItem.track_name}" → ${statusObj.label}`, 1600);
        } else {
          showTemporaryNotice(`"${reqItem.track_name}" statüsü temizlendi`, 1600);
        }
      } catch (err) {
        setRequests((prev) => prev.map((row) => (row.id === reqItem.id ? reqItem : row)));
        setError(`Statü güncellenemedi${err?.message ? ` (${err.message})` : ""}.`);
      } finally {
        setStatusBusyIds((prev) => {
          const next = new Set(prev);
          next.delete(reqItem.id);
          return next;
        });
      }
    },
    [showTemporaryNotice]
  );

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
        setUserVotes((prev) => ({ ...prev, [requestId]: prevVote }));
        setRequests((prev) =>
          prev.map((row) =>
            row.id === requestId ? { ...row, score: computeNextScore(row, -delta) } : row
          )
        );
        setError(`Oy kaydedilemedi${err?.message ? ` (${err.message})` : ""}.`);
      } finally {
        setVotingIds((prev) => {
          const next = new Set(prev);
          next.delete(requestId);
          return next;
        });
      }
    },
    [eventInfo, voterToken]
  );

  const sortedRequests = useMemo(() => {
    return [...requests].sort((a, b) => {
      const scoreDiff = (b.score ?? 0) - (a.score ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
    });
  }, [requests]);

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
                  TOP {topFiveRequests.length}
                </span>
              </div>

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
                  flexShrink: 0,
                }}
              >
                <RefreshCw size={12} className={refreshing ? "refresh-spin" : undefined} />
                <span>{refreshing ? "Yenileniyor" : "Yenile"}</span>
              </button>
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
                    isBusy={votingIds.has(item.id) || statusBusyIds.has(item.id)}
                    isPlaying={Boolean(previewSrc && playingPreviewUrl === previewSrc)}
                    onTogglePreview={handleTogglePreview}
                    onSelectStatus={handleSelectStatus}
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
                    isBusy={votingIds.has(item.id) || statusBusyIds.has(item.id)}
                    isPlaying={Boolean(previewSrc && playingPreviewUrl === previewSrc)}
                    onTogglePreview={handleTogglePreview}
                    onSelectStatus={handleSelectStatus}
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