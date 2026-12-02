import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, Copy, Check, Trash2, Upload } from "lucide-react";
import { supabase } from "../lib/supabase";
import { getEventRequestUrl } from "../lib/slug";

function toDatetimeLocalValue(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function EventManagePage() {
  const { eventId } = useParams();
  const [eventItem, setEventItem] = useState(null);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [isRequestsOpen, setIsRequestsOpen] = useState(true);
  const [syncSpotify, setSyncSpotify] = useState(false);

  async function loadAll() {
    setLoading(true);
    setError("");

    const { data: ev, error: evErr } = await supabase
      .from("events")
      .select("*")
      .eq("id", eventId)
      .single();

    if (evErr || !ev) {
      setError("Etkinlik bulunamadı.");
      setLoading(false);
      return;
    }

    setEventItem(ev);
    setTitle(ev.title || "");
    setDescription(ev.description || "");
    setCoverImageUrl(ev.cover_image_url || "");
    setStartsAt(toDatetimeLocalValue(ev.starts_at));
    setEndsAt(toDatetimeLocalValue(ev.ends_at));
    setIsRequestsOpen(Boolean(ev.is_requests_open));
    setSyncSpotify(Boolean(ev.sync_to_spotify_playlist));

    const { data: reqs } = await supabase
      .from("song_requests")
      .select("*")
      .eq("event_id", eventId)
      .order("score", { ascending: false })
      .order("created_at", { ascending: true });

    setRequests(reqs || []);
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, [eventId]);

  async function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError("");
    const ext = file.name.split(".").pop() || "png";
    const filePath = `${eventId}/${Date.now()}.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from("event-covers")
      .upload(filePath, file, { upsert: true });

    if (uploadErr) {
      setError("Görsel yüklenemedi: " + uploadErr.message);
      setUploading(false);
      return;
    }

    const { data: publicData } = supabase.storage
      .from("event-covers")
      .getPublicUrl(filePath);

    setCoverImageUrl(publicData.publicUrl);
    setUploading(false);
    setStatusMessage("Görsel yüklendi. Kaydetmeyi unutma.");
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setStatusMessage("");

    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      cover_image_url: coverImageUrl.trim() || null,
      starts_at: startsAt ? new Date(startsAt).toISOString() : null,
      ends_at: endsAt ? new Date(endsAt).toISOString() : null,
      is_requests_open: isRequestsOpen,
      sync_to_spotify_playlist: syncSpotify,
    };

    const { data, error: updErr } = await supabase
      .from("events")
      .update(payload)
      .eq("id", eventId)
      .select()
      .single();

    setSaving(false);

    if (updErr) {
      setError("Değişiklikler kaydedilemedi: " + updErr.message);
      return;
    }

    setEventItem(data);
    setStatusMessage("Etkinlik ayarları kaydedildi.");
  }

  async function handleDeleteRequest(requestId) {
    const { error: delErr } = await supabase
      .from("song_requests")
      .delete()
      .eq("id", requestId);

    if (!delErr) {
      setRequests((prev) => prev.filter((r) => r.id !== requestId));
    }
  }

  function handleCopyLink() {
    if (!eventItem) return;
    navigator.clipboard?.writeText(getEventRequestUrl(eventItem.slug));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (loading) {
    return (
      <div className="page-shell">
        <p style={{ color: "var(--text-secondary)" }}>Etkinlik bilgileri yükleniyor...</p>
      </div>
    );
  }

  if (!eventItem) {
    return (
      <div className="page-shell">
        <p style={{ color: "#fda4af" }}>{error || "Etkinlik bulunamadı."}</p>
        <Link to="/admin" className="dj-btn dj-btn-secondary" style={{ textDecoration: "none", padding: "10px 14px" }}>
          <ArrowLeft size={16} /> Admin Sayfasına Dön
        </Link>
      </div>
    );
  }

  const requestPath = `/e/${eventItem.slug}`;
  const fullUrl = getEventRequestUrl(eventItem.slug);

  return (
    <div className="page-shell">
      <header className="top-bar">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Link to="/admin" className="dj-btn dj-btn-secondary" style={{ textDecoration: "none", padding: "9px 12px" }}>
            <ArrowLeft size={16} />
          </Link>
          <div>
            <h1 style={{ margin: 0, fontSize: "1.45rem" }}>{eventItem.title} — Yönetim</h1>
            <p className="font-mono-num" style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.85rem" }}>
              /e/{eventItem.slug}
            </p>
          </div>
        </div>
      </header>

      {error && (
        <div className="dj-card" style={{ padding: 14, marginBottom: 16, borderColor: "rgba(244,63,94,0.45)", color: "#fda4af" }}>
          {error}
        </div>
      )}
      {statusMessage && (
        <div className="dj-card" style={{ padding: 14, marginBottom: 16, borderColor: "rgba(16,185,129,0.45)", color: "#6ee7b7" }}>
          {statusMessage}
        </div>
      )}

      <div className="grid-2" style={{ alignItems: "start", marginBottom: 28 }}>
        <form onSubmit={handleSave} className="dj-card" style={{ padding: 20, display: "grid", gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Etkinlik Detayları</h2>

          <div>
            <label style={{ display: "block", marginBottom: 6, fontSize: "0.88rem", color: "var(--text-secondary)" }}>
              Etkinlik Adı
            </label>
            <input
              className="dj-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div>
            <label style={{ display: "block", marginBottom: 6, fontSize: "0.88rem", color: "var(--text-secondary)" }}>
              Açıklama
            </label>
            <textarea
              className="dj-textarea"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Parti hakkında kısa bilgi..."
            />
          </div>

          <div>
            <label style={{ display: "block", marginBottom: 6, fontSize: "0.88rem", color: "var(--text-secondary)" }}>
              Logo / Görsel Yükle
            </label>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              {coverImageUrl && (
                <img
                  src={coverImageUrl}
                  alt="Etkinlik görseli"
                  style={{ width: 64, height: 64, borderRadius: 12, objectFit: "cover" }}
                />
              )}
              <label className="dj-btn dj-btn-secondary" style={{ padding: "9px 14px", fontSize: "0.88rem" }}>
                <Upload size={16} />
                {uploading ? "Yükleniyor..." : "Görsel Seç"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  style={{ display: "none" }}
                />
              </label>
            </div>
          </div>

          <div className="grid-2">
            <div>
              <label style={{ display: "block", marginBottom: 6, fontSize: "0.88rem", color: "var(--text-secondary)" }}>
                Başlama Saati
              </label>
              <input
                className="dj-input"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
              />
            </div>
            <div>
              <label style={{ display: "block", marginBottom: 6, fontSize: "0.88rem", color: "var(--text-secondary)" }}>
                Bitiş Saati
              </label>
              <input
                className="dj-input"
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
              />
            </div>
          </div>

          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={isRequestsOpen}
              onChange={(e) => setIsRequestsOpen(e.target.checked)}
            />
            <span>İstek şarkı alma durumu: {isRequestsOpen ? "Açık" : "Kapalı"}</span>
          </label>

          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={syncSpotify}
              onChange={(e) => setSyncSpotify(e.target.checked)}
            />
            <span>Gelen istek şarkıları Spotify çalma listesine aktar</span>
          </label>

          <button type="submit" className="dj-btn dj-btn-primary" disabled={saving} style={{ padding: "11px 16px" }}>
            {saving ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
          </button>
        </form>

        <div className="dj-card" style={{ padding: 20, display: "grid", gap: 14, justifyItems: "center", textAlign: "center" }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Etkinlik Karekodu</h2>
          <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.88rem" }}>
            Karekodda tıkla veya telefonla okutarak istek şarkılar sayfasını aç.
          </p>

          <a
            href={requestPath}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              background: "#ffffff",
              padding: 14,
              borderRadius: 16,
              display: "inline-flex",
            }}
          >
            <QRCodeSVG value={fullUrl} size={184} level="M" />
          </a>

          <div className="font-mono-num" style={{ fontSize: "0.82rem", color: "var(--text-secondary)", wordBreak: "break-all" }}>
            {fullUrl}
          </div>

          <button
            type="button"
            className="dj-btn dj-btn-secondary"
            onClick={handleCopyLink}
            style={{ padding: "9px 14px", fontSize: "0.88rem" }}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? "Bağlantı Kopyalandı" : "Bağlantıyı Kopyala"}
          </button>
        </div>
      </div>

      <section className="dj-card" style={{ padding: 20 }}>
        <h2 style={{ margin: "0 0 14px", fontSize: "1.1rem" }}>
          Gelen İstek Şarkılar (<span className="font-mono-num">{requests.length}</span>)
        </h2>

        {requests.length === 0 ? (
          <p style={{ color: "var(--text-secondary)", margin: 0 }}>Henüz istek şarkı yok.</p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {requests.map((req) => (
              <div
                key={req.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "10px 12px",
                  borderRadius: 12,
                  background: "#0d0f17",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span
                    className="font-mono-num"
                    style={{
                      minWidth: 42,
                      textAlign: "center",
                      padding: "4px 8px",
                      borderRadius: 8,
                      background: "rgba(168, 85, 247, 0.16)",
                      color: "#d8b4fe",
                      fontWeight: 700,
                    }}
                  >
                    {req.score}
                  </span>
                  <div>
                    <div style={{ fontWeight: 600 }}>{req.track_name}</div>
                    <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                      {req.artist_name}
                      {req.requester_name ? ` • İsteyen: ${req.requester_name}` : ""}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="dj-btn dj-btn-danger"
                  style={{ padding: "7px 11px", fontSize: "0.84rem" }}
                  onClick={() => handleDeleteRequest(req.id)}
                >
                  <Trash2 size={15} />
                  Kaldır
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}