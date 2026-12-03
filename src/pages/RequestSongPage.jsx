import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Search,
  Music,
  Play,
  Pause,
  CheckCircle2,
  Plus,
  X,
  Send,
  ThumbsUp,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import EventHeader from "../components/EventHeader";

const SEARCH_FUNCTION_ENDPOINT =
  "https://jnenwjhmkzlioanxhojo.supabase.co/functions/v1/search-tracks";

function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function findExistingRequest(existingList, track) {
  if (!Array.isArray(existingList) || existingList.length === 0 || !track) {
    return null;
  }

  const targetTrackId = String(track.spotify_track_id || "").trim();
  const targetName = normalizeText(track.track_name);
  const targetArtist = normalizeText(track.artist_name);

  return (
    existingList.find((row) => {
      const rowTrackId = String(row.spotify_track_id || "").trim();
      if (targetTrackId && rowTrackId && targetTrackId === rowTrackId) {
        return true;
      }
      return (
        normalizeText(row.track_name) === targetName &&
        normalizeText(row.artist_name) === targetArtist
      );
    }) || null
  );
}

function mapItunesItems(results) {
  return (Array.isArray(results) ? results : []).map((item) => ({
    spotify_track_id: item.trackId ? String(item.trackId) : null,
    track_name: item.trackName || "Bilinmeyen Parça",
    artist_name: item.artistName || "Bilinmeyen Sanatçı",
    album_name: item.collectionName || "",
    artwork_url: item.artworkUrl100 || "",
    preview_url: item.previewUrl || null,
  }));
}

async function queryDirectItunes(term, country) {
  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("term", term);
  url.searchParams.set("media", "music");
  url.searchParams.set("entity", "song");
  url.searchParams.set("limit", "15");
  if (country) {
    url.searchParams.set("country", country);
  }

  const res = await fetch(url.toString(), { method: "GET" });
  if (!res.ok) {
    throw new Error(`Şarkı arama servisi yanıt vermedi (${res.status}).`);
  }
  const data = await res.json();
  return mapItunesItems(data?.results);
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
      if (Array.isArray(fnData?.tracks) && fnData.tracks.length > 0) {
        return fnData.tracks;
      }
    }
  } catch {
    // Edge Function yanıt vermezse doğrudan iTunes denenecek
  }

  try {
    const trResults = await queryDirectItunes(trimmed, "TR");
    if (trResults.length > 0) return trResults;
    return await queryDirectItunes(trimmed);
  } catch {
    throw new Error(
      "Arama isteği engellendi veya ağ bağlantısı kurulamadı. Bağlantını kontrol edip tekrar dene."
    );
  }
}

function getTrackUniqueKey(track, index = "") {
  const base = `${track.spotify_track_id || track.track_name}-${track.artist_name}`;
  return index !== "" ? `${base}-${index}` : base;
}

function extractMissingColumn(message) {
  if (!message) return null;
  const match = message.match(/Could not find the '([^']+)' column/i);
  return match ? match[1] : null;
}

export default function RequestSongPage() {
  const { slug } = useParams();
  const navigate = useNavigate();

  const [eventInfo, setEventInfo] = useState(null);
  const [existingRequests, setExistingRequests] = useState([]);
  const [loadingEvent, setLoadingEvent] = useState(true);
  const [notFound, setNotFound] = useState(false);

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

  const stopPreviewAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingKey("");
  };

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

    async function fetchEventAndExisting() {
      setLoadingEvent(true);
      setNotFound(false);

      const { data, error } = await supabase
        .from("events")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();

      if (!active) return;

      if (error || !data) {
        setNotFound(true);
        setLoadingEvent(false);
        return;
      }

      setEventInfo(data);

      const { data: reqRows } = await supabase
        .from("song_requests")
        .select("id, track_name, artist_name, spotify_track_id, score")
        .eq("event_id", data.id);

      if (!active) return;
      setExistingRequests(reqRows || []);
      setLoadingEvent(false);
    }

    if (slug) fetchEventAndExisting();
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    stopPreviewAudio();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setResults([]);
      setSearchError("");
      setSearching(false);
      setSelectedTrackKey("");
      return;
    }

    let cancelled = false;
    setSearching(true);
    setSearchError("");

    const timer = setTimeout(async () => {
      try {
        const items = await searchTracks(trimmed);
        if (!cancelled) {
          setResults(items);
          setSearching(false);
        }
      } catch (err) {
        if (!cancelled) {
          setSearchError(err instanceof Error ? err.message : "Arama sırasında hata oluştu.");
          setResults([]);
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const existingByKey = useMemo(() => {
    const map = new Map();
    results.forEach((track, idx) => {
      const key = getTrackUniqueKey(track, idx);
      const found = findExistingRequest(existingRequests, track);
      if (found) {
        map.set(key, found);
      }
    });
    return map;
  }, [results, existingRequests]);

  function handleSelectTrack(key) {
    setSubmitError("");
    setSelectedTrackKey((prev) => {
      if (prev === key) return "";
      setRequesterName("");
      setRequestMessage("");
      return key;
    });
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
      preview_url: track.preview_url || null,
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
    padding: "14px 12px 48px",
    boxSizing: "border-box",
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
            fontSize: "0.84rem",
          }}
        >
          <ArrowLeft size={15} />
          İstek Listesine Dön
        </Link>

        <span
          className="font-mono-num"
          style={{
            fontSize: "0.72rem",
            color: "var(--text-secondary)",
          }}
        >
          YENİ İSTEK
        </span>
      </EventHeader>

      <section className="dj-card" style={{ padding: 14, marginBottom: 14 }}>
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
              minHeight: 44,
              paddingLeft: 38,
              paddingRight: searchQuery ? 38 : 12,
            }}
          />
          <Search
            size={17}
            color="var(--text-secondary)"
            style={{
              position: "absolute",
              left: 12,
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
              padding: 20,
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
            const duplicateItem = existingByKey.get(key) || null;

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
                    padding: "10px 12px",
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    cursor: "pointer",
                    minWidth: 0,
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
                        fontSize: "0.92rem",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {track.track_name}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        marginTop: 2,
                        minWidth: 0,
                      }}
                    >
                      <span
                        style={{
                          fontSize: "0.78rem",
                          color: "var(--text-secondary)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {track.artist_name}
                      </span>
                      {duplicateItem && (
                        <span
                          style={{
                            fontSize: "0.68rem",
                            fontWeight: 600,
                            padding: "1px 6px",
                            borderRadius: 999,
                            background: "rgba(192,132,252,0.16)",
                            color: "#e9d5ff",
                            whiteSpace: "nowrap",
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
                        width: 34,
                        height: 34,
                        padding: 0,
                        flexShrink: 0,
                        display: "grid",
                        placeItems: "center",
                      }}
                      onClick={(e) => handleTogglePreview(e, key, track.preview_url)}
                      aria-label={isPlaying ? "Durdur" : "Dinle"}
                    >
                      {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                    </button>
                  )}

                  <div
                    style={{
                      width: 24,
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                      color: isSelected ? "#c084fc" : "var(--text-secondary)",
                    }}
                  >
                    {isSelected ? <CheckCircle2 size={20} /> : <Plus size={18} />}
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
                        <div style={{ fontSize: "0.84rem", color: "#fde047", lineHeight: 1.35 }}>
                          Bu şarkı zaten listede var; oy vererek destekleyebilirsin.
                        </div>
                        <Link
                          to={`/e/${slug}`}
                          className="dj-btn dj-btn-secondary"
                          style={{
                            textDecoration: "none",
                            height: 36,
                            padding: "0 12px",
                            fontSize: "0.8rem",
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
                              flex: "1 1 160px",
                              minWidth: 0,
                              fontSize: "15px",
                              height: 38,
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
                              flex: "2 1 210px",
                              minWidth: 0,
                              fontSize: "15px",
                              height: 38,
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
                              height: 38,
                              padding: "0 16px",
                              fontSize: "0.84rem",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              whiteSpace: "nowrap",
                            }}
                          >
                            <Send size={14} />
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