import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowUp, ArrowDown, Music, Plus, Radio, ArrowLeft } from "lucide-react";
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

function computeNextScore(row, delta) {
  const currentScore = Number(row?.score ?? 0);
  return currentScore + delta;
}

function TrackArtwork({ src, alt, size = 42, radius = 8, iconSize = 17 }) {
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
          background: "rgba(255,255,255,0.06)",
          border: "1px solid rgba(255,255,255,0.08)",
          display: "grid",
          placeItems: "center",
          flexShrink: 0,
          color: "var(--text-secondary)",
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
        border: "1px solid rgba(255,255,255,0.1)",
      }}
    />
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
      <EventHeader eventInfo={eventInfo}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Radio size={14} color={eventInfo.is_requests_open ? "#6ee7b7" : "#fda4af"} />
          <span
            className="font-mono-num"
            style={{
              fontSize: "0.72rem",
              fontWeight: 700,
              padding: "3px 8px",
              borderRadius: 999,
              background: eventInfo.is_requests_open
                ? "rgba(16,185,129,0.14)"
                : "rgba(244,63,94,0.14)",
              color: eventInfo.is_requests_open ? "#6ee7b7" : "#fda4af",
            }}
          >
            {eventInfo.is_requests_open ? "İSTEKLER AÇIK" : "İSTEKLER KAPALI"}
          </span>
        </div>

        {eventInfo.is_requests_open && (
          <Link
            to={`/e/${slug}/iste`}
            className="dj-btn dj-btn-primary"
            style={{
              textDecoration: "none",
              height: 38,
              padding: "0 14px",
              fontSize: "0.84rem",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              flexShrink: 0,
            }}
          >
            <Plus size={16} />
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

      <section style={{ display: "grid", gap: 8 }}>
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
          sortedRequests.map((item) => {
            const myVote = userVotes[item.id] || 0;
            const isBusy = votingIds.has(item.id);
            const artworkSrc = getArtworkSrc(item);
            const djEmoji = getDjEmoji(item);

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
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="dj-btn dj-btn-secondary"
                    style={{
                      width: 32,
                      height: 32,
                      padding: 0,
                      display: "grid",
                      placeItems: "center",
                      borderColor:
                        myVote === 1 ? "rgba(34,197,94,0.75)" : "rgba(34,197,94,0.28)",
                      background:
                        myVote === 1 ? "rgba(34,197,94,0.2)" : "rgba(34,197,94,0.06)",
                      color: "#4ade80",
                    }}
                    disabled={isBusy}
                    onClick={() => handleVote(item.id, 1)}
                    aria-label="Yukarı oy"
                  >
                    <ArrowUp size={17} strokeWidth={2.4} />
                  </button>

                  <span
                    className="font-mono-num"
                    style={{
                      minWidth: 26,
                      textAlign: "center",
                      fontWeight: 700,
                      fontSize: "0.88rem",
                      color: (item.score ?? 0) > 0 ? "#e9d5ff" : "var(--text-secondary)",
                    }}
                  >
                    {item.score ?? 0}
                  </span>

                  <button
                    type="button"
                    className="dj-btn dj-btn-secondary"
                    style={{
                      width: 32,
                      height: 32,
                      padding: 0,
                      display: "grid",
                      placeItems: "center",
                      borderColor:
                        myVote === -1 ? "rgba(239,68,68,0.75)" : "rgba(239,68,68,0.28)",
                      background:
                        myVote === -1 ? "rgba(239,68,68,0.2)" : "rgba(239,68,68,0.06)",
                      color: "#f87171",
                    }}
                    disabled={isBusy}
                    onClick={() => handleVote(item.id, -1)}
                    aria-label="Aşağı oy"
                  >
                    <ArrowDown size={17} strokeWidth={2.4} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}