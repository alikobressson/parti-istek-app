import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Search,
  Music,
  Play,
  Pause,
  Plus,
  ArrowLeft,
  CheckCircle2,
  Send,
  X,
  ThumbsUp,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import EventHeader from "../components/EventHeader";

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function hasTurkishChars(value) {
  return /[çğıöşüÇĞİÖŞÜ]/.test(String(value || ""));
}

function getTrackUniqueKey(track, index = 0) {
  if (track?.spotify_track_id) return `sp:${track.spotify_track_id}`;
  const title = normalizeText(track?.track_name);
  const artist = normalizeText(track?.artist_name);
  if (title || artist) return `ta:${title}::${artist}`;
  return `idx:${index}`;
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
  const [loadingEvent, setLoadingEvent] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [existingRequests, setExistingRequests] = useState([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState([]);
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
    let active = true;

    async function loadEventAndExisting() {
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
        .select("id, spotify_track_id, track_name, artist_name, score")
        .eq("event_id", data.id);

      if (!active) return;
      setExistingRequests(reqRows || []);
      setLoadingEvent(false);
    }

    if (slug) {
      loadEventAndExisting();
    }

    return () => {
      active = false;
      stopPreviewAudio();
    };
  }, [slug]);

  const existingByKey = useMemo(() => {
    const map = new Map();
    for (const row of existingRequests) {
      if (row.spotify_track_id) {
        map.set(`sp:${row.spotify_track_id}`, row);
      }
      const title = normalizeText(row.track_name);
      const artist = normalizeText(row.artist_name);
      if (title || artist) {
        map.set(`ta:${title}::${artist}`, row);
      }
    }
    return map;
  }, [existingRequests]);

  async function fetchSearchJson(url, signal, timeoutMs = 7000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const onAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        throw new DOMException("Aborted", "AbortError");
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }

    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
      if (signal) {
        signal.removeEventListener("abort", onAbort);
      }
    }
  }

  function mapItunesList(rawList, isTrRegion) {
    return (Array.isArray(rawList) ? rawList : []).map((item) => ({
      spotify_track_id: item.trackId ? String(item.trackId) : null,
      track_name: item.trackName || "",
      artist_name: item.artistName || "",
      album_name: item.collectionName || "",
      artwork_url: item.artworkUrl100
        ? item.artworkUrl100.replace("100x100bb", "300x300bb")
        : "",
      preview_url: item.previewUrl || "",
      _isTr: isTrRegion,
    }));
  }

  function prioritizeTurkeyTracks(tracks, queryText) {
    const qNorm = normalizeText(queryText);
    const seen = new Set();
    const deduped = [];

    for (const t of tracks) {
      const uniqueSig = `${normalizeText(t.track_name)}::${normalizeText(t.artist_name)}`;
      if (seen.has(uniqueSig)) continue;
      seen.add(uniqueSig);
      deduped.push(t);
    }

    return deduped
      .map((t, idx) => {
        let rankScore = 0;
        if (t._isTr) rankScore += 100;
        if (hasTurkishChars(t.track_name) || hasTurkishChars(t.artist_name)) rankScore += 25;
        if (qNorm && normalizeText(t.artist_name).includes(qNorm)) rankScore += 10;
        return { track: t, rankScore, idx };
      })
      .sort((a, b) => {
        if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
        return a.idx - b.idx;
      })
      .map(({ track }) => {
        const { _isTr, ...cleanTrack } = track;
        return cleanTrack;
      });
  }

  function normalizeFunctionTracks(rawTracks) {
    return (Array.isArray(rawTracks) ? rawTracks : [])
      .map((item) => {
        const rawArtwork =
          typeof item?.artwork_url === "string" ? item.artwork_url.trim() : "";
        const upgradeArtwork = rawArtwork
          ? rawArtwork.replace(/(\d+)x\1bb/i, "300x300bb")
          : "";
        return {
          spotify_track_id: item?.spotify_track_id ? String(item.spotify_track_id) : null,
          track_name: item?.track_name || "",
          artist_name: item?.artist_name || "",
          album_name: item?.album_name || "",
          artwork_url: upgradeArtwork,
          preview_url: typeof item?.preview_url === "string" ? item.preview_url.trim() : "",
        };
      })
      .filter((t) => t.track_name || t.artist_name);
  }

  async function searchViaEdgeFunction(q, signal) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const { data, error } = await supabase.functions.invoke("search-tracks", {
      body: { q },
    });

    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    if (error) {
      throw new Error(error.message || "Edge Function arama hatası");
    }

    if (data?.error && (!Array.isArray(data?.tracks) || data.tracks.length === 0)) {
      throw new Error(data.error);
    }

    return normalizeFunctionTracks(data?.tracks);
  }

  async function searchTracksWithFallback(q, signal) {
    const errors = [];

    // 1) Öncelikle Supabase Edge Function ("search-tracks") üzerinden ara (mobil ağ/CORS engellerini aşar)
    try {
      const fnTracks = await searchViaEdgeFunction(q, signal);
      if (fnTracks.length > 0) {
        return prioritizeTurkeyTracks(fnTracks, q);
      }
      return [];
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      errors.push(`Edge Function: ${err?.message || "yanıt yok"}`);
    }

    // 2) Edge Function hatası durumunda istemci tarafı yedekleri dene
    const encoded = encodeURIComponent(q);
    const collected = [];

    try {
      const trRes = await fetchSearchJson(
        `https://itunes.apple.com/search?term=${encoded}&media=music&entity=song&country=TR&limit=15`,
        signal
      );
      collected.push(...mapItunesList(trRes.results, true));
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      errors.push(`iTunes TR: ${err?.message || "yanıt yok"}`);
    }

    if (collected.length < 5) {
      try {
        const globalRes = await fetchSearchJson(
          `https://itunes.apple.com/search?term=${encoded}&media=music&entity=song&limit=15`,
          signal
        );
        collected.push(...mapItunesList(globalRes.results, false));
      } catch (err) {
        if (err?.name === "AbortError") throw err;
        errors.push(`iTunes: ${err?.message || "yanıt yok"}`);
      }
    }

    if (collected.length > 0) {
      return prioritizeTurkeyTracks(collected, q);
    }

    try {
      const deezerRes = await fetchSearchJson(
        `https://api.deezer.com/search?q=${encoded}&limit=15`,
        signal
      );
      const dzMapped = (deezerRes.data || []).map((item) => ({
        spotify_track_id: item.id ? `dz_${item.id}` : null,
        track_name: item.title || item.title_short || "",
        artist_name: item.artist?.name || "",
        album_name: item.album?.title || "",
        artwork_url:
          item.album?.cover_medium ||
          item.album?.cover_big ||
          item.album?.cover_small ||
          "",
        preview_url: item.preview || "",
        _isTr: false,
      }));
      return prioritizeTurkeyTracks(dzMapped, q);
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      errors.push(`Deezer: ${err?.message || "yanıt yok"}`);
    }

    throw new Error(errors.join(" / ") || "Servislere ulaşılamadı");
  }

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setResults([]);
      setSearchError("");
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError("");
      try {
        const mapped = await searchTracksWithFallback(q, controller.signal);
        if (controller.signal.aborted) return;
        setResults(mapped);
      } catch (err) {
        if (err?.name !== "AbortError" && !controller.signal.aborted) {
          setResults([]);
          setSearchError(
            `Şarkı araması yapılamadı (${err?.message || "bağlantı hatası"}). Tekrar dene.`
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 320);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [searchQuery]);

  function handleSelectTrack(key) {
    setSubmitError("");
    setSelectedTrackKey((prev) => (prev === key ? "" : key));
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
        <div
          style={{
            width: "100%",
            display: "flex",
            justifyContent: "flex-end",
          }}
        >
          <Link
            to={`/e/${slug}`}
            className="dj-btn dj-btn-primary"
            style={{
              textDecoration: "none",
              height: 40,
              padding: "0 16px",
              borderRadius: 12,
              display: "inline-flex",
              alignItems: "center",
              gap: 7,
              fontSize: "0.86rem",
              fontWeight: 700,
              color: "#ffffff",
              background: "linear-gradient(135deg, #a855f7 0%, #7e22ce 100%)",
              border: "1px solid rgba(216,180,254,0.55)",
              boxShadow: "0 6px 18px rgba(126,34,206,0.35)",
              whiteSpace: "nowrap",
            }}
          >
            <ArrowLeft size={15} />
            İstek Listesine Dön
          </Link>
        </div>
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