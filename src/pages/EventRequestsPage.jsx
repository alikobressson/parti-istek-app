import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Plus, ArrowLeft } from "lucide-react";
import { supabase } from "../lib/supabase";
import EventHeader from "../components/EventHeader";
import SharedRequestsBoard from "../components/SharedRequestsBoard";

const VOTER_TOKEN_KEY = "parti_istek_voter_token_v1";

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

function computeNextScore(row, delta) {
  return Number(row?.score ?? 0) + delta;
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

  requestsRef.current = requests;
  userVotesRef.current = userVotes;
  votingIdsRef.current = votingIds;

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

  const shellStyle = {
    width: "100%",
    maxWidth: 640,
    margin: "0 auto",
    padding: "12px 10px 36px",
    boxSizing: "border-box",
    overflowX: "clip",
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
              height: 40,
              padding: "0 14px",
              fontSize: "0.88rem",
              fontWeight: 700,
              borderRadius: 12,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              flexShrink: 0,
              maxWidth: "100%",
              boxSizing: "border-box",
            }}
          >
            <Plus size={16} />
            <span>Yeni Şarkı İste</span>
          </Link>
        )}
      </EventHeader>

      {error && (
        <div
          className="dj-card"
          style={{
            padding: "10px 12px",
            marginBottom: 12,
            borderColor: "rgba(244,63,94,0.45)",
            color: "#fda4af",
            fontSize: "0.84rem",
          }}
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          className="dj-card"
          style={{
            padding: "10px 12px",
            marginBottom: 12,
            borderColor: "rgba(16,185,129,0.45)",
            color: "#6ee7b7",
            fontSize: "0.84rem",
          }}
        >
          {notice}
        </div>
      )}

      <SharedRequestsBoard
        requests={requests}
        mode="viewer"
        userVotes={userVotes}
        votingIds={votingIds}
        playingPreviewUrl={playingPreviewUrl}
        onTogglePreview={handleTogglePreview}
        onVote={handleVote}
        onManualRefresh={handleManualRefresh}
        refreshing={refreshing}
      />
    </div>
  );
}
