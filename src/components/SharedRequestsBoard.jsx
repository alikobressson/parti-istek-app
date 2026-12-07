import { memo, useMemo } from "react";
import {
  ArrowUp,
  ArrowDown,
  Music,
  Crown,
  Flame,
  RefreshCw,
  Play,
  Pause,
  CheckCircle2,
  Trash2,
  Eraser,
} from "lucide-react";

const DJ_REACTION_ITEMS = [
  { key: "liked", emoji: "👍", label: "Beğendim" },
  { key: "disliked", emoji: "👎", label: "Beğenmedim" },
  { key: "surprised", emoji: "😮", label: "Şaşırdım" },
];

const DJ_REACTION_EMOJI = {
  liked: "👍",
  disliked: "👎",
  surprised: "😮",
};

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

function getDjEmoji(item) {
  const key = item?.dj_reaction || item?.djReaction || item?.dj_comment || "";
  if (DJ_REACTION_EMOJI[key]) return DJ_REACTION_EMOJI[key];
  if (key === "👍" || key === "👎" || key === "😮") return key;
  return null;
}

function getRequesterText(item) {
  const name = String(item?.requester_name || "").trim();
  const msg = String(item?.message || "").trim();
  if (name && msg && !name.includes(msg)) {
    return `${name} • "${msg}"`;
  }
  return name || (msg ? `"${msg}"` : "");
}

const PlayedBadge = memo(function PlayedBadge() {
  return (
    <span
      title="Çalındı"
      aria-label="Çalındı"
      className="font-mono-num"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 3,
        padding: "1px 6px",
        borderRadius: 999,
        fontSize: "0.64rem",
        fontWeight: 700,
        lineHeight: 1.2,
        flexShrink: 0,
        background: "rgba(16,185,129,0.16)",
        border: "1px solid rgba(52,211,153,0.42)",
        color: "#6ee7b7",
      }}
    >
      <CheckCircle2 size={11} strokeWidth={2.5} />
      <span>Çalındı</span>
    </span>
  );
});

const TrackThumb = memo(function TrackThumb({ src, alt, size = 40, highlight = false }) {
  if (!src) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: 8,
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
        <Music size={16} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      style={{
        width: size,
        height: size,
        borderRadius: 8,
        objectFit: "cover",
        display: "block",
        flexShrink: 0,
        border: highlight
          ? "1px solid rgba(192,132,252,0.45)"
          : "1px solid rgba(255,255,255,0.1)",
      }}
    />
  );
});

const PreviewBtn = memo(function PreviewBtn({ previewUrl, isPlaying, onToggle }) {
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
        width: 28,
        height: 28,
        padding: 0,
        borderRadius: 8,
        flexShrink: 0,
        display: "grid",
        placeItems: "center",
        borderColor: isPlaying ? "rgba(192,132,252,0.85)" : "rgba(255,255,255,0.16)",
        background: isPlaying ? "rgba(168,85,247,0.24)" : "rgba(255,255,255,0.04)",
        color: isPlaying ? "#f3e8ff" : "var(--text-secondary)",
      }}
    >
      {isPlaying ? <Pause size={13} /> : <Play size={13} />}
    </button>
  );
});

const SharedTrackCard = memo(function SharedTrackCard({
  item,
  rank,
  isTopStage = false,
  mode = "viewer",
  myVote = 0,
  isBusy = false,
  isPlaying = false,
  onTogglePreview,
  onVote,
  onTogglePlayed,
  onSetDjReaction,
  onClearNote,
  onRemoveRequest,
}) {
  const isFirst = isTopStage && rank === 1;
  const played = isTrackPlayed(item);
  const artworkSrc = getArtworkSrc(item);
  const previewSrc = getPreviewSrc(item);
  const djEmoji = getDjEmoji(item);
  const requesterText = getRequesterText(item);
  const activeReactionKey = item?.dj_reaction || item?.djReaction || null;
  const hasNote = Boolean(
    String(item?.requester_name || "").trim() || String(item?.message || "").trim()
  );

  return (
    <div
      className={isTopStage ? undefined : "dj-card"}
      style={{
        padding: "8px 10px",
        borderRadius: 12,
        display: "grid",
        gap: 6,
        width: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
        minWidth: 0,
        opacity: played ? 0.78 : 1,
        background: isTopStage
          ? played
            ? "rgba(16,185,129,0.06)"
            : isFirst
            ? "linear-gradient(135deg, rgba(250,204,21,0.13), rgba(168,85,247,0.2))"
            : "rgba(255,255,255,0.045)"
          : undefined,
        border: isTopStage
          ? played
            ? "1px solid rgba(52,211,153,0.32)"
            : isFirst
            ? "1px solid rgba(250,204,21,0.5)"
            : "1px solid rgba(192,132,252,0.22)"
          : undefined,
      }}
    >
      {/* ÜST SATIR: SIRA + KAPAK + ŞARKI/SANATÇI + SAĞDA PREVIEW */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          minWidth: 0,
        }}
      >
        <div
          className="font-mono-num"
          style={{
            width: 24,
            height: 24,
            borderRadius: 7,
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
            fontWeight: 800,
            fontSize: "0.72rem",
            background: isFirst ? "rgba(250,204,21,0.22)" : "rgba(192,132,252,0.14)",
            color: isFirst ? "#fde047" : "#e9d5ff",
            border: isFirst
              ? "1px solid rgba(250,204,21,0.45)"
              : "1px solid rgba(192,132,252,0.25)",
          }}
        >
          {isFirst ? <Crown size={13} /> : `#${rank}`}
        </div>

        <TrackThumb src={artworkSrc} alt={item.track_name} size={38} highlight={isTopStage && !played} />

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 5,
              minWidth: 0,
            }}
          >
            <span
              style={{
                fontWeight: 700,
                fontSize: "0.88rem",
                lineHeight: 1.25,
                color: played ? "#d1fae5" : isFirst ? "#fef9c3" : "#f8fafc",
                wordBreak: "break-word",
                overflowWrap: "anywhere",
              }}
            >
              {item.track_name}
            </span>
            {played && <PlayedBadge />}
          </div>

          <div
            style={{
              fontSize: "0.75rem",
              color: "var(--text-secondary)",
              lineHeight: 1.25,
              marginTop: 2,
              wordBreak: "break-word",
              overflowWrap: "anywhere",
            }}
          >
            {item.artist_name}
          </div>
        </div>

        <PreviewBtn previewUrl={previewSrc} isPlaying={isPlaying} onToggle={onTogglePreview} />
      </div>

      {/* ALT SATIR: SOLDA İSTEYEN/MESAJ + DJ TEPKİSİ, SAĞ ALTTA KÜÇÜK İKONLARLA OY / ADMİN AKSİYON */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          paddingTop: 2,
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 5,
            minWidth: 0,
            flex: 1,
          }}
        >
          {requesterText && (
            <span
              style={{
                fontSize: "0.69rem",
                color: "#e9d5ff",
                background: "rgba(192,132,252,0.13)",
                border: "1px solid rgba(192,132,252,0.24)",
                borderRadius: 6,
                padding: "1px 6px",
                lineHeight: 1.3,
                wordBreak: "break-word",
                overflowWrap: "anywhere",
              }}
            >
              {requesterText}
            </span>
          )}

          {djEmoji && (
            <span
              title="DJ Tepkisi"
              aria-label={`DJ tepkisi ${djEmoji}`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 3,
                fontSize: "0.72rem",
                lineHeight: 1.2,
                padding: "1px 6px",
                borderRadius: 6,
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.12)",
                flexShrink: 0,
              }}
            >
              <span>{djEmoji}</span>
              <span className="font-mono-num" style={{ fontSize: "0.62rem", color: "#cbd5e1" }}>
                DJ
              </span>
            </span>
          )}
        </div>

        {mode === "admin" ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              justifyContent: "flex-end",
              gap: 4,
              flexShrink: 0,
            }}
          >
            <span
              className="font-mono-num"
              style={{
                fontSize: "0.72rem",
                fontWeight: 700,
                color: "#cbd5e1",
                marginRight: 2,
              }}
            >
              {item.score ?? 0} oy
            </span>

            {onTogglePlayed && (
              <button
                type="button"
                className="dj-btn dj-btn-secondary"
                disabled={isBusy}
                onClick={() => onTogglePlayed(item)}
                title={played ? "Çalındı işaretini kaldır" : "Çalındı olarak işaretle"}
                aria-label={played ? "Çalındı işaretini kaldır" : "Çalındı olarak işaretle"}
                style={{
                  width: 24,
                  height: 24,
                  padding: 0,
                  borderRadius: 6,
                  display: "grid",
                  placeItems: "center",
                  color: played ? "#6ee7b7" : "var(--text-secondary)",
                  borderColor: played ? "rgba(52,211,153,0.65)" : "rgba(255,255,255,0.14)",
                  background: played ? "rgba(16,185,129,0.18)" : "rgba(255,255,255,0.03)",
                }}
              >
                <CheckCircle2 size={12} />
              </button>
            )}

            {onSetDjReaction &&
              DJ_REACTION_ITEMS.map((rx) => {
                const selected = activeReactionKey === rx.key;
                return (
                  <button
                    key={rx.key}
                    type="button"
                    className="dj-btn dj-btn-secondary"
                    disabled={isBusy}
                    onClick={() => onSetDjReaction(item, rx.key)}
                    title={rx.label}
                    aria-label={rx.label}
                    style={{
                      width: 24,
                      height: 24,
                      padding: 0,
                      borderRadius: 6,
                      fontSize: "0.76rem",
                      display: "grid",
                      placeItems: "center",
                      borderColor: selected ? "rgba(192,132,252,0.85)" : "rgba(255,255,255,0.14)",
                      background: selected ? "rgba(168,85,247,0.24)" : "rgba(255,255,255,0.03)",
                    }}
                  >
                    {rx.emoji}
                  </button>
                );
              })}

            {hasNote && onClearNote && (
              <button
                type="button"
                className="dj-btn dj-btn-secondary"
                disabled={isBusy}
                onClick={() => onClearNote(item)}
                title="İsim ve mesajı sil"
                aria-label="İsim ve mesajı sil"
                style={{
                  width: 24,
                  height: 24,
                  padding: 0,
                  borderRadius: 6,
                  display: "grid",
                  placeItems: "center",
                  color: "#fde68a",
                  borderColor: "rgba(245,158,11,0.35)",
                }}
              >
                <Eraser size={12} />
              </button>
            )}

            {onRemoveRequest && (
              <button
                type="button"
                className="dj-btn dj-btn-secondary"
                disabled={isBusy}
                onClick={() => onRemoveRequest(item.id, item.track_name)}
                title="Listeden çıkar"
                aria-label="Listeden çıkar"
                style={{
                  width: 24,
                  height: 24,
                  padding: 0,
                  borderRadius: 6,
                  display: "grid",
                  placeItems: "center",
                  color: "#fda4af",
                  borderColor: "rgba(244,63,94,0.35)",
                }}
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 3,
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              className="dj-btn dj-btn-secondary"
              disabled={isBusy}
              onClick={() => onVote && onVote(item.id, 1)}
              aria-label="Yukarı oy"
              style={{
                width: 24,
                height: 24,
                padding: 0,
                borderRadius: 6,
                display: "grid",
                placeItems: "center",
                borderColor: myVote === 1 ? "rgba(34,197,94,0.85)" : "rgba(34,197,94,0.32)",
                background: myVote === 1 ? "rgba(34,197,94,0.22)" : "rgba(34,197,94,0.07)",
                color: "#4ade80",
              }}
            >
              <ArrowUp size={12} strokeWidth={2.5} />
            </button>

            <span
              className="font-mono-num"
              style={{
                minWidth: 22,
                textAlign: "center",
                fontWeight: 800,
                fontSize: "0.78rem",
                color: (item.score ?? 0) > 0 ? "#f3e8ff" : "var(--text-secondary)",
              }}
            >
              {item.score ?? 0}
            </span>

            <button
              type="button"
              className="dj-btn dj-btn-secondary"
              disabled={isBusy}
              onClick={() => onVote && onVote(item.id, -1)}
              aria-label="Aşağı oy"
              style={{
                width: 24,
                height: 24,
                padding: 0,
                borderRadius: 6,
                display: "grid",
                placeItems: "center",
                borderColor: myVote === -1 ? "rgba(239,68,68,0.85)" : "rgba(239,68,68,0.32)",
                background: myVote === -1 ? "rgba(239,68,68,0.22)" : "rgba(239,68,68,0.07)",
                color: "#f87171",
              }}
            >
              <ArrowDown size={12} strokeWidth={2.5} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

export default function SharedRequestsBoard({
  requests = [],
  mode = "viewer",
  userVotes = {},
  votingIds,
  updatingRequestId = null,
  playingPreviewUrl = "",
  onTogglePreview,
  onVote,
  onManualRefresh,
  refreshing = false,
  onTogglePlayed,
  onSetDjReaction,
  onClearNote,
  onRemoveRequest,
  emptyText = "Henüz şarkı isteği yok.",
}) {
  const sortedRequests = useMemo(() => {
    return [...requests].sort((a, b) => {
      const scoreDiff = (b.score ?? 0) - (a.score ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
    });
  }, [requests]);

  const topFive = useMemo(() => sortedRequests.slice(0, 5), [sortedRequests]);
  const rest = useMemo(() => sortedRequests.slice(5), [sortedRequests]);

  if (sortedRequests.length === 0) {
    return (
      <div
        className="dj-card"
        style={{
          padding: 18,
          textAlign: "center",
          color: "var(--text-secondary)",
          fontSize: "0.88rem",
          boxSizing: "border-box",
        }}
      >
        {emptyText}
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gap: 12, width: "100%", maxWidth: "100%", minWidth: 0 }}>
      <section
        className="dj-card"
        style={{
          padding: "10px 10px 12px",
          background:
            "linear-gradient(160deg, rgba(168,85,247,0.15) 0%, rgba(15,23,42,0.9) 55%, rgba(236,72,153,0.09) 100%)",
          borderColor: "rgba(192,132,252,0.36)",
          boxSizing: "border-box",
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            marginBottom: 8,
            padding: "0 2px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <Flame size={14} color="#f59e0b" />
            <span
              className="font-mono-num"
              style={{
                fontSize: "0.74rem",
                fontWeight: 800,
                letterSpacing: "0.06em",
                color: "#f3e8ff",
              }}
            >
              TOP {topFive.length}
            </span>
          </div>

          {onManualRefresh && (
            <button
              type="button"
              className="dj-btn dj-btn-secondary"
              onClick={onManualRefresh}
              disabled={refreshing}
              aria-label="Listeyi yenile"
              title="Listeyi yenile"
              style={{
                height: 24,
                padding: "0 8px",
                fontSize: "0.68rem",
                fontWeight: 700,
                borderRadius: 7,
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <RefreshCw size={11} className={refreshing ? "refresh-spin" : undefined} />
              <span>{refreshing ? "Yenileniyor" : "Yenile"}</span>
            </button>
          )}
        </div>

        <div style={{ display: "grid", gap: 7 }}>
          {topFive.map((item, idx) => {
            const previewSrc = getPreviewSrc(item);
            const busy =
              mode === "admin"
                ? updatingRequestId === item.id
                : Boolean(votingIds && votingIds.has(item.id));
            return (
              <SharedTrackCard
                key={item.id}
                item={item}
                rank={idx + 1}
                isTopStage
                mode={mode}
                myVote={userVotes[item.id] || 0}
                isBusy={busy}
                isPlaying={Boolean(previewSrc && playingPreviewUrl === previewSrc)}
                onTogglePreview={onTogglePreview}
                onVote={onVote}
                onTogglePlayed={onTogglePlayed}
                onSetDjReaction={onSetDjReaction}
                onClearNote={onClearNote}
                onRemoveRequest={onRemoveRequest}
              />
            );
          })}
        </div>
      </section>

      {rest.length > 0 && (
        <section style={{ display: "grid", gap: 7, minWidth: 0 }}>
          {rest.map((item, idx) => {
            const previewSrc = getPreviewSrc(item);
            const busy =
              mode === "admin"
                ? updatingRequestId === item.id
                : Boolean(votingIds && votingIds.has(item.id));
            return (
              <SharedTrackCard
                key={item.id}
                item={item}
                rank={idx + 6}
                isTopStage={false}
                mode={mode}
                myVote={userVotes[item.id] || 0}
                isBusy={busy}
                isPlaying={Boolean(previewSrc && playingPreviewUrl === previewSrc)}
                onTogglePreview={onTogglePreview}
                onVote={onVote}
                onTogglePlayed={onTogglePlayed}
                onSetDjReaction={onSetDjReaction}
                onClearNote={onClearNote}
                onRemoveRequest={onRemoveRequest}
              />
            );
          })}
        </section>
      )}
    </div>
  );
}
