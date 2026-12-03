import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowUp, ArrowDown, Music, Plus, Radio, ArrowLeft, Crown, Flame } from "lucide-react";
import { supabase } from "../lib/supabase";
import EventHeader from "../components/EventHeader";

const VOTER_TOKEN_KEY = "parti_istek_voter_token_v1";

const DJ_REACTION_EMOJI = {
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

function getDjEmoji(item) {
  const key = item?.dj_reaction || item?.djReaction || item?.dj_comment || "";
  if (DJ_REACTION_EMOJI[key]) return DJ_REACTION_EMOJI[key];
  if (key === "👍" || key === "👎" || key === "😮") return key;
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

function TrackArtwork({ src, alt, size = 42, radius = 8, iconSize = 17, highlight = false }) {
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
      loading="eager"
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
}

function VoteControls({ item, myVote, isBusy, onVote, large = false }) {
  const btnSize = large ? 36 : 32;
  const iconSize = large ? 18 : 17;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: large ? 6 : 4, flexShrink: 0 }}>
      <button
        type="button"
        className="dj-btn dj-btn-secondary"
        style={{
          width: btnSize,
          height: btnSize,
          padding: 0,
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
          minWidth: large ? 32 : 26,
          textAlign: "center",
          fontWeight: 800,
          fontSize: large ? "1rem" : "0.88rem",
          color: (item.score ?? 0) > 0 ? "#f3e8ff" : "var(--text-secondary)",
        }}
      >
        {item.score ?? 0}
      </span>

      <button
        type="button"
        className="dj-btn dj-btn-secondary"
        style={{
          width: btnSize,
          height: btnSize,
          padding: 0,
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
}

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

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const realtimeTimerRef = useRef(null);

  const refreshRequestsOnly = useCallback(async (eventId) => {
    if (!eventId) return;

    const { data: reqRows, error: reqErr } = await supabase
      .from("song_requests")
      .select("*")
      .eq("event_id", eventId)
      .order("score", { ascending: false })
      .order("created_at", { ascending: true });

    if (!reqErr && Array.isArray(reqRows)) {
      setRequests(reqRows);
    }
  }, []);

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
      setNotice(`"${state.addedTrackName}" listeye eklendi.`);
      const t = setTimeout(() => setNotice(""), 2600);
      return () => clearTimeout(t);
    }
  }, [location.state]);

  useEffect(() => {
    if (!eventInfo?.id) return;

    const scheduleRefresh = () => {
      if (realtimeTimerRef.current) {
        clearTimeout(realtimeTimerRef.current);
      }
      realtimeTimerRef.current = setTimeout(() => {
        refreshRequestsOnly(eventInfo.id);
      }, 300);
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
    if (!targetRow?.id || delta === 0) return;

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

    await supabase.from("song_requests").update(updates).eq("id", targetRow.id);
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

  async function handleVote(requestId, nextValue) {
    if (!eventInfo || votingIds.has(requestId)) return;

    setError("");
    const prevVote = Number(userVotes[requestId] || 0);
    const isRemoving = prevVote === nextValue;
    const finalVote = isRemoving ? 0 : nextValue;
    const delta = finalVote - prevVote;
    const currentRow = requests.find((r) => r.id === requestId);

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
        await syncSongRequestCounters(currentRow, prevVote, finalVote, delta);
      }
      await refreshRequestsOnly(eventInfo.id);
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
  }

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
      <EventHeader
        eventInfo={eventInfo}
        rightTopSlot={
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Radio size={15} color={eventInfo.is_requests_open ? "#34d399" : "#fda4af"} />
            <span
              className="font-mono-num"
              style={{
                fontSize: "0.76rem",
                fontWeight: 800,
                letterSpacing: "0.04em",
                padding: "5px 11px",
                borderRadius: 999,
                whiteSpace: "nowrap",
                background: eventInfo.is_requests_open
                  ? "rgba(16,185,129,0.16)"
                  : "rgba(244,63,94,0.16)",
                color: eventInfo.is_requests_open ? "#34d399" : "#fda4af",
              }}
            >
              {eventInfo.is_requests_open ? "İSTEKLER AÇIK" : "İSTEKLER KAPALI"}
            </span>
          </div>
        }
      >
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
                marginBottom: 10,
                padding: "0 2px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Flame size={15} color="#f59e0b" />
                <span
                  className="font-mono-num"
                  style={{
                    fontSize: "0.75rem",
                    fontWeight: 800,
                    letterSpacing: "0.06em",
                    color: "#f3e8ff",
                  }}
                >
                  TOP {topFiveRequests.length} • CANLI SAHNE
                </span>
              </div>

              <span
                className="font-mono-num"
                style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }}
              >
                EN ÇOK OY ALANLAR
              </span>
            </div>

            <div style={{ display: "grid", gap: 9 }}>
              {topFiveRequests.map((item, idx) => {
                const rank = idx + 1;
                const isFirst = rank === 1;
                const myVote = userVotes[item.id] || 0;
                const isBusy = votingIds.has(item.id);
                const artworkSrc = getArtworkSrc(item);
                const djEmoji = getDjEmoji(item);
                const badgeText = getRequesterBadgeText(item);

                return (
                  <div
                    key={item.id}
                    style={{
                      padding: isFirst ? "11px 12px" : "9px 11px",
                      borderRadius: 12,
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      minWidth: 0,
                      background: isFirst
                        ? "linear-gradient(135deg, rgba(250,204,21,0.14), rgba(168,85,247,0.22))"
                        : "rgba(255,255,255,0.045)",
                      border: isFirst
                        ? "1px solid rgba(250,204,21,0.52)"
                        : "1px solid rgba(192,132,252,0.22)",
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
                        background: isFirst
                          ? "rgba(250,204,21,0.22)"
                          : "rgba(192,132,252,0.16)",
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
                      highlight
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
                            color: isFirst ? "#fef9c3" : "inherit",
                          }}
                        >
                          {item.track_name}
                        </span>

                        {djEmoji && (
                          <span
                            title="DJ Yorumu"
                            aria-label={`DJ yorumu ${djEmoji}`}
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

                    <VoteControls
                      item={item}
                      myVote={myVote}
                      isBusy={isBusy}
                      onVote={handleVote}
                      large
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {remainingRequests.length > 0 && (
            <section style={{ display: "grid", gap: 8 }}>
              {remainingRequests.map((item, idx) => {
                const rank = idx + 6;
                const myVote = userVotes[item.id] || 0;
                const isBusy = votingIds.has(item.id);
                const artworkSrc = getArtworkSrc(item);
                const djEmoji = getDjEmoji(item);
                const badgeText = getRequesterBadgeText(item);

                return (
                  <div
                    key={item.id}
                    className="dj-card"
                    style={{
                      padding: "8px 10px",
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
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

                    <TrackArtwork
                      src={artworkSrc}
                      alt={item.track_name}
                      size={42}
                      radius={8}
                      iconSize={17}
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
                            fontWeight: 600,
                            fontSize: "0.9rem",
                            lineHeight: 1.25,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {item.track_name}
                        </span>

                        {djEmoji && (
                          <span
                            title="DJ Yorumu"
                            aria-label={`DJ yorumu ${djEmoji}`}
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

                    <VoteControls
                      item={item}
                      myVote={myVote}
                      isBusy={isBusy}
                      onVote={handleVote}
                    />
                  </div>
                );
              })}
            </section>
          )}
        </div>
      )}
    </div>
  );
}