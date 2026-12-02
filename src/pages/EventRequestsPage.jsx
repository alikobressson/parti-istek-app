import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Disc3,
  Search,
  Plus,
  ThumbsUp,
  ThumbsDown,
  Music,
  Play,
  Pause,
  ArrowLeft,
  Radio,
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

async function searchTracks(query) {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const customEndpoint = import.meta.env.VITE_SPOTIFY_SEARCH_ENDPOINT?.trim();

  if (customEndpoint) {
    const sep = customEndpoint.includes("?") ? "&" : "?";
    let customRes;
    try {
      customRes = await fetch(`${customEndpoint}${sep}q=${encodeURIComponent(trimmed)}`, {
        method: "GET",
      });
    } catch {
      throw new Error(
        "Özel arama servisine erişilemedi. Ağ bağlantısı veya reklam engelleyici kontrol edilmeli."
      );
    }

    if (!customRes.ok) {
      throw new Error(`Arama servisine ulaşılamadı (${customRes.status}).`);
    }

    const data = await customRes.json();
    if (Array.isArray(data?.tracks)) {
      return data.tracks;
    }
  }

  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("term", trimmed);
  url.searchParams.set("media", "music");
  url.searchParams.set("entity", "song");
  url.searchParams.set("limit", "10");

  let res;
  try {
    res = await fetch(url.toString(), { method: "GET" });
  } catch {
    throw new Error(
      "Arama isteği engellendi veya ağ bağlantısı kurulamadı. Reklam engelleyici, VPN veya ağ ayarını kontrol et."
    );
  }

  if (!res.ok) {
    throw new Error(`Şarkı arama servisi yanıt vermedi (${res.status}).`);
  }

  const data = await res.json();
  return (data?.results || []).map((item) => ({
    spotify_track_id: item.trackId ? String(item.trackId) : null,
    track_name: item.trackName || "Bilinmeyen Parça",
    artist_name: item.artistName || "Bilinmeyen Sanatçı",
    album_name: item.collectionName || "",
    artwork_url: item.artworkUrl100 || "",
    preview_url: item.previewUrl || null,
  }));
}

export default function EventRequestsPage() {
  const { slug } = useParams();
  const voterToken = useMemo(() => getVoterToken(), []);

  const [eventInfo, setEventInfo] = useState(null);
  const [eventLoading, setEventLoading] = useState(true);
  const [eventNotFound, setEventNotFound] = useState(false);

  const [requests, setRequests] = useState([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [userVotes, setUserVotes] = useState({}); // { [requestId]: 1 | -1 }
  const [votingId, setVotingId] = useState(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [requesterName, setRequesterName] = useState("");
  const [submittingTrackKey, setSubmittingTrackKey] = useState("");

  const [playingId, setPlayingId] = useState(null);
  const audioRef = useRef(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, [stopAudio]);

  const loadRequestsAndVotes = useCallback(
    async (eventId) => {
      if (!eventId) return;
      setRequestsLoading(true);

      const { data: reqRows, error: reqErr } = await supabase
        .from("song_requests")
        .select("*")
        .eq("event_id", eventId)
        .order("score", { ascending: false })
        .order("created_at", { ascending: true });

      if (reqErr) {
        setError("İstek listesi yüklenemedi.");
        setRequestsLoading(false);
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

      setRequestsLoading(false);
    },
    [voterToken]
  );

  useEffect(() => {
    let active = true;

    async function loadEvent() {
      setEventLoading(true);
      setEventNotFound(false);
      setError("");

      const { data, error: fetchErr } = await supabase
        .from("events")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();

      if (!active) return;

      if (fetchErr || !data) {
        setEventNotFound(true);
        setEventLoading(false);
        return;
      }

      setEventInfo(data);
      setEventLoading(false);
      await loadRequestsAndVotes(data.id);
    }

    if (slug) {
      loadEvent();
    }

    return () => {
      active = false;
    };
  }, [slug, loadRequestsAndVotes]);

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
          loadRequestsAndVotes(eventInfo.id);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventInfo?.id, loadRequestsAndVotes]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchError("");
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setSearchError("");

    const timer = setTimeout(async () => {
      try {
        const items = await searchTracks(trimmed);
        if (!cancelled) {
          setSearchResults(items);
          setSearching(false);
        }
      } catch (err) {
        if (!cancelled) {
          setSearchError(err instanceof Error ? err.message : "Arama sırasında hata oluştu.");
          setSearchResults([]);
          setSearching(false);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  function handleTogglePreview(itemKey, previewUrl) {
    if (!previewUrl) return;

    if (playingId === itemKey) {
      stopAudio();
      return;
    }

    stopAudio();
    const audio = new Audio(previewUrl);
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => setPlayingId(null);
    audioRef.current = audio;
    setPlayingId(itemKey);
    audio.play().catch(() => setPlayingId(null));
  }

  async function handleAddRequest(track) {
    if (!eventInfo) return;
    if (!eventInfo.is_requests_open) {
      setError("Bu etkinlik için şarkı istekleri kapatılmış.");
      return;
    }

    setError("");
    setNotice("");

    const trackKey = `${track.spotify_track_id || track.track_name}-${track.artist_name}`;
    setSubmittingTrackKey(trackKey);

    const { error: insErr } = await supabase.from("song_requests").insert({
      event_id: eventInfo.id,
      track_name: track.track_name,
      artist_name: track.artist_name,
      album_name: track.album_name || null,
      artwork_url: track.artwork_url || null,
      preview_url: track.preview_url || null,
      spotify_track_id: track.spotify_track_id || null,
      requester_name: requesterName.trim() || null,
      score: 1,
    });

    setSubmittingTrackKey("");

    if (insErr) {
      setError("Şarkı isteği eklenemedi. Lütfen tekrar dene.");
      return;
    }

    setNotice(`"${track.track_name}" isteklere eklendi.`);
    await loadRequestsAndVotes(eventInfo.id);
  }

  async function handleVote(requestId, nextValue) {
    if (!eventInfo || votingId) return;
    setError("");
    setVotingId(requestId);

    const currentVote = userVotes[requestId] || 0;

    try {
      if (currentVote === nextValue) {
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

      await loadRequestsAndVotes(eventInfo.id);
    } catch {
      setError("Oy işlemi kaydedilemedi.");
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

  if (eventLoading) {
    return (
      <div className="page-shell">
        <p style={{ color: "var(--text-secondary)" }}>Etkinlik yükleniyor...</p>
      </div>
    );
  }

  if (eventNotFound || !eventInfo) {
    return (
      <div className="page-shell" style={{ maxWidth: 480 }}>
        <section className="dj-card" style={{ padding: 24, textAlign: "center" }}>
          <h1 style={{ margin: "0 0 10px", fontSize: "1.25rem" }}>Etkinlik Bulunamadı</h1>
          <p style={{ margin: "0 0 18px", color: "var(--text-secondary)", fontSize: "0.9rem" }}>
            Aradığın etkinlik bağlantısı geçersiz veya kaldırılmış olabilir.
          </p>
          <Link to="/admin" className="dj-btn dj-btn-primary" style={{ textDecoration: "none", padding: "10px 16px" }}>
            <ArrowLeft size={16} />
            Yönetim Paneline Dön
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <header className="dj-card" style={{ padding: 20, marginBottom: 18 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
          {eventInfo.cover_image_url ? (
            <img
              src={eventInfo.cover_image_url}
              alt={eventInfo.title}
              style={{
                width: 84,
                height: 84,
                borderRadius: 14,
                objectFit: "cover",
                flexShrink: 0,
                border: "1px solid rgba(255,255,255,0.12)",
              }}
            />
          ) : (
            <div
              style={{
                width: 84,
                height: 84,
                borderRadius: 14,
                background: "rgba(192,132,252,0.12)",
                border: "1px solid rgba(192,132,252,0.25)",
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
              }}
            >
              <Disc3 size={34} color="#c084fc" />
            </div>
          )}

          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 style={{ margin: 0, fontSize: "1.4rem" }}>{eventInfo.title}</h1>
              <span
                className="font-mono-num"
                style={{
                  fontSize: "0.72rem",
                  padding: "3px 9px",
                  borderRadius: 999,
                  background: eventInfo.is_requests_open
                    ? "rgba(16,185,129,0.16)"
                    : "rgba(244,63,94,0.16)",
                  color: eventInfo.is_requests_open ? "#6ee7b7" : "#fda4af",
                }}
              >
                {eventInfo.is_requests_open ? "CANLI İSTEKLER AÇIK" : "İSTEKLER KAPALI"}
              </span>
            </div>

            {eventInfo.description && (
              <p style={{ margin: "6px 0 0", color: "var(--text-secondary)", fontSize: "0.92rem" }}>
                {eventInfo.description}
              </p>
            )}
          </div>
        </div>
      </header>

      {error && (
        <div className="dj-card" style={{ padding: 12, marginBottom: 14, borderColor: "rgba(244,63,94,0.45)", color: "#fda4af" }}>
          {error}
        </div>
      )}
      {notice && (
        <div className="dj-card" style={{ padding: 12, marginBottom: 14, borderColor: "rgba(16,185,129,0.45)", color: "#6ee7b7" }}>
          {notice}
        </div>
      )}

      {eventInfo.is_requests_open && (
        <section className="dj-card" style={{ padding: 18, marginBottom: 20 }}>
          <h2 style={{ margin: "0 0 12px", fontSize: "1.05rem", display: "flex", alignItems: "center", gap: 8 }}>
            <Search size={18} color="#c084fc" />
            Şarkı Ara ve İstek Gönder
          </h2>

          <div style={{ display: "grid", gap: 10, marginBottom: 14 }}>
            <input
              className="dj-input"
              type="text"
              placeholder="Şarkı adı veya sanatçı yaz..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <input
              className="dj-input"
              type="text"
              placeholder="Adın veya masan (isteğe bağlı, örn: Masada Ali)"
              value={requesterName}
              onChange={(e) => setRequesterName(e.target.value)}
            />
          </div>

          {searchError && (
            <div style={{ color: "#fda4af", fontSize: "0.86rem", marginBottom: 10 }}>
              {searchError}
            </div>
          )}

          {searching ? (
            <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem", margin: 0 }}>
              Şarkılar aranıyor...
            </p>
          ) : searchResults.length > 0 ? (
            <div style={{ display: "grid", gap: 8 }}>
              {searchResults.map((track, idx) => {
                const trackKey = `${track.spotify_track_id || track.track_name}-${track.artist_name}-${idx}`;
                const addKey = `${track.spotify_track_id || track.track_name}-${track.artist_name}`;
                const isPlaying = playingId === trackKey;
                const isAdding = submittingTrackKey === addKey;

                return (
                  <div
                    key={trackKey}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      padding: 10,
                      borderRadius: 12,
                      background: "rgba(255,255,255,0.03)",
                      border: "1px solid rgba(255,255,255,0.07)",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      {track.artwork_url ? (
                        <img
                          src={track.artwork_url}
                          alt={track.track_name}
                          style={{ width: 44, height: 44, borderRadius: 8, objectFit: "cover", flexShrink: 0 }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 8,
                            background: "rgba(255,255,255,0.06)",
                            display: "grid",
                            placeItems: "center",
                            flexShrink: 0,
                          }}
                        >
                          <Music size={18} />
                        </div>
                      )}

                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: "0.92rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {track.track_name}
                        </div>
                        <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {track.artist_name}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                      {track.preview_url && (
                        <button
                          type="button"
                          className="dj-btn dj-btn-secondary"
                          style={{ padding: "7px 10px" }}
                          onClick={() => handleTogglePreview(trackKey, track.preview_url)}
                          aria-label={isPlaying ? "Önizlemeyi durdur" : "Önizleme dinle"}
                        >
                          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                        </button>
                      )}

                      <button
                        type="button"
                        className="dj-btn dj-btn-primary"
                        style={{ padding: "7px 12px", fontSize: "0.82rem" }}
                        disabled={isAdding}
                        onClick={() => handleAddRequest(track)}
                      >
                        <Plus size={15} />
                        {isAdding ? "Ekleniyor..." : "İste"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      )}

      <section style={{ display: "grid", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem", display: "flex", alignItems: "center", gap: 8 }}>
            <Radio size={18} color="#c084fc" />
            Canlı İstek Sırası
          </h2>
          <span className="font-mono-num" style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
            {sortedRequests.length} parça
          </span>
        </div>

        {requestsLoading ? (
          <p style={{ color: "var(--text-secondary)" }}>İstek listesi yükleniyor...</p>
        ) : sortedRequests.length === 0 ? (
          <div className="dj-card" style={{ padding: 20, color: "var(--text-secondary)" }}>
            Henüz şarkı isteği girilmemiş. Yukarıdan ilk şarkıyı sen iste!
          </div>
        ) : (
          sortedRequests.map((item, index) => {
            const myVote = userVotes[item.id] || 0;
            const isBusy = votingId === item.id;
            const itemAudioKey = `req-${item.id}`;
            const isPlaying = playingId === itemAudioKey;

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
                <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                  <span
                    className="font-mono-num"
                    style={{
                      width: 24,
                      textAlign: "center",
                      fontSize: "0.85rem",
                      color: index < 3 ? "#c084fc" : "var(--text-secondary)",
                      fontWeight: 700,
                    }}
                  >
                    #{index + 1}
                  </span>

                  {item.artwork_url ? (
                    <img
                      src={item.artwork_url}
                      alt={item.track_name}
                      style={{ width: 46, height: 46, borderRadius: 8, objectFit: "cover", flexShrink: 0 }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: 8,
                        background: "rgba(255,255,255,0.06)",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Music size={18} />
                    </div>
                  )}

                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: "0.95rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {item.track_name}
                    </div>
                    <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {item.artist_name}
                      {item.requester_name ? ` • ${item.requester_name}` : ""}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                  {item.preview_url && (
                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      style={{ padding: "7px 9px" }}
                      onClick={() => handleTogglePreview(itemAudioKey, item.preview_url)}
                      aria-label={isPlaying ? "Önizlemeyi durdur" : "Önizleme dinle"}
                    >
                      {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                    </button>
                  )}

                  <button
                    type="button"
                    className="dj-btn dj-btn-secondary"
                    style={{
                      padding: "7px 9px",
                      borderColor: myVote === 1 ? "rgba(16,185,129,0.6)" : undefined,
                      color: myVote === 1 ? "#6ee7b7" : undefined,
                    }}
                    disabled={isBusy}
                    onClick={() => handleVote(item.id, 1)}
                    aria-label="Beğen"
                  >
                    <ThumbsUp size={14} />
                  </button>

                  <span
                    className="font-mono-num"
                    style={{
                      minWidth: 28,
                      textAlign: "center",
                      fontWeight: 700,
                      fontSize: "0.9rem",
                    }}
                  >
                    {item.score ?? 0}
                  </span>

                  <button
                    type="button"
                    className="dj-btn dj-btn-secondary"
                    style={{
                      padding: "7px 9px",
                      borderColor: myVote === -1 ? "rgba(244,63,94,0.6)" : undefined,
                      color: myVote === -1 ? "#fda4af" : undefined,
                    }}
                    disabled={isBusy}
                    onClick={() => handleVote(item.id, -1)}
                    aria-label="Beğenme"
                  >
                    <ThumbsDown size={14} />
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