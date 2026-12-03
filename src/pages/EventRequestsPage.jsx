import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  ChevronUp,
  ChevronDown,
  Music,
  Plus,
  Radio,
  ArrowLeft,
  Disc3,
} from "lucide-react";
import { supabase } from "../lib/supabase";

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

function getArtworkSrc(item) {
  const raw =
    item?.artwork_url ||
    item?.cover_url ||
    item?.artworkUrl ||
    "";
  return typeof raw === "string" ? raw.trim() : "";
}

function TrackArtwork({ src, alt, size = 44, radius = 8, iconSize = 18 }) {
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
  const [eventCoverFailed, setEventCoverFailed] = useState(false);

  const [requests, setRequests] = useState([]);
  const [userVotes, setUserVotes] = useState({});
  const [votingId, setVotingId] = useState(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const syncRequestsAndVotes = useCallback(
    async (eventId) => {
      if (!eventId) return;

      const { data: reqRows, error: reqErr } = await supabase
        .from("song_requests")
        .select("*")
        .eq("event_id", eventId)
        .order("score", { ascending: false })
        .order("created_at", { ascending: true });

      if (reqErr) {
        setError("İstek listesi güncellenemedi.");
        return;
      }

      const list = reqRows || [];
      setRequests(list);

      if (list.length > 0) {
        const ids = list.map((r) => r.id);
        const { data: voteRows } = await supabase
          .from("request_votes")
          .select("request_id, value")
          .eq("voter_token", voterToken)
          .in("request_id", ids);

        const nextVotes = {};
        for (const v of voteRows || []) {
          nextVotes[v.request_id] = v.value;
        }
        setUserVotes(nextVotes);
      } else {
        setUserVotes({});
      }
    },
    [voterToken]
  );

  useEffect(() => {
    let active = true;

    async function loadInitial() {
      setInitialLoading(true);
      setEventNotFound(false);
      setEventCoverFailed(false);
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
        supabase.from("request_votes").select("request_id, value").eq("voter_token", voterToken),
      ]);

      if (!active) return;

      const list = reqRes.data || [];
      setRequests(list);

      const allowedIds = new Set(list.map((r) => r.id));
      const nextVotes = {};
      for (const v of voteRes.data || []) {
        if (allowedIds.has(v.request_id)) {
          nextVotes[v.request_id] = v.value;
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
        () => {
          syncRequestsAndVotes(eventInfo.id);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventInfo?.id, syncRequestsAndVotes]);

  async function handleVote(requestId, nextValue) {
    if (!eventInfo || votingId) return;
    setError("");
    setVotingId(requestId);

    const currentVote = userVotes[requestId] || 0;
    const isRemoving = currentVote === nextValue;

    try {
      if (isRemoving) {
        const { error: delErr } = await supabase
          .from("request_votes")
          .delete()
          .eq("request_id", requestId)
          .eq("voter_token", voterToken);
        if (delErr) throw delErr;
      } else {
        const { error: upErr } = await supabase
          .from("request_votes")
          .upsert(
            {
              request_id: requestId,
              voter_token: voterToken,
              value: nextValue,
            },
            { onConflict: "request_id,voter_token" }
          );
        if (upErr) throw upErr;
      }

      await syncRequestsAndVotes(eventInfo.id);
    } catch {
      setError("Oy kaydedilemedi.");
    } finally {
      setVotingId(null);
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
        <div className="dj-card" style={{ padding: 18, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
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

  const showEventCover = Boolean(eventInfo.cover_image_url) && !eventCoverFailed;

  return (
    <div className="page-shell" style={shellStyle}>
      <header
        className="dj-card"
        style={{
          padding: 14,
          marginBottom: 12,
          display: "grid",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          {showEventCover ? (
            <img
              src={eventInfo.cover_image_url}
              alt={eventInfo.title}
              onError={() => setEventCoverFailed(true)}
              style={{
                width: 56,
                height: 56,
                borderRadius: 12,
                objectFit: "cover",
                flexShrink: 0,
                border: "1px solid rgba(255,255,255,0.12)",
              }}
            />
          ) : (
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 12,
                background: "rgba(192,132,252,0.12)",
                border: "1px solid rgba(192,132,252,0.25)",
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
              }}
            >
              <Disc3 size={26} color="#c084fc" />
            </div>
          )}

          <div style={{ flex: 1, minWidth: 0 }}>
            <h1
              style={{
                margin: 0,
                fontSize: "1.18rem",
                lineHeight: 1.25,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {eventInfo.title}
            </h1>
            {eventInfo.description && (
              <p
                style={{
                  margin: "4px 0 0",
                  fontSize: "0.82rem",
                  color: "var(--text-secondary)",
                  lineHeight: 1.35,
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {eventInfo.description}
              </p>
            )}
          </div>
        </div>

        <div
          style={{
            paddingTop: 10,
            borderTop: "1px solid rgba(255,255,255,0.07)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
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
        </div>
      </header>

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
            const isBusy = votingId === item.id;
            const artworkSrc = getArtworkSrc(item);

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
                  size={44}
                  radius={8}
                  iconSize={18}
                />

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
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
                      borderColor: myVote === 1 ? "rgba(16,185,129,0.65)" : undefined,
                      background: myVote === 1 ? "rgba(16,185,129,0.16)" : undefined,
                      color: myVote === 1 ? "#6ee7b7" : undefined,
                    }}
                    disabled={isBusy}
                    onClick={() => handleVote(item.id, 1)}
                    aria-label="Yukarı oy"
                  >
                    <ChevronUp size={17} />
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
                      borderColor: myVote === -1 ? "rgba(244,63,94,0.65)" : undefined,
                      background: myVote === -1 ? "rgba(244,63,94,0.16)" : undefined,
                      color: myVote === -1 ? "#fda4af" : undefined,
                    }}
                    disabled={isBusy}
                    onClick={() => handleVote(item.id, -1)}
                    aria-label="Aşağı oy"
                  >
                    <ChevronDown size={17} />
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