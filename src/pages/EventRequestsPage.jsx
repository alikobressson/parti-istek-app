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
  X,
  User,
} from "lucide-react";
import { supabase } from "../lib/supabase";

const VOTER_TOKEN_KEY = "parti_istek_voter_token_v1";
const SEARCH_FUNCTION_ENDPOINT =
  "https://jnenwjhmkzlioanxhojo.supabase.co/functions/v1/search-tracks";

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

  const endpoint =
    import.meta.env.VITE_SPOTIFY_SEARCH_ENDPOINT?.trim() || SEARCH_FUNCTION_ENDPOINT;
  const sep = endpoint.includes("?") ? "&" : "?";

  try {
    const fnRes = await fetch(`${endpoint}${sep}q=${encodeURIComponent(trimmed)}`, {
      method: "GET",
    });
    if (fnRes.ok) {
      const fnData = await fnRes.json();
      if (Array.isArray(fnData?.tracks)) {
        return fnData.tracks;
      }
    }
  } catch {
    // Edge Function çağrısı başarısız olursa doğrudan iTunes denenecek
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
      "Arama isteği engellendi veya ağ bağlantısı kurulamadı. Bağlantını kontrol edip tekrar dene."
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
  const [userVotes, setUserVotes] = useState({});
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

    setSearchQuery("");
    setSearchResults([]);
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

  const shellStyle = {
    width: "100%",
    maxWidth: 640,
    margin: "0 auto",
    padding: "14px 12px 44px",
    boxSizing: "border-box",
    overflowX: "hidden",
  };

  if (eventLoading) {
    return (
      <div className="page-shell" style={shellStyle}>
        <p style={{ color: "var(--text-secondary)", textAlign: "center", paddingTop: 32 }}>
          Etkinlik yükleniyor...
        </p>
      </div>
    );
  }

  if (eventNotFound || !eventInfo) {
    return (
      <div className="page-shell" style={shellStyle}>
        <section className="dj-card" style={{ padding: 22, textAlign: "center" }}>
          <h1 style={{ margin: "0 0 8px", fontSize: "1.2rem" }}>Etkinlik Bulunamadı</h1>
          <p style={{ margin: "0 0 18px", color: "var(--text-secondary)", fontSize: "0.9rem" }}>
            Aradığın etkinlik bağlantısı geçersiz veya kaldırılmış olabilir.
          </p>
          <Link
            to="/admin"
            className="dj-btn dj-btn-primary"
            style={{ textDecoration: "none", padding: "11px 16px", display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <ArrowLeft size={16} />
            Yönetim Paneline Dön
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div className="page-shell" style={shellStyle}>
      {/* 1. ETKİNLİK BAŞLIK KARTI */}
      <header
        className="dj-card"
        style={{
          padding: 16,
          marginBottom: 14,
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            minWidth: 0,
          }}
        >
          {eventInfo.cover_image_url ? (
            <img
              src={eventInfo.cover_image_url}
              alt={eventInfo.title}
              style={{
                width: 68,
                height: 68,
                borderRadius: 14,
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
                borderRadius: 14,
                background: "rgba(192,132,252,0.12)",
                border: "1px solid rgba(192,132,252,0.25)",
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
              }}
            >
              <Disc3 size={30} color="#c084fc" />
            </div>
          )}

          <div style={{ flex: 1, minWidth: 0 }}>
            <span
              className="font-mono-num"
              style={{
                display: "inline-block",
                fontSize: "0.68rem",
                fontWeight: 700,
                letterSpacing: "0.03em",
                padding: "3px 8px",
                borderRadius: 999,
                marginBottom: 6,
                background: eventInfo.is_requests_open
                  ? "rgba(16,185,129,0.16)"
                  : "rgba(244,63,94,0.16)",
                color: eventInfo.is_requests_open ? "#6ee7b7" : "#fda4af",
              }}
            >
              {eventInfo.is_requests_open ? "● CANLI İSTEKLER AÇIK" : "● İSTEKLER KAPALI"}
            </span>

            <h1
              style={{
                margin: 0,
                fontSize: "1.25rem",
                lineHeight: 1.25,
                wordBreak: "break-word",
              }}
            >
              {eventInfo.title}
            </h1>
          </div>
        </div>

        {eventInfo.description && (
          <p
            style={{
              margin: "12px 0 0",
              paddingTop: 10,
              borderTop: "1px solid rgba(255,255,255,0.07)",
              color: "var(--text-secondary)",
              fontSize: "0.88rem",
              lineHeight: 1.45,
              wordBreak: "break-word",
            }}
          >
            {eventInfo.description}
          </p>
        )}
      </header>

      {/* BİLDİRİM VE HATA MESAJLARI */}
      {error && (
        <div
          className="dj-card"
          style={{
            padding: "11px 14px",
            marginBottom: 12,
            borderColor: "rgba(244,63,94,0.45)",
            color: "#fda4af",
            fontSize: "0.88rem",
            wordBreak: "break-word",
          }}
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          className="dj-card"
          style={{
            padding: "11px 14px",
            marginBottom: 12,
            borderColor: "rgba(16,185,129,0.45)",
            color: "#6ee7b7",
            fontSize: "0.88rem",
            wordBreak: "break-word",
          }}
        >
          {notice}
        </div>
      )}

      {/* 2. YENİ ŞARKI İSTEME BÖLÜMÜ */}
      {eventInfo.is_requests_open && (
        <section
          className="dj-card"
          style={{
            padding: 16,
            marginBottom: 18,
            width: "100%",
            boxSizing: "border-box",
          }}
        >
          <h2
            style={{
              margin: "0 0 12px",
              fontSize: "1rem",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Search size={18} color="#c084fc" />
            Yeni Şarkı İste
          </h2>

          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ position: "relative", width: "100%" }}>
              <input
                className="dj-input"
                type="text"
                placeholder="Şarkı adı veya sanatçı ara..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  paddingRight: searchQuery ? 38 : 12,
                  fontSize: "16px",
                  minHeight: 44,
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Aramayı temizle"
                  style={{
                    position: "absolute",
                    right: 8,
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "transparent",
                    border: "none",
                    color: "var(--text-secondary)",
                    padding: 6,
                    cursor: "pointer",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <input
              className="dj-input"
              type="text"
              placeholder="Adın veya masan (isteğe bağlı)"
              value={requesterName}
              onChange={(e) => setRequesterName(e.target.value)}
              style={{
                width: "100%",
                boxSizing: "border-box",
                fontSize: "16px",
                minHeight: 42,
              }}
            />
          </div>

          {searchError && (
            <div
              style={{
                color: "#fda4af",
                fontSize: "0.85rem",
                marginTop: 10,
                wordBreak: "break-word",
              }}
            >
              {searchError}
            </div>
          )}

          {searching ? (
            <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem", margin: "12px 0 0" }}>
              Şarkılar aranıyor...
            </p>
          ) : searchResults.length > 0 ? (
            <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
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
                      gap: 10,
                      padding: 10,
                      borderRadius: 12,
                      background: "rgba(255,255,255,0.035)",
                      border: "1px solid rgba(255,255,255,0.08)",
                      minWidth: 0,
                      width: "100%",
                      boxSizing: "border-box",
                    }}
                  >
                    {track.artwork_url ? (
                      <img
                        src={track.artwork_url}
                        alt={track.track_name}
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 8,
                          objectFit: "cover",
                          flexShrink: 0,
                        }}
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

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: "0.9rem",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {track.track_name}
                      </div>
                      <div
                        style={{
                          fontSize: "0.78rem",
                          color: "var(--text-secondary)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          marginTop: 2,
                        }}
                      >
                        {track.artist_name}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                      {track.preview_url && (
                        <button
                          type="button"
                          className="dj-btn dj-btn-secondary"
                          style={{
                            width: 36,
                            height: 36,
                            padding: 0,
                            display: "grid",
                            placeItems: "center",
                          }}
                          onClick={() => handleTogglePreview(trackKey, track.preview_url)}
                          aria-label={isPlaying ? "Önizlemeyi durdur" : "Önizleme dinle"}
                        >
                          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                        </button>
                      )}

                      <button
                        type="button"
                        className="dj-btn dj-btn-primary"
                        style={{
                          height: 36,
                          padding: "0 12px",
                          fontSize: "0.82rem",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                        disabled={isAdding}
                        onClick={() => handleAddRequest(track)}
                      >
                        <Plus size={15} />
                        {isAdding ? "..." : "İste"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>
      )}

      {/* 3. CANLI İSTEK ŞARKILAR LİSTESİ */}
      <section style={{ display: "grid", gap: 10, width: "100%" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 2px",
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: "1.05rem",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Radio size={18} color="#c084fc" />
            İstek Şarkılar
          </h2>
          <span
            className="font-mono-num"
            style={{
              fontSize: "0.8rem",
              color: "var(--text-secondary)",
              background: "rgba(255,255,255,0.05)",
              padding: "3px 9px",
              borderRadius: 999,
            }}
          >
            {sortedRequests.length} parça
          </span>
        </div>

        {requestsLoading ? (
          <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
            İstek listesi yükleniyor...
          </p>
        ) : sortedRequests.length === 0 ? (
          <div
            className="dj-card"
            style={{
              padding: 20,
              color: "var(--text-secondary)",
              fontSize: "0.9rem",
              textAlign: "center",
            }}
          >
            Henüz şarkı isteği girilmemiş. Yukarıdan ilk şarkıyı sen iste!
          </div>
        ) : (
          sortedRequests.map((item, index) => {
            const myVote = userVotes[item.id] || 0;
            const isBusy = votingId === item.id;
            const itemAudioKey = `req-${item.id}`;
            const isPlaying = playingId === itemAudioKey;

            return (
              <article
                key={item.id}
                className="dj-card"
                style={{
                  padding: 12,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  width: "100%",
                  boxSizing: "border-box",
                  minWidth: 0,
                }}
              >
                {/* Üst Satır: Sıra + Kapak + Şarkı Bilgisi + Önizleme */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    minWidth: 0,
                    width: "100%",
                  }}
                >
                  <span
                    className="font-mono-num"
                    style={{
                      minWidth: 26,
                      textAlign: "center",
                      fontSize: "0.82rem",
                      color: index < 3 ? "#c084fc" : "var(--text-secondary)",
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                  >
                    #{index + 1}
                  </span>

                  {item.artwork_url ? (
                    <img
                      src={item.artwork_url}
                      alt={item.track_name}
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 10,
                        objectFit: "cover",
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 10,
                        background: "rgba(255,255,255,0.06)",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Music size={18} />
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: "0.94rem",
                        lineHeight: 1.3,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {item.track_name}
                    </div>
                    <div
                      style={{
                        fontSize: "0.8rem",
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

                  {item.preview_url && (
                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      style={{
                        width: 38,
                        height: 38,
                        padding: 0,
                        flexShrink: 0,
                        display: "grid",
                        placeItems: "center",
                      }}
                      onClick={() => handleTogglePreview(itemAudioKey, item.preview_url)}
                      aria-label={isPlaying ? "Önizlemeyi durdur" : "Önizleme dinle"}
                    >
                      {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                    </button>
                  )}
                </div>

                {/* Alt Satır: İsteyen Kişi + Dokunmatik Oylama Çubuğu */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    paddingTop: 8,
                    borderTop: "1px solid rgba(255,255,255,0.06)",
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                      fontSize: "0.78rem",
                      color: "var(--text-secondary)",
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    <User size={13} style={{ flexShrink: 0, opacity: 0.75 }} />
                    <span
                      style={{
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {item.requester_name || "Katılımcı isteği"}
                    </span>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      style={{
                        height: 36,
                        padding: "0 12px",
                        borderColor: myVote === 1 ? "rgba(16,185,129,0.65)" : undefined,
                        background: myVote === 1 ? "rgba(16,185,129,0.14)" : undefined,
                        color: myVote === 1 ? "#6ee7b7" : undefined,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        fontSize: "0.8rem",
                      }}
                      disabled={isBusy}
                      onClick={() => handleVote(item.id, 1)}
                      aria-label="Beğen"
                    >
                      <ThumbsUp size={14} />
                      <span>Oy Ver</span>
                    </button>

                    <span
                      className="font-mono-num"
                      style={{
                        minWidth: 30,
                        textAlign: "center",
                        fontWeight: 700,
                        fontSize: "0.92rem",
                        color: (item.score ?? 0) > 0 ? "#e9d5ff" : "var(--text-secondary)",
                      }}
                    >
                      {item.score ?? 0}
                    </span>

                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      style={{
                        width: 36,
                        height: 36,
                        padding: 0,
                        borderColor: myVote === -1 ? "rgba(244,63,94,0.65)" : undefined,
                        background: myVote === -1 ? "rgba(244,63,94,0.14)" : undefined,
                        color: myVote === -1 ? "#fda4af" : undefined,
                        display: "grid",
                        placeItems: "center",
                      }}
                      disabled={isBusy}
                      onClick={() => handleVote(item.id, -1)}
                      aria-label="Beğenme"
                    >
                      <ThumbsDown size={14} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}