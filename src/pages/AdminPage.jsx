import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { Disc3, Plus, Settings, Trash2, ExternalLink, Music } from "lucide-react";
import { supabase } from "../lib/supabase";
import { createEventSlug, getEventRequestUrl } from "../lib/slug";

export default function AdminPage() {
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isRequestsOpen, setIsRequestsOpen] = useState(true);
  const [syncSpotify, setSyncSpotify] = useState(false);

  async function loadEvents() {
    setLoading(true);
    setError("");
    const { data, error: dbError } = await supabase
      .from("events")
      .select("*")
      .order("created_at", { ascending: false });

    if (dbError) {
      setError("Etkinlikler yüklenemedi: " + dbError.message);
    } else {
      setEvents(data || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadEvents();
  }, []);

  async function handleCreateEvent(e) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Lütfen bir etkinlik adı gir.");
      return;
    }

    setCreating(true);
    setError("");

    const slug = createEventSlug(title);
    const { data, error: insertError } = await supabase
      .from("events")
      .insert({
        title: title.trim(),
        slug,
        description: description.trim() || null,
        is_requests_open: isRequestsOpen,
        sync_to_spotify_playlist: syncSpotify,
      })
      .select()
      .single();

    setCreating(false);

    if (insertError) {
      setError("Etkinlik oluşturulamadı: " + insertError.message);
      return;
    }

    setTitle("");
    setDescription("");
    setIsRequestsOpen(true);
    setSyncSpotify(false);
    setEvents((prev) => [data, ...prev]);
  }

  async function handleDeleteEvent(eventId) {
    const confirmed = window.confirm("Bu etkinliği ve bağlı tüm istekleri silmek istediğine emin misin?");
    if (!confirmed) return;

    const { error: delError } = await supabase.from("events").delete().eq("id", eventId);
    if (delError) {
      setError("Silme işlemi başarısız: " + delError.message);
      return;
    }
    setEvents((prev) => prev.filter((item) => item.id !== eventId));
  }

  return (
    <div className="page-shell">
      <header className="top-bar">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: "rgba(168, 85, 247, 0.16)",
              border: "1px solid rgba(168, 85, 247, 0.35)",
              display: "grid",
              placeItems: "center",
              color: "#c084fc",
            }}
          >
            <Disc3 size={24} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: "1.5rem" }}>DJ Admin Paneli</h1>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
              Etkinliklerini oluştur, yönet ve karekodlarını paylaş.
            </p>
          </div>
        </div>
      </header>

      {error && (
        <div
          className="dj-card"
          style={{
            padding: 14,
            marginBottom: 18,
            borderColor: "rgba(244, 63, 94, 0.45)",
            color: "#fda4af",
          }}
        >
          {error}
        </div>
      )}

      <section className="dj-card" style={{ padding: 20, marginBottom: 28 }}>
        <h2 style={{ margin: "0 0 14px", fontSize: "1.15rem" }}>Yeni Etkinlik Oluştur</h2>
        <form onSubmit={handleCreateEvent} style={{ display: "grid", gap: 14 }}>
          <div className="grid-2">
            <div>
              <label style={{ display: "block", marginBottom: 6, fontSize: "0.88rem", color: "var(--text-secondary)" }}>
                Etkinlik Adı *
              </label>
              <input
                className="dj-input"
                type="text"
                placeholder="Örn: Cuma Gecesi Kabin Seti"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>
            <div>
              <label style={{ display: "block", marginBottom: 6, fontSize: "0.88rem", color: "var(--text-secondary)" }}>
                Kısa Açıklama
              </label>
              <input
                className="dj-input"
                type="text"
                placeholder="Örn: House, disco ve hit parçalar — sırayı oylarla sen belirle"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 20 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={isRequestsOpen}
                onChange={(e) => setIsRequestsOpen(e.target.checked)}
              />
              <span>İstek şarkı alımı açık başlasın</span>
            </label>

            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={syncSpotify}
                onChange={(e) => setSyncSpotify(e.target.checked)}
              />
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Music size={15} /> Gelen istekleri Spotify çalma listesine aktar
              </span>
            </label>
          </div>

          <div>
            <button className="dj-btn dj-btn-primary" type="submit" disabled={creating} style={{ padding: "11px 18px" }}>
              <Plus size={18} />
              {creating ? "Oluşturuluyor..." : "Etkinliği Oluştur"}
            </button>
          </div>
        </form>
      </section>

      <section>
        <h2 style={{ margin: "0 0 14px", fontSize: "1.15rem" }}>
          Etkinlikler (<span className="font-mono-num">{events.length}</span>)
        </h2>

        {loading ? (
          <p style={{ color: "var(--text-secondary)" }}>Etkinlikler yükleniyor...</p>
        ) : events.length === 0 ? (
          <div className="dj-card" style={{ padding: 24, color: "var(--text-secondary)" }}>
            Henüz etkinlik oluşturulmadı. Yukarıdaki formdan ilk partini ekleyebilirsin.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 14 }}>
            {events.map((ev) => {
              const requestPath = `/e/${ev.slug}`;
              const fullUrl = getEventRequestUrl(ev.slug);

              return (
                <div
                  key={ev.id}
                  className="dj-card"
                  style={{
                    padding: 18,
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 18,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 240, flex: 1 }}>
                    {ev.cover_image_url ? (
                      <img
                        src={ev.cover_image_url}
                        alt={ev.title}
                        style={{ width: 60, height: 60, borderRadius: 12, objectFit: "cover" }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 60,
                          height: 60,
                          borderRadius: 12,
                          background: "#1b1f30",
                          display: "grid",
                          placeItems: "center",
                          color: "#9aa2b8",
                        }}
                      >
                        <Disc3 size={26} />
                      </div>
                    )}

                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <strong className="font-display" style={{ fontSize: "1.1rem" }}>
                          {ev.title}
                        </strong>
                        <span
                          className="font-mono-num"
                          style={{
                            fontSize: "0.75rem",
                            padding: "3px 8px",
                            borderRadius: 999,
                            background: ev.is_requests_open
                              ? "rgba(16, 185, 129, 0.15)"
                              : "rgba(244, 63, 94, 0.15)",
                            color: ev.is_requests_open ? "#6ee7b7" : "#fda4af",
                          }}
                        >
                          {ev.is_requests_open ? "İSTEK AÇIK" : "İSTEK KAPALI"}
                        </span>
                      </div>

                      {ev.description && (
                        <p style={{ margin: "4px 0 6px", color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                          {ev.description}
                        </p>
                      )}

                      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                        <span className="font-mono-num">/e/{ev.slug}</span>
                        {ev.sync_to_spotify_playlist && <span>• Spotify Playlist Aktif</span>}
                      </div>
                    </div>
                  </div>

                  {/* Tıklandığında istek şarkılar sayfasını açan karekod */}
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <a
                      href={requestPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="İstek şarkılar sayfasını açmak için tıkla"
                      style={{
                        background: "#ffffff",
                        padding: 8,
                        borderRadius: 12,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <QRCodeSVG value={fullUrl} size={76} level="M" />
                    </a>

                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <button
                        type="button"
                        className="dj-btn dj-btn-secondary"
                        style={{ padding: "8px 12px", fontSize: "0.88rem" }}
                        onClick={() => navigate(`/admin/events/${ev.id}`)}
                      >
                        <Settings size={16} />
                        Yönet
                      </button>

                      <Link
                        to={requestPath}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="dj-btn dj-btn-secondary"
                        style={{ padding: "8px 12px", fontSize: "0.88rem", textDecoration: "none" }}
                      >
                        <ExternalLink size={16} />
                        İstek Ekranı
                      </Link>

                      <button
                        type="button"
                        className="dj-btn dj-btn-danger"
                        style={{ padding: "8px 12px", fontSize: "0.88rem" }}
                        onClick={() => handleDeleteEvent(ev.id)}
                      >
                        <Trash2 size={16} />
                        Sil
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}