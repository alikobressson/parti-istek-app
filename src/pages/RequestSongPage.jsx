import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  Send,
  ThumbsUp,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import EventHeader from "../components/EventHeader";

function extractMissingColumn(message) {
  if (!message) return null;
  const match = message.match(/Could not find the '([^']+)' column/i);
  return match ? match[1] : null;
}

function getTrackUniqueKey(track, index = 0) {
  if (track?.spotify_track_id) return String(track.spotify_track_id);
  const t = String(track?.track_name || "").trim().toLowerCase();
  const a = String(track?.artist_name || "").trim().toLowerCase();
  return `${t}__${a}__${index}`;
}

async function fetchJsonWithTimeout(url, timeoutMs = 7000) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function searchCatalogTracks(query) {
  const encoded = encodeURIComponent(query);

  // 1) iTunes Search API
  try {
    const itunesJson = await fetchJsonWithTimeout(
      `https://itunes.apple.com/search?term=${encoded}&media=music&entity=song&limit=15`
    );
    const items = Array.isArray(itunesJson?.results) ? itunesJson.results : [];
    if (items.length > 0) {
      return items.map((item) => ({
        spotify_track_id: item.trackId ? `it_${item.trackId}` : null,
        track_name: item.trackName || item.collectionName || "Bilinmeyen Şarkı",
        artist_name: item.artistName || "Bilinmeyen Sanatçı",
        album_name: item.collectionName || null,
        artwork_url: item.artworkUrl100
          ? String(item.artworkUrl100).replace("100x100bb", "300x300bb")
          : item.artworkUrl60 || null,
        preview_url: item.previewUrl || null,
      }));
    }
  } catch {
    // Fallback to Deezer below
  }

  // 2) Deezer public search fallback
  const dzJson = await fetchJsonWithTimeout(
    `https://api.deezer.com/search?q=${encoded}&limit=15`
  );
  const dzItems = Array.isArray(dzJson?.data) ? dzJson.data : [];
  return dzItems.map((item) => ({
    spotify_track_id: item.id ? `dz_${item.id}` : null,
    track_name: item.title || item.title_short || "Bilinmeyen Şarkı",
    artist_name: item.artist?.name || "Bilinmeyen Sanatçı",
    album_name: item.album?.title || null,
    artwork_url:
      item.album?.cover_medium ||
      item.album?.cover_big ||
      item.album?.cover_small ||
      null,
    preview_url: item.preview || null,
  }));
}

export default function RequestSongPage() {
  const { slug } = useParams();
  const navigate = useNavigate();

  const [eventInfo, setEventInfo] = useState(null);
  const [loadingEvent, setLoadingEvent] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [existingRequests, setExistingRequests] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [selectedTrackKey, setSelectedTrackKey] = useState("");
  const [requesterName, setRequesterName] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const [playingKey, setPlayingKey] = useState("");
  const audioRef = useRef(null);

  function stopPreviewAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingKey("");
  }

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadEventAndRequests() {
      setLoadingEvent(true);
      setNotFound(false);

      const { data: evData, error: evErr } = await supabase
        .from("events")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();

      if (!active) return;

      if (evErr || !evData) {
        setNotFound(true);
        setLoadingEvent(false);
        return;
      }

      setEventInfo(evData);

      const { data: reqRows } = await supabase
        .from("song_requests")
        .select("*")
        .eq("event_id", evData.id);

      if (!active) return;
      setExistingRequests(Array.isArray(reqRows) ? reqRows : []);
      setLoadingEvent(false);
    }

    if (slug) {
      loadEventAndRequests();
    }

    return () => {
      active = false;
    };
  }, [slug]);

  const existingByKey = useMemo(() => {
    const map = new Map();
    for (const row of existingRequests) {
      if (row?.spotify_track_id) {
        map.set(String(row.spotify_track_id), row);
      }
      const norm = `${String(row?.track_name || "").trim().toLowerCase()}__${String(
        row?.artist_name || ""
      )
        .trim()
        .toLowerCase()}`;
      if (norm !== "__") {
        map.set(norm, row);
      }
    }
    return map;
  }, [existingRequests]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setResults([]);
      setSearchError("");
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setSearchError("");

    const timer = setTimeout(async () => {
      try {
        const mapped = await searchCatalogTracks(q);
        if (cancelled) return;
        setResults(mapped);
        setSearchError("");
      } catch {
        if (!cancelled) {
          setSearchError("Şarkılar aranırken bir hata oluştu.");
          setResults([]);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  function handleSelectTrack(key) {
    setSubmitError("");
    if (selectedTrackKey === key) {
      setSelectedTrackKey("");
      return;
    }
    setSelectedTrackKey(key);
    setRequesterName("");
    setRequestMessage("");
  }

  function handleTogglePreview(e, key, previewUrl) {
    e.stopPropagation();
    if (!previewUrl) return;
    if (playingKey === key) {
      stopPreviewAudio();
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(previewUrl);
    audio.onended = () => setPlayingKey("");
    audio.onerror = () => setPlayingKey("");
    audioRef.current = audio;
    setPlayingKey(key);
    audio.play().catch(() => setPlayingKey(""));
  }

  async function insertSongRequest(track) {
    const cleanName = requesterName.trim() || null;
    const cleanMsg = requestMessage.trim() || null;
    const cleanPreviewUrl =
      typeof track?.preview_url === "string" ? track.preview_url.trim() || null : null;

    const combinedRequester =
      cleanName && cleanMsg
        ? `${cleanName} — "${cleanMsg}"`
        : cleanName || (cleanMsg ? `"${cleanMsg}"` : null);

    let payload = {
      event_id: eventInfo.id,
      track_name: track.track_name,
      artist_name: track.artist_name,
      artwork_url: track.artwork_url || null,
      album_art_url: track.artwork_url || null,
      preview_url: cleanPreviewUrl,
      album_name: track.album_name || null,
      spotify_track_id: track.spotify_track_id || null,
      requester_name: combinedRequester,
      message: cleanMsg,
      score: 1,
    };

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const { data, error } = await supabase
        .from("song_requests")
        .insert(payload)
        .select("*")
        .single();

      if (!error) {
        return { data, error: null };
      }

      const missingCol = extractMissingColumn(error.message);
      if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
        const nextPayload = { ...payload };
        delete nextPayload[missingCol];
        payload = nextPayload;
        continue;
      }

      return { data: null, error: error.message || "Veritabanı kayıt hatası." };
    }

    return { data: null, error: "Veritabanı şeması ile kayıt eşleştirilemedi." };
  }

  async function handleConfirmAdd(e, track, duplicateItem) {
    e.preventDefault();
    e.stopPropagation();
    if (!eventInfo || !track || submitting) return;

    if (duplicateItem) {
      setSubmitError(
        "Bu şarkı zaten listede var; istek listesine geçip oy vererek destekleyebilirsin."
      );
      return;
    }

    if (!eventInfo.is_requests_open) {
      setSubmitError("Bu etkinlik için şarkı istekleri kapatılmış.");
      return;
    }

    setSubmitting(true);
    setSubmitError("");

    const { data: inserted, error: insErr } = await insertSongRequest(track);

    setSubmitting(false);

    if (insErr) {
      setSubmitError(`Şarkı eklenemedi (${insErr}). Lütfen tekrar dene.`);
      return;
    }

    stopPreviewAudio();

    navigate(`/e/${slug}`, {
      replace: false,
      state: {
        addedTrackName: track.track_name,
        addedRequestRow: inserted || null,
      },
    });
  }

  const shellStyle = {
    width: "100%",
    maxWidth: 640,
    margin: "0 auto",
    padding: "12px 10px 44px",
    boxSizing: "border-box",
    overflowX: "clip",
  };

  if (loadingEvent) {
    return (
      <div className="page-shell" style={shellStyle}>
        <p style={{ color: "var(--text-secondary)", textAlign: "center", paddingTop: 28 }}>
          Yükleniyor...
        </p>
      </div>
    );
  }

  if (notFound || !eventInfo) {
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
        <Link
          to={`/e/${slug}`}
          className="dj-btn dj-btn-secondary"
          style={{
            textDecoration: "none",
            height: 36,
            padding: "0 12px",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontSize: "0.82rem",
          }}
        >
          <ArrowLeft size={14} />
          İstek Listesine Dön
        </Link>
      </EventHeader>

      <section className="dj-card" style={{ padding: 12, marginBottom: 12, boxSizing: "border-box" }}>
        <div style={{ position: "relative", width: "100%" }}>
          <input
            className="dj-input"
            type="text"
            autoFocus
            placeholder="Şarkı veya sanatçı ara..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: "100%",
              fontSize: "16px",
              minHeight: 42,
              paddingLeft: 36,
              paddingRight: searchQuery ? 36 : 12,
              boxSizing: "border-box",
            }}
          />
          <Search
            size={16}
            color="var(--text-secondary)"
            style={{
              position: "absolute",
              left: 11,
              top: "50%",
              transform: "translateY(-50%)",
              pointerEvents: "none",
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
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        {searchError && (
          <p style={{ margin: "10px 0 0", color: "#fda4af", fontSize: "0.84rem" }}>
            {searchError}
          </p>
        )}
      </section>

      <section style={{ display: "grid", gap: 8 }}>
        {searching ? (
          <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem", padding: "6px 4px" }}>
            Aranıyor...
          </p>
        ) : results.length === 0 ? (
          <div
            className="dj-card"
            style={{
              padding: 18,
              textAlign: "center",
              color: "var(--text-secondary)",
              fontSize: "0.88rem",
            }}
          >
            {searchQuery.trim()
              ? "Eşleşen şarkı bulunamadı."
              : "İstemek istediğin şarkıyı arat ve listeden seç."}
          </div>
        ) : (
          results.map((track, idx) => {
            const key = getTrackUniqueKey(track, idx);
            const isSelected = selectedTrackKey === key;
            const isPlaying = playingKey === key;
            const normLookup = `${String(track.track_name || "").trim().toLowerCase()}__${String(
              track.artist_name || ""
            )
              .trim()
              .toLowerCase()}`;
            const duplicateItem =
              (track.spotify_track_id && existingByKey.get(String(track.spotify_track_id))) ||
              existingByKey.get(normLookup) ||
              null;

            return (
              <Fragment key={key}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectTrack(key)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectTrack(key);
                    }
                  }}
                  className="dj-card"
                  style={{
                    padding: "9px 10px",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    cursor: "pointer",
                    minWidth: 0,
                    boxSizing: "border-box",
                    borderColor: isSelected ? "rgba(192,132,252,0.8)" : undefined,
                    background: isSelected ? "rgba(168,85,247,0.14)" : undefined,
                  }}
                >
                  {track.artwork_url ? (
                    <img
                      src={track.artwork_url}
                      alt={track.track_name}
                      loading="lazy"
                      decoding="async"
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 8,
                        objectFit: "cover",
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 8,
                        background: "rgba(255,255,255,0.06)",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Music size={17} />
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: "0.88rem",
                        lineHeight: 1.25,
                        wordBreak: "break-word",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {track.track_name}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 6,
                        marginTop: 2,
                        minWidth: 0,
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.76rem",
                          color: "var(--text-secondary)",
                          wordBreak: "break-word",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {track.artist_name}
                      </span>
                      {duplicateItem && (
                        <span
                          style={{
                            fontSize: "0.66rem",
                            fontWeight: 600,
                            padding: "1px 6px",
                            borderRadius: 999,
                            background: "rgba(192,132,252,0.16)",
                            color: "#e9d5ff",
                            flexShrink: 0,
                          }}
                        >
                          Listede ({duplicateItem.score ?? 0} oy)
                        </span>
                      )}
                    </div>
                  </div>

                  {track.preview_url && (
                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      style={{
                        width: 30,
                        height: 30,
                        padding: 0,
                        borderRadius: 8,
                        flexShrink: 0,
                        display: "grid",
                        placeItems: "center",
                      }}
                      onClick={(e) => handleTogglePreview(e, key, track.preview_url)}
                      aria-label={isPlaying ? "Durdur" : "Dinle"}
                    >
                      {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                    </button>
                  )}

                  <div
                    style={{
                      width: 22,
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                      color: isSelected ? "#c084fc" : "var(--text-secondary)",
                    }}
                  >
                    {isSelected ? <CheckCircle2 size={18} /> : <Plus size={16} />}
                  </div>
                </div>

                {isSelected && (
                  <form
                    onSubmit={(e) => handleConfirmAdd(e, track, duplicateItem)}
                    onClick={(e) => e.stopPropagation()}
                    className="dj-card"
                    style={{
                      padding: "10px 12px",
                      marginTop: -4,
                      background: duplicateItem
                        ? "rgba(250,204,21,0.08)"
                        : "rgba(168,85,247,0.08)",
                      borderColor: duplicateItem
                        ? "rgba(250,204,21,0.45)"
                        : "rgba(192,132,252,0.5)",
                      display: "grid",
                      gap: 8,
                    }}
                  >
                    {duplicateItem ? (
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                        }}
                      >
                        <div style={{ fontSize: "0.82rem", color: "#fde047", lineHeight: 1.35 }}>
                          Bu şarkı zaten listede var; oy vererek destekleyebilirsin.
                        </div>
                        <Link
                          to={`/e/${slug}`}
                          className="dj-btn dj-btn-secondary"
                          style={{
                            textDecoration: "none",
                            height: 34,
                            padding: "0 12px",
                            fontSize: "0.78rem",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            color: "#f3e8ff",
                            borderColor: "rgba(192,132,252,0.5)",
                            flexShrink: 0,
                          }}
                        >
                          <ThumbsUp size={13} />
                          Listeye Git & Oy Ver
                        </Link>
                      </div>
                    ) : (
                      <div style={{ display: "grid", gap: 8 }}>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                          <input
                            className="dj-input"
                            type="text"
                            maxLength={40}
                            placeholder="Adın / Ekibin (Opsiyonel)"
                            value={requesterName}
                            onChange={(e) => setRequesterName(e.target.value)}
                            style={{
                              flex: "1 1 150px",
                              minWidth: 0,
                              fontSize: "15px",
                              height: 36,
                              padding: "0 10px",
                            }}
                          />
                          <input
                            className="dj-input"
                            type="text"
                            maxLength={80}
                            placeholder="Kısa mesajın (Opsiyonel)"
                            value={requestMessage}
                            onChange={(e) => setRequestMessage(e.target.value)}
                            style={{
                              flex: "2 1 190px",
                              minWidth: 0,
                              fontSize: "15px",
                              height: 36,
                              padding: "0 10px",
                            }}
                          />
                        </div>

                        <div style={{ display: "flex", justifyContent: "flex-end" }}>
                          <button
                            type="submit"
                            className="dj-btn dj-btn-primary"
                            disabled={submitting}
                            style={{
                              height: 36,
                              padding: "0 14px",
                              fontSize: "0.82rem",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <Send size={13} />
                            {submitting ? "Gönderiliyor..." : "İsteği Gönder"}
                          </button>
                        </div>
                      </div>
                    )}

                    {submitError && (
                      <div style={{ color: "#fda4af", fontSize: "0.8rem" }}>
                        {submitError}
                      </div>
                    )}
                  </form>
                )}
              </Fragment>
            );
          })
        )}
      </section>
    </div>
  );
}
