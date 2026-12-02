import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Search,
  ThumbsUp,
  ThumbsDown,
  Music,
  Plus,
  X,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import { supabase } from "../lib/supabase";

const VOTER_STORAGE_KEY = "parti_istek_voter_id_v1";
const SEARCH_ENDPOINT = import.meta.env.VITE_SPOTIFY_SEARCH_ENDPOINT;

function getVoterId() {
  try {
    let existing = window.localStorage.getItem(VOTER_STORAGE_KEY);
    if (!existing) {
      existing =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(VOTER_STORAGE_KEY, existing);
    }
    return existing;
  } catch {
    return "guest_session_fallback";
  }
}

export default function EventRequestsPage() {
  const { slug } = useParams();
  const voterId = useMemo(() => getVoterId(), []);

  const [eventData, setEventData] = useState(null);
  const [eventLoading, setEventLoading] = useState(true);
  const [eventError, setEventError] = useState("");

  const [requests, setRequests] = useState([]);
  const [votedRequestIds, setVotedRequestIds] = useState(() => new Set());
  const [votingId, setVotingId] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [selectedTrack, setSelectedTrack] = useState(null);
  const [requesterName, setRequesterName] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [toastMessage, setToastMessage] = useState("");

  const realtimeTimerRef = useRef(null);
  const searchTimerRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? "" : prev));
    }, 2600);
  }, []);

  const loadRequestsAndVotes = useCallback(
    async (eventId) => {
      if (!eventId) return;

      const { data: reqRows, error: reqErr } = await supabase
        .from("song_requests")
        .select("*")
        .eq("event_id", eventId)
        .order("score", { ascending: false })
        .order("created_at", { ascending: true });

      if (reqErr) return;
      const list = reqRows || [];
      setRequests(list);

      if (list.length === 0) {
        setVotedRequestIds(new Set());
        return;
      }

      const ids = list.map((r) => r.id);
      const { data: voteRows, error: voteErr } = await supabase
        .from("request_votes")
        .select("request_id")
        .eq("voter_id", voterId)
        .in("request_id", ids);

      if (!voteErr && voteRows) {
        setVotedRequestIds(new Set(voteRows.map((v) => v.request_id)));
      }
    },
    [voterId]
  );

  const scheduleRealtimeRefresh = useCallback(
    (eventId) => {
      if (realtimeTimerRef.current) {
        clearTimeout(realtimeTimerRef.current);
      }
      realtimeTimerRef.current = setTimeout(() => {
        loadRequestsAndVotes(eventId);
      }, 180);
    },
    [loadRequestsAndVotes]
  );

  useEffect(() => {
    let active = true;

    async function initEvent() {
      setEventLoading(true);
      setEventError("");

      let queryBuilder = supabase.from("events").select("*");
      if (slug) {
        queryBuilder = queryBuilder.eq("slug", slug);
      } else {
        queryBuilder = queryBuilder.order("created_at", { ascending: false }).limit(1);
      }

      const { data, error: evErr } = await queryBuilder.maybeSingle();

      if (!active) return;

      if (evErr || !data) {
        setEventError("Etkinlik bulunamadı veya henüz yayınlanmadı.");
        setEventLoading(false);
        return;
      }

      setEventData(data);
      setEventLoading(false);
      await loadRequestsAndVotes(data.id);
    }

    initEvent();

    return () => {
      active = false;
      if (realtimeTimerRef.current) clearTimeout(realtimeTimerRef.current);
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [slug, loadRequestsAndVotes]);

  useEffect(() => {
    if (!eventData?.id) return;

    const channel = supabase
      .channel(`event-live-${eventData.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "events",
          filter: `id=eq.${eventData.id}`,
        },
        (payload) => {
          if (payload.new) {
            setEventData(payload.new);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "song_requests",
          filter: `event_id=eq.${eventData.id}`,
        },
        () => {
          scheduleRealtimeRefresh(eventData.id);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "request_votes",
        },
        () => {
          scheduleRealtimeRefresh(eventData.id);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventData?.id, scheduleRealtimeRefresh]);

  const runTrackSearch = useCallback(async (term) => {
    const trimmed = term.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchError("");
      return;
    }

    if (!SEARCH_ENDPOINT) {
      setSearchError("Arama servisi yapılandırılmamış.");
      return;
    }

    setSearching(true);
    setSearchError("");

    try {
      const url = new URL(SEARCH_ENDPOINT);
      url.searchParams.set("q", trimmed);

      const res = await fetch(url.toString(), { method: "GET" });
      if (!res.ok) {
        throw new Error("Search failed");
      }

      const payload = await res.json();
      const tracks = Array.isArray(payload?.tracks) ? payload.tracks : [];
      setSearchResults(tracks);
    } catch {
      setSearchError("Şarkı araması şu an yapılamadı. Tekrar dene.");
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }, []);

  function handleQueryChange(nextVal) {
    setQuery(nextVal);
    setSelectedTrack(null);

    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current);
    }

    if (nextVal.trim().length < 2) {
      setSearchResults([]);
      setSearchError("");
      return;
    }

    searchTimerRef.current = setTimeout(() => {
      runTrackSearch(nextVal);
    }, 350);
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    runTrackSearch(query);
  }

  async function handleAddRequest(e) {
    e.preventDefault();
    if (!eventData?.id || !selectedTrack || submittingRequest) return;

    if (!eventData.is_requests_open) {
      showToast("Bu etkinlikte istek alımı kapalı.");
      return;
    }

    setSubmittingRequest(true);
    const artistNames = Array.isArray(selectedTrack.artists)
      ? selectedTrack.artists.map((a) => a.name).filter(Boolean).join(", ")
      : selectedTrack.artist_name || "Bilinmeyen Sanatçı";

    const cover =
      selectedTrack.album?.images?.[0]?.url ||
      selectedTrack.album_art_url ||
      null;

    const { error: insErr } = await supabase.from("song_requests").insert({
      event_id: eventData.id,
      spotify_track_id: String(selectedTrack.id),
      track_name: selectedTrack.name,
      artist_name: artistNames,
      album_art_url: cover,
      requester_name: requesterName.trim() || null,
      score: 0,
    });

    setSubmittingRequest(false);

    if (insErr) {
      showToast("İstek eklenemedi.");
      return;
    }

    setModalOpen(false);
    setSelectedTrack(null);
    setQuery("");
    setSearchResults([]);
    setRequesterName("");
    showToast("Şarkı isteğin listeye eklendi.");
    await loadRequestsAndVotes(eventData.id);
  }

  async function handleVote(requestId, voteValue) {
    if (!eventData?.is_requests_open) {
      showToast("İstek alımı kapalı olduğu için oy verilemez.");
      return;
    }

    if (votedRequestIds.has(requestId) || votingId === requestId) {
      showToast("Bu parçaya zaten oy verdin.");
      return;
    }

    setVotingId(requestId);
    setVotedRequestIds((prev) => new Set([...prev, requestId]));

    const { error: voteErr } = await supabase.from("request_votes").insert({
      request_id: requestId,
      voter_id: voterId,
      vote_value: voteValue,
    });

    setVotingId("");

    if (voteErr) {
      setVotedRequestIds((prev) => {
        const next = new Set(prev);
        next.delete(requestId);
        return next;
      });
      if (voteErr.code === "23505") {
        setVotedRequestIds((prev) => new Set([...prev, requestId]));
        showToast("Bu parçaya zaten oy verdin.");
      } else {
        showToast("Oyun kaydedilemedi.");
      }
      return;
    }

    await loadRequestsAndVotes(eventData.id);
  }

  if (eventLoading) {
    return (
      <div className="page-shell">
        <p style={{ color: "var(--text-secondary)" }}>Etkinlik yükleniyor...</p>
      </div>
    );
  }

  if (eventError || !eventData) {
    return (
      <div className="page-shell">
        <div className="dj-card" style={{ padding: 24 }}>
          <h1 style={{ margin: "0 0 8px", fontSize: "1.25rem" }}>Etkinlik Bulunamadı</h1>
          <p style={{ margin: 0, color: "var(--text-secondary)" }}>
            {eventError || "Geçerli bir etkinlik bağlantısı kullan."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell">
      {toastMessage && (
        <div
          style={{
            position: "fixed",
            bottom: 20,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 60,
            background: "rgba(17, 24, 39, 0.96)",
            border: "1px solid rgba(192, 132, 252, 0.45)",
            color: "#f9fafb",
            padding: "10px 16px",
            borderRadius: 999,
            fontSize: "0.88rem",
            display: "flex",
            alignItems: "center",
            gap: 8,
            boxShadow: "0 12px 30px rgba(0,0,0,0.45)",
          }}
        >
          <Sparkles size={15} color="#c084fc" />
          <span>{toastMessage}</span>
        </div>
      )}

      <header className="dj-card" style={{ padding: 20, marginBottom: 18 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 220, flex: 1 }}>
            {eventData.cover_image_url ? (
              <img
                src={eventData.cover_image_url}
                alt={eventData.title}
                style={{ width: 64, height: 64, borderRadius: 12, objectFit: "cover", flexShrink: 0 }}
              />
            ) : (
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 12,
                  background: "rgba(192,132,252,0.14)",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                <Music size={28} color="#c084fc" />
              </div>
            )}

            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <h1 style={{ margin: 0, fontSize: "1.35rem" }}>{eventData.title}</h1>
                <span
                  className="font-mono-num"
                  style={{
                    fontSize: "0.72rem",
                    padding: "2px 8px",
                    borderRadius: 999,
                    background: eventData.is_requests_open
                      ? "rgba(16,185,129,0.16)"
                      : "rgba(244,63,94,0.16)",
                    color: eventData.is_requests_open ? "#6ee7b7" : "#fda4af",
                  }}
                >
                  {eventData.is_requests_open ? "İSTEKLER AÇIK" : "İSTEKLER KAPALI"}
                </span>
              </div>
              {eventData.description && (
                <p style={{ margin: "6px 0 0", color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                  {eventData.description}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            className="dj-btn dj-btn-primary"
            disabled={!eventData.is_requests_open}
            onClick={() => setModalOpen(true)}
            style={{ padding: "11px 16px" }}
          >
            <Plus size={18} />
            Yeni İstek&apos;te Bulun
          </button>
        </div>
      </header>

      <section style={{ display: "grid", gap: 10 }}>
        {requests.length === 0 ? (
          <div className="dj-card" style={{ padding: 24, textAlign: "center", color: "var(--text-secondary)" }}>
            Henüz şarkı isteği yok. İlk parçayı sen ekle!
          </div>
        ) : (
          requests.map((item, idx) => {
            const alreadyVoted = votedRequestIds.has(item.id);
            const busy = votingId === item.id;

            return (
              <div
                key={item.id}
                className="dj-card"
                style={{
                  padding: "12px 14px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
                  <span
                    className="font-mono-num"
                    style={{
                      width: 26,
                      textAlign: "center",
                      fontSize: "0.88rem",
                      color: idx < 3 ? "#c084fc" : "var(--text-secondary)",
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                  >
                    #{idx + 1}
                  </span>

                  {item.album_art_url ? (
                    <img
                      src={item.album_art_url}
                      alt={item.track_name}
                      loading="lazy"
                      style={{ width: 48, height: 48, borderRadius: 8, objectFit: "cover", flexShrink: 0 }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 8,
                        background: "rgba(255,255,255,0.06)",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Music size={20} color="#9ca3af" />
                    </div>
                  )}

                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {item.track_name}
                    </div>
                    <div
                      style={{
                        fontSize: "0.84rem",
                        color: "var(--text-secondary)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {item.artist_name}
                      {item.requester_name ? ` • ${item.requester_name}` : ""}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="dj-btn dj-btn-secondary"
                    disabled={!eventData.is_requests_open || alreadyVoted || busy}
                    onClick={() => handleVote(item.id, 1)}
                    aria-label="Beğen"
                    style={{
                      padding: "8px 10px",
                      opacity: alreadyVoted ? 0.45 : 1,
                    }}
                  >
                    <ThumbsUp size={15} />
                  </button>

                  <span
                    className="font-mono-num"
                    style={{
                      minWidth: 30,
                      textAlign: "center",
                      fontWeight: 700,
                      fontSize: "0.95rem",
                    }}
                  >
                    {item.score ?? 0}
                  </span>

                  <button
                    type="button"
                    className="dj-btn dj-btn-secondary"
                    disabled={!eventData.is_requests_open || alreadyVoted || busy}
                    onClick={() => handleVote(item.id, -1)}
                    aria-label="Beğenme"
                    style={{
                      padding: "8px 10px",
                      opacity: alreadyVoted ? 0.45 : 1,
                    }}
                  >
                    <ThumbsDown size={15} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      {modalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            background: "rgba(0,0,0,0.72)",
            display: "grid",
            placeItems: "center",
            padding: 16,
          }}
        >
          <div
            className="dj-card"
            style={{
              width: "100%",
              maxWidth: 540,
              maxHeight: "88vh",
              overflowY: "auto",
              padding: 20,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Şarkı Ara ve İstek Gönder</h2>
              <button
                type="button"
                className="dj-btn dj-btn-secondary"
                style={{ padding: 6 }}
                onClick={() => {
                  setModalOpen(false);
                  setSelectedTrack(null);
                }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSearchSubmit} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input
                className="dj-input"
                type="text"
                placeholder="Şarkı veya sanatçı adı yaz..."
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                style={{ flex: 1 }}
              />
              <button type="submit" className="dj-btn dj-btn-secondary" style={{ padding: "10px 14px" }}>
                <Search size={17} />
                Ara
              </button>
            </form>

            {searching && (
              <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }}>Şarkılar aranıyor...</p>
            )}
            {searchError && (
              <p style={{ color: "#fda4af", fontSize: "0.88rem" }}>{searchError}</p>
            )}

            {!searching && searchResults.length > 0 && (
              <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
                {searchResults.map((tr) => {
                  const artUrl = tr.album?.images?.[0]?.url || "";
                  const artistsText = Array.isArray(tr.artists)
                    ? tr.artists.map((a) => a.name).filter(Boolean).join(", ")
                    : "";
                  const isPicked = selectedTrack?.id === tr.id;

                  return (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => setSelectedTrack(tr)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: 8,
                        borderRadius: 10,
                        textAlign: "left",
                        cursor: "pointer",
                        background: isPicked ? "rgba(192,132,252,0.18)" : "rgba(255,255,255,0.03)",
                        border: isPicked
                          ? "1px solid rgba(192,132,252,0.75)"
                          : "1px solid rgba(255,255,255,0.08)",
                        color: "#f9fafb",
                      }}
                    >
                      {artUrl ? (
                        <img
                          src={artUrl}
                          alt={tr.name}
                          loading="lazy"
                          style={{ width: 42, height: 42, borderRadius: 6, objectFit: "cover", flexShrink: 0 }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 42,
                            height: 42,
                            borderRadius: 6,
                            background: "rgba(255,255,255,0.08)",
                            display: "grid",
                            placeItems: "center",
                            flexShrink: 0,
                          }}
                        >
                          <Music size={18} />
                        </div>
                      )}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: "0.92rem" }}>{tr.name}</div>
                        <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{artistsText}</div>
                      </div>
                      {isPicked && <CheckCircle2 size={18} color="#c084fc" />}
                    </button>
                  );
                })}
              </div>
            )}

            <form onSubmit={handleAddRequest} style={{ display: "grid", gap: 10 }}>
              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  Adın / Masa (isteğe bağlı)
                </label>
                <input
                  className="dj-input"
                  type="text"
                  placeholder="Örn: Ali / Ön Sıra"
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="dj-btn dj-btn-primary"
                disabled={!selectedTrack || submittingRequest}
                style={{ padding: "11px 16px" }}
              >
                {submittingRequest ? "Gönderiliyor..." : "İsteği Listeye Ekle"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}