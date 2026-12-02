import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { ChevronUp, ChevronDown, Search, PlusCircle, Disc3, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import { getVoterId } from "../lib/voter";
import { searchSpotifyTracks } from "../lib/spotify";

export default function EventRequestsPage() {
  const { slug } = useParams();
  const voterId = getVoterId();

  const [eventItem, setEventItem] = useState(null);
  const [requests, setRequests] = useState([]);
  const [votedMap, setVotedMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [selectedTrack, setSelectedTrack] = useState(null);
  const [requesterName, setRequesterName] = useState("");
  const [submittingRequest, setSubmittingRequest] = useState(false);

  async function fetchRequestsAndVotes(evId) {
    const { data: reqRows } = await supabase
      .from("song_requests")
      .select("*")
      .eq("event_id", evId)
      .order("score", { ascending: false })
      .order("created_at", { ascending: true });

    const list = reqRows || [];
    setRequests(list);

    if (list.length > 0) {
      const ids = list.map((r) => r.id);
      const { data: voteRows } = await supabase
        .from("request_votes")
        .select("request_id, vote_value")
        .eq("voter_id", voterId)
        .in("request_id", ids);

      const map = {};
      (voteRows || []).forEach((v) => {
        map[v.request_id] = v.vote_value;
      });
      setVotedMap(map);
    } else {
      setVotedMap({});
    }
  }

  useEffect(() => {
    let active = true;
    let channel = null;

    async function init() {
      setLoading(true);
      setError("");

      const { data: ev, error: evErr } = await supabase
        .from("events")
        .select("*")
        .eq("slug", slug)
        .single();

      if (!active) return;

      if (evErr || !ev) {
        setError("Bu bağlantıya ait etkinlik bulunamadı.");
        setLoading(false);
        return;
      }

      setEventItem(ev);
      await fetchRequestsAndVotes(ev.id);
      if (!active) return;
      setLoading(false);

      const nextChannel = supabase
        .channel(`event-live-${ev.id}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "song_requests", filter: `event_id=eq.${ev.id}` },
          () => {
            if (active) fetchRequestsAndVotes(ev.id);
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "events", filter: `id=eq.${ev.id}` },
          (payload) => {
            if (active && payload.new) {
              setEventItem(payload.new);
            }
          }
        );

      channel = nextChannel;
      nextChannel.subscribe();
    }

    init();

    return () => {
      active = false;
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [slug, voterId]);

  async function handleVote(requestId, voteValue) {
    setNotice("");
    setError("");

    if (!eventItem?.is_requests_open) {
      setError("Bu etkinlikte istek ve oylama şu an kapalı.");
      return;
    }

    if (votedMap[requestId]) {
      setError("Bu şarkıya zaten oy verdin.");
      return;
    }

    const { error: voteErr } = await supabase.from("request_votes").insert({
      request_id: requestId,
      voter_id: voterId,
      vote_value: voteValue,
    });

    if (voteErr) {
      if (voteErr.code === "23505") {
        setVotedMap((prev) => ({ ...prev, [requestId]: voteValue }));
        setError("Bu şarkıya zaten oy verdin.");
      } else {
        setError("Oy kaydedilemedi: " + voteErr.message);
      }
      return;
    }

    setVotedMap((prev) => ({ ...prev, [requestId]: voteValue }));
    await fetchRequestsAndVotes(eventItem.id);
  }

  async function handleSearch(e) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setError("");
    try {
      const tracks = await searchSpotifyTracks(query);
      setSearchResults(tracks);
    } catch (err) {
      setError(err.message || "Şarkı aranamadı.");
    }
    setSearching(false);
  }

  async function handleAddRequest(e) {
    e.preventDefault();
    if (!selectedTrack || !eventItem) return;

    if (!eventItem.is_requests_open) {
      setError("İstek şarkı alımı şu an kapalı.");
      return;
    }

    setSubmittingRequest(true);
    setError("");
    setNotice("");

    const { data: inserted, error: insErr } = await supabase
      .from("song_requests")
      .insert({
        event_id: eventItem.id,
        spotify_track_id: selectedTrack.spotify_track_id,
        track_name: selectedTrack.track_name,
        artist_name: selectedTrack.artist_name,
        album_art_url: selectedTrack.album_art_url,
        requester_name: requesterName.trim() || null,
      })
      .select()
      .single();

    if (insErr) {
      if (insErr.code === "23505") {
        setNotice("Bu şarkı zaten listede! Dilersen oylayabilirsin.");
        setSearchOpen(false);
        setSelectedTrack(null);
        setRequesterName("");
        await fetchRequestsAndVotes(eventItem.id);
      } else {
        setError("İstek gönderilemedi: " + insErr.message);
      }
      setSubmittingRequest(false);
      return;
    }

    await supabase.from("request_votes").insert({
      request_id: inserted.id,
      voter_id: voterId,
      vote_value: 1,
    });

    setVotedMap((prev) => ({ ...prev, [inserted.id]: 1 }));
    setSubmittingRequest(false);
    setSearchOpen(false);
    setSelectedTrack(null);
    setRequesterName("");
    setQuery("");
    setSearchResults([]);
    setNotice("Şarkı isteğin listeye eklendi.");
    await fetchRequestsAndVotes(eventItem.id);
  }

  if (loading) {
    return (
      <div className="page-shell">
        <p style={{ color: "var(--text-secondary)" }}>İstek listesi yükleniyor...</p>
      </div>
    );
  }

  if (!eventItem) {
    return (
      <div className="page-shell">
        <div className="dj-card" style={{ padding: 24, color: "#fda4af" }}>
          {error || "Etkinlik bulunamadı."}
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <section className="dj-card" style={{ padding: 20, marginBottom: 20 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {eventItem.cover_image_url ? (
              <img
                src={eventItem.cover_image_url}
                alt={eventItem.title}
                style={{ width: 68, height: 68, borderRadius: 14, objectFit: "cover" }}
              />
            ) : (
              <div
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 14,
                  background: "rgba(168, 85, 247, 0.16)",
                  display: "grid",
                  placeItems: "center",
                  color: "#c084fc",
                }}
              >
                <Disc3 size={30} />
              </div>
            )}

            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <h1 style={{ margin: 0, fontSize: "1.5rem" }}>{eventItem.title}</h1>
                <span
                  className="font-mono-num"
                  style={{
                    fontSize: "0.75rem",
                    padding: "3px 9px",
                    borderRadius: 999,
                    background: eventItem.is_requests_open
                      ? "rgba(16, 185, 129, 0.16)"
                      : "rgba(244, 63, 94, 0.16)",
                    color: eventItem.is_requests_open ? "#6ee7b7" : "#fda4af",
                  }}
                >
                  {eventItem.is_requests_open ? "İSTEKLER AÇIK" : "İSTEKLER KAPALI"}
                </span>
              </div>
              {eventItem.description && (
                <p style={{ margin: "6px 0 0", color: "var(--text-secondary)", fontSize: "0.92rem" }}>
                  {eventItem.description}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            className="dj-btn dj-btn-primary"
            style={{ padding: "12px 18px" }}
            disabled={!eventItem.is_requests_open}
            onClick={() => {
              setSearchOpen((prev) => !prev);
              setSelectedTrack(null);
            }}
          >
            <PlusCircle size={18} />
            {eventItem.is_requests_open ? "Yeni İstek'te Bulun" : "İstek Alımı Kapalı"}
          </button>
        </div>
      </section>

      {error && (
        <div className="dj-card" style={{ padding: 13, marginBottom: 14, borderColor: "rgba(244,63,94,0.45)", color: "#fda4af" }}>
          {error}
        </div>
      )}
      {notice && (
        <div className="dj-card" style={{ padding: 13, marginBottom: 14, borderColor: "rgba(16,185,129,0.45)", color: "#6ee7b7" }}>
          {notice}
        </div>
      )}

      {searchOpen && eventItem.is_requests_open && (
        <section className="dj-card" style={{ padding: 20, marginBottom: 22, borderColor: "rgba(168,85,247,0.4)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Spotify'dan Şarkı Ara</h2>
            <button
              type="button"
              className="dj-btn dj-btn-secondary"
              style={{ padding: "6px 10px" }}
              onClick={() => setSearchOpen(false)}
            >
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleSearch} style={{ display: "flex", gap: 10, marginBottom: 16 }}>
            <input
              className="dj-input"
              type="text"
              placeholder="Şarkı adı veya sanatçı yaz..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="submit" className="dj-btn dj-btn-secondary" disabled={searching} style={{ padding: "0 16px" }}>
              <Search size={17} />
              {searching ? "Aranıyor..." : "Ara"}
            </button>
          </form>

          {searchResults.length > 0 && !selectedTrack && (
            <div style={{ display: "grid", gap: 8, maxHeight: 320, overflowY: "auto" }}>
              {searchResults.map((track) => (
                <button
                  key={track.spotify_track_id}
                  type="button"
                  onClick={() => setSelectedTrack(track)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    width: "100%",
                    textAlign: "left",
                    padding: 10,
                    borderRadius: 12,
                    background: "#0d0f17",
                    border: "1px solid var(--border-subtle)",
                    color: "var(--text-primary)",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    {track.album_art_url && (
                      <img
                        src={track.album_art_url}
                        alt={track.track_name}
                        style={{ width: 46, height: 46, borderRadius: 8, objectFit: "cover" }}
                      />
                    )}
                    <div>
                      <div style={{ fontWeight: 600 }}>{track.track_name}</div>
                      <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>{track.artist_name}</div>
                    </div>
                  </div>
                  <span style={{ fontSize: "0.84rem", color: "#c084fc", fontWeight: 600 }}>Seç</span>
                </button>
              ))}
            </div>
          )}

          {selectedTrack && (
            <form onSubmit={handleAddRequest} style={{ display: "grid", gap: 12, paddingTop: 6 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: 12,
                  borderRadius: 12,
                  background: "#0d0f17",
                  border: "1px solid rgba(168,85,247,0.4)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  {selectedTrack.album_art_url && (
                    <img
                      src={selectedTrack.album_art_url}
                      alt={selectedTrack.track_name}
                      style={{ width: 52, height: 52, borderRadius: 10, objectFit: "cover" }}
                    />
                  )}
                  <div>
                    <div style={{ fontWeight: 700 }}>{selectedTrack.track_name}</div>
                    <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>{selectedTrack.artist_name}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="dj-btn dj-btn-secondary"
                  style={{ padding: "6px 10px", fontSize: "0.82rem" }}
                  onClick={() => setSelectedTrack(null)}
                >
                  Değiştir
                </button>
              </div>

              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                  Adın (isteğe bağlı)
                </label>
                <input
                  className="dj-input"
                  type="text"
                  maxLength={40}
                  placeholder="Örn: Deniz (boş bırakabilirsin)"
                  value={requesterName}
                  onChange={(e) => setRequesterName(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="dj-btn dj-btn-primary"
                disabled={submittingRequest}
                style={{ padding: "11px 16px" }}
              >
                {submittingRequest ? "Ekleniyor..." : "İsteği Gönder"}
              </button>
            </form>
          )}
        </section>
      )}

      <section style={{ display: "grid", gap: 12 }}>
        {requests.length === 0 ? (
          <div className="dj-card" style={{ padding: 24, textAlign: "center", color: "var(--text-secondary)" }}>
            Henüz şarkı istenmemiş. İlk isteği sen göndermek için <strong>Yeni İstek'te Bulun</strong> butonuna bas.
          </div>
        ) : (
          requests.map((req, index) => {
            const userVote = votedMap[req.id];
            const alreadyVoted = Boolean(userVote);

            return (
              <div
                key={req.id}
                className="dj-card"
                style={{
                  padding: "14px 16px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 14,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0, flex: 1 }}>
                  <span
                    className="font-mono-num"
                    style={{
                      width: 26,
                      textAlign: "center",
                      color: index === 0 ? "#f59e0b" : "var(--text-secondary)",
                      fontWeight: 700,
                    }}
                  >
                    #{index + 1}
                  </span>

                  {req.album_art_url ? (
                    <img
                      src={req.album_art_url}
                      alt={req.track_name}
                      style={{ width: 52, height: 52, borderRadius: 10, objectFit: "cover", flexShrink: 0 }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: 10,
                        background: "#1b1f30",
                        display: "grid",
                        placeItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Disc3 size={22} />
                    </div>
                  )}

                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: "1rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {req.track_name}
                    </div>
                    <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {req.artist_name}
                      {req.requester_name ? ` • İsteyen: ${req.requester_name}` : ""}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                  <button
                    type="button"
                    aria-label="Pozitif oy ver"
                    disabled={alreadyVoted || !eventItem.is_requests_open}
                    onClick={() => handleVote(req.id, 1)}
                    className="dj-btn"
                    style={{
                      width: 38,
                      height: 38,
                      padding: 0,
                      background: userVote === 1 ? "rgba(16,185,129,0.28)" : "rgba(16,185,129,0.12)",
                      borderColor: "rgba(16,185,129,0.38)",
                      color: "#6ee7b7",
                    }}
                  >
                    <ChevronUp size={20} />
                  </button>

                  <span
                    className="font-mono-num"
                    style={{
                      minWidth: 38,
                      textAlign: "center",
                      fontWeight: 700,
                      fontSize: "1.05rem",
                      color: req.score > 0 ? "#6ee7b7" : req.score < 0 ? "#fda4af" : "var(--text-primary)",
                    }}
                  >
                    {req.score}
                  </span>

                  <button
                    type="button"
                    aria-label="Negatif oy ver"
                    disabled={alreadyVoted || !eventItem.is_requests_open}
                    onClick={() => handleVote(req.id, -1)}
                    className="dj-btn"
                    style={{
                      width: 38,
                      height: 38,
                      padding: 0,
                      background: userVote === -1 ? "rgba(244,63,94,0.28)" : "rgba(244,63,94,0.12)",
                      borderColor: "rgba(244,63,94,0.38)",
                      color: "#fda4af",
                    }}
                  >
                    <ChevronDown size={20} />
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