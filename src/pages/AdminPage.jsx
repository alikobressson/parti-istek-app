import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { QRCodeCanvas } from "qrcode.react";
import {
  Disc3,
  PlusCircle,
  LogOut,
  ExternalLink,
  Copy,
  Check,
  Lock,
  Unlock,
  Trash2,
  Pencil,
  X,
  Save,
  Upload,
  ListMusic,
  Image as ImageIcon,
} from "lucide-react";
import { supabase } from "../lib/supabase";

const COVER_BUCKET = "event-covers";
const PLAYLIST_PREFS_KEY = "parti_istek_spotify_playlists_v1";

function slugifyTitle(title) {
  const trMap = {
    ç: "c",
    ğ: "g",
    ı: "i",
    i: "i",
    ö: "o",
    ş: "s",
    ü: "u",
    Ç: "c",
    Ğ: "g",
    İ: "i",
    I: "i",
    Ö: "o",
    Ş: "s",
    Ü: "u",
  };

  const base = title
    .split("")
    .map((ch) => trMap[ch] ?? ch)
    .join("")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "parti"}-${suffix}`;
}

function getDefaultPlaylistName(eventTitle) {
  const cleanTitle = (eventTitle || "Etkinlik").trim();
  return `${cleanTitle} — İstekler`;
}

function readPlaylistPrefs() {
  try {
    const raw = window.localStorage.getItem(PLAYLIST_PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePlaylistPref(eventId, playlistName) {
  try {
    const current = readPlaylistPrefs();
    current[eventId] = playlistName;
    window.localStorage.setItem(PLAYLIST_PREFS_KEY, JSON.stringify(current));
  } catch {
    // Depolama erişimi kısıtlıysa sessiz geç
  }
}

async function uploadCoverFile(file, slug) {
  if (!file) return null;

  if (!file.type.startsWith("image/")) {
    throw new Error("Lütfen geçerli bir görsel dosyası seç.");
  }

  const maxBytes = 5 * 1024 * 1024; // 5 MB
  if (file.size > maxBytes) {
    throw new Error("Görsel boyutu en fazla 5 MB olabilir.");
  }

  const extFromName = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const safeExt = extFromName.replace(/[^a-z0-9]/g, "") || "jpg";
  const filePath = `${slug}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${safeExt}`;

  const { error: uploadErr } = await supabase.storage
    .from(COVER_BUCKET)
    .upload(filePath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type,
    });

  if (uploadErr) {
    throw new Error("Görsel yüklenemedi. Supabase 'event-covers' bucket ve izinlerini kontrol et.");
  }

  const { data: pubData } = supabase.storage.from(COVER_BUCKET).getPublicUrl(filePath);
  return pubData?.publicUrl || null;
}

export default function AdminPage() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState("");

  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(false);

  // Alt kısımda açılan yeni etkinlik formu
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState("");
  const [creating, setCreating] = useState(false);

  // "Adı Değiştir" / Etkinlik düzenleme durumu
  const [editingEventId, setEditingEventId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editExistingCoverUrl, setEditExistingCoverUrl] = useState("");
  const [editNewCoverFile, setEditNewCoverFile] = useState(null);
  const [editNewCoverPreview, setEditNewCoverPreview] = useState("");
  const [editRequestsOpen, setEditRequestsOpen] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  // Spotify playlist adları ve manuel aktarım durumu
  const [playlistNames, setPlaylistNames] = useState({});
  const [exportingEventId, setExportingEventId] = useState(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copiedSlug, setCopiedSlug] = useState("");

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session ?? null);
      setAuthLoading(false);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      setAuthLoading(false);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!coverFile) {
      setCoverPreviewUrl("");
      return;
    }
    const objectUrl = URL.createObjectURL(coverFile);
    setCoverPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [coverFile]);

  useEffect(() => {
    if (!editNewCoverFile) {
      setEditNewCoverPreview("");
      return;
    }
    const objectUrl = URL.createObjectURL(editNewCoverFile);
    setEditNewCoverPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [editNewCoverFile]);

  async function loadEvents() {
    setEventsLoading(true);
    setError("");
    const { data, error: fetchErr } = await supabase
      .from("events")
      .select("*")
      .order("is_requests_open", { ascending: false })
      .order("created_at", { ascending: false });

    if (fetchErr) {
      setError("Etkinlikler yüklenemedi.");
    } else {
      const rows = data || [];
      setEvents(rows);

      const savedPrefs = readPlaylistPrefs();
      const nextNames = {};
      for (const ev of rows) {
        nextNames[ev.id] = savedPrefs[ev.id] || getDefaultPlaylistName(ev.title);
      }
      setPlaylistNames(nextNames);
    }
    setEventsLoading(false);
  }

  useEffect(() => {
    if (session) {
      loadEvents();
    } else {
      setEvents([]);
      setEditingEventId(null);
      setShowCreateForm(false);
    }
  }, [session]);

  const sortedEvents = useMemo(() => {
    return [...events].sort((a, b) => {
      if (a.is_requests_open !== b.is_requests_open) {
        return a.is_requests_open ? -1 : 1;
      }
      const dateA = new Date(a.created_at || 0).getTime();
      const dateB = new Date(b.created_at || 0).getTime();
      return dateB - dateA;
    });
  }, [events]);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError("");
    setAuthSubmitting(true);

    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInErr) {
      setAuthError("Giriş başarısız. E-posta veya şifreyi kontrol et.");
    } else {
      setPassword("");
    }
    setAuthSubmitting(false);
  }

  async function handleLogout() {
    setError("");
    setNotice("");
    await supabase.auth.signOut();
  }

  function handleCreateFileChange(e) {
    const file = e.target.files?.[0] || null;
    setCoverFile(file);
  }

  async function handleCreateEvent(e) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Etkinlik adı zorunlu.");
      return;
    }

    setCreating(true);
    setError("");
    setNotice("");

    const slug = slugifyTitle(title.trim());

    try {
      let uploadedCoverUrl = null;
      if (coverFile) {
        uploadedCoverUrl = await uploadCoverFile(coverFile, slug);
      }

      const { data, error: insErr } = await supabase
        .from("events")
        .insert({
          title: title.trim(),
          description: description.trim() || null,
          cover_image_url: uploadedCoverUrl,
          slug,
          is_requests_open: true,
        })
        .select()
        .single();

      setCreating(false);

      if (insErr) {
        setError("Etkinlik oluşturulamadı. Yetki veya bağlantı ayarını kontrol et.");
        return;
      }

      setTitle("");
      setDescription("");
      setCoverFile(null);
      setShowCreateForm(false);
      setNotice("Yeni etkinlik oluşturuldu.");

      if (data) {
        setEvents((prev) => [data, ...prev]);
        setPlaylistNames((prev) => ({
          ...prev,
          [data.id]: getDefaultPlaylistName(data.title),
        }));
      } else {
        await loadEvents();
      }
    } catch (uploadErr) {
      setCreating(false);
      setError(uploadErr.message || "Görsel yüklenirken hata oluştu.");
    }
  }

  function startEditingEvent(ev) {
    setError("");
    setNotice("");
    setEditingEventId(ev.id);
    setEditTitle(ev.title || "");
    setEditDescription(ev.description || "");
    setEditExistingCoverUrl(ev.cover_image_url || "");
    setEditNewCoverFile(null);
    setEditRequestsOpen(Boolean(ev.is_requests_open));
  }

  function cancelEditingEvent() {
    setEditingEventId(null);
    setEditTitle("");
    setEditDescription("");
    setEditExistingCoverUrl("");
    setEditNewCoverFile(null);
  }

  function handleEditFileChange(e) {
    const file = e.target.files?.[0] || null;
    setEditNewCoverFile(file);
  }

  async function handleSaveEventEdit(e, ev) {
    e.preventDefault();
    if (!editTitle.trim()) {
      setError("Etkinlik adı zorunlu.");
      return;
    }

    setSavingEdit(true);
    setError("");
    setNotice("");

    try {
      let finalCoverUrl = editExistingCoverUrl.trim() || null;
      if (editNewCoverFile) {
        finalCoverUrl = await uploadCoverFile(editNewCoverFile, ev.slug);
      }

      const updates = {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
        cover_image_url: finalCoverUrl,
        is_requests_open: editRequestsOpen,
      };

      const { data, error: updErr } = await supabase
        .from("events")
        .update(updates)
        .eq("id", ev.id)
        .select()
        .single();

      setSavingEdit(false);

      if (updErr) {
        setError("Etkinlik bilgileri güncellenemedi.");
        return;
      }

      const updatedRow = data ? data : { ...ev, ...updates };
      setEvents((prev) => prev.map((item) => (item.id === ev.id ? updatedRow : item)));
      setPlaylistNames((prev) => {
        const currentCustom = readPlaylistPrefs()[ev.id];
        if (currentCustom) return prev;
        return {
          ...prev,
          [ev.id]: getDefaultPlaylistName(updatedRow.title),
        };
      });
      setEditingEventId(null);
      setEditNewCoverFile(null);
      setNotice("Etkinlik bilgileri ve görseli güncellendi.");
    } catch (err) {
      setSavingEdit(false);
      setError(err.message || "Güncelleme sırasında hata oluştu.");
    }
  }

  async function handleToggleRequests(ev) {
    setError("");
    setNotice("");
    const nextState = !ev.is_requests_open;

    const { error: updErr } = await supabase
      .from("events")
      .update({ is_requests_open: nextState })
      .eq("id", ev.id);

    if (updErr) {
      setError("İstek durumu güncellenemedi.");
      return;
    }

    setEvents((prev) =>
      prev.map((item) => (item.id === ev.id ? { ...item, is_requests_open: nextState } : item))
    );
  }

  async function handleDeleteEvent(evId) {
    setError("");
    setNotice("");

    const { error: delErr } = await supabase.from("events").delete().eq("id", evId);

    if (delErr) {
      setError("Etkinlik silinemedi.");
      return;
    }

    if (editingEventId === evId) {
      setEditingEventId(null);
    }
    setEvents((prev) => prev.filter((item) => item.id !== evId));
    setNotice("Etkinlik silindi.");
  }

  function handleCopyLink(slug) {
    const url = `${window.location.origin}/e/${slug}`;
    navigator.clipboard?.writeText(url);
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(""), 1800);
  }

  function handlePlaylistNameChange(ev, value) {
    setPlaylistNames((prev) => ({
      ...prev,
      [ev.id]: value,
    }));
    savePlaylistPref(ev.id, value.trim() || getDefaultPlaylistName(ev.title));
  }

  async function handleExportToSpotify(ev) {
    setError("");
    setNotice("");
    setExportingEventId(ev.id);

    const targetPlaylistName =
      (playlistNames[ev.id] || "").trim() || getDefaultPlaylistName(ev.title);

    try {
      const { data: reqRows, error: reqErr } = await supabase
        .from("song_requests")
        .select("id, track_name, artist_name, spotify_track_id, score")
        .eq("event_id", ev.id)
        .order("score", { ascending: false })
        .order("created_at", { ascending: true });

      if (reqErr) {
        throw new Error("Etkinliğe ait istekler okunamadı.");
      }

      if (!reqRows || reqRows.length === 0) {
        setExportingEventId(null);
        setError("Bu etkinlikte Spotify'a aktarılacak şarkı isteği bulunmuyor.");
        return;
      }

      const { data, error: fnErr } = await supabase.functions.invoke("spotify-export", {
        body: {
          eventId: ev.id,
          eventTitle: ev.title,
          playlistName: targetPlaylistName,
          tracks: reqRows,
        },
      });

      setExportingEventId(null);

      if (fnErr) {
        setError(
          "Spotify aktarım Edge Function ('spotify-export') henüz aktif değil veya yapılandırılmamış. " +
            "Supabase'de 'spotify-export' fonksiyonunu ve Spotify token secret'larını tanımladıktan sonra tekrar dene."
        );
        return;
      }

      const addedCount = data?.addedCount ?? reqRows.length;
      const playlistUrl = data?.playlistUrl;
      setNotice(
        playlistUrl
          ? `"${targetPlaylistName}" listesine ${addedCount} şarkı aktarıldı: ${playlistUrl}`
          : `"${targetPlaylistName}" listesine ${addedCount} şarkı aktarıldı.`
      );
    } catch (err) {
      setExportingEventId(null);
      setError(err.message || "Spotify aktarımında hata oluştu.");
    }
  }

  if (authLoading) {
    return (
      <div className="page-shell">
        <p style={{ color: "var(--text-secondary)" }}>Oturum kontrol ediliyor...</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="page-shell" style={{ maxWidth: 440 }}>
        <section className="dj-card" style={{ padding: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <Disc3 size={24} color="#c084fc" />
            <h1 style={{ margin: 0, fontSize: "1.35rem" }}>DJ / Admin Girişi</h1>
          </div>
          <p style={{ margin: "0 0 18px", color: "var(--text-secondary)", fontSize: "0.9rem" }}>
            Etkinlik oluşturmak ve istek listesini yönetmek için yetkili hesabınla giriş yap.
          </p>

          {authError && (
            <div
              style={{
                padding: 11,
                borderRadius: 10,
                marginBottom: 14,
                background: "rgba(244,63,94,0.14)",
                border: "1px solid rgba(244,63,94,0.4)",
                color: "#fda4af",
                fontSize: "0.88rem",
              }}
            >
              {authError}
            </div>
          )}

          <form onSubmit={handleLogin} style={{ display: "grid", gap: 12 }}>
            <div>
              <label style={{ display: "block", marginBottom: 6, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                E-posta
              </label>
              <input
                className="dj-input"
                type="email"
                required
                autoComplete="email"
                placeholder="dj@ornek.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label style={{ display: "block", marginBottom: 6, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                Şifre
              </label>
              <input
                className="dj-input"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button
              type="submit"
              className="dj-btn dj-btn-primary"
              disabled={authSubmitting}
              style={{ padding: "11px 16px", marginTop: 4 }}
            >
              {authSubmitting ? "Giriş yapılıyor..." : "Giriş Yap"}
            </button>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <header
        className="dj-card"
        style={{
          padding: "16px 20px",
          marginBottom: 20,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Disc3 size={24} color="#c084fc" />
          <div>
            <h1 style={{ margin: 0, fontSize: "1.3rem" }}>Etkinlik Yönetim Paneli</h1>
            <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
              {session.user?.email}
            </div>
          </div>
        </div>

        <button type="button" className="dj-btn dj-btn-secondary" onClick={handleLogout} style={{ padding: "9px 14px" }}>
          <LogOut size={16} />
          Çıkış Yap
        </button>
      </header>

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

      {/* 1. Etkinlik Listesi (Açık olanlar üstte) */}
      <section style={{ display: "grid", gap: 14, marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Etkinliklerim</h2>

        {eventsLoading ? (
          <p style={{ color: "var(--text-secondary)" }}>Etkinlikler yükleniyor...</p>
        ) : sortedEvents.length === 0 ? (
          <div className="dj-card" style={{ padding: 20, color: "var(--text-secondary)" }}>
            Henüz etkinlik oluşturulmamış. Aşağıdaki butondan yeni etkinlik ekleyebilirsin.
          </div>
        ) : (
          sortedEvents.map((ev) => {
            const shareUrl = `${window.location.origin}/e/${ev.slug}`;
            const isEditing = editingEventId === ev.id;
            const currentPlaylistName =
              playlistNames[ev.id] ?? getDefaultPlaylistName(ev.title);

            return (
              <div key={ev.id} className="dj-card" style={{ padding: 18 }}>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 16,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 14, flex: 1, minWidth: 250 }}>
                    <div style={{ background: "#ffffff", padding: 7, borderRadius: 10, flexShrink: 0 }}>
                      <QRCodeCanvas value={shareUrl} size={74} />
                    </div>

                    {ev.cover_image_url ? (
                      <img
                        src={ev.cover_image_url}
                        alt={ev.title}
                        style={{
                          width: 74,
                          height: 74,
                          borderRadius: 10,
                          objectFit: "cover",
                          flexShrink: 0,
                          border: "1px solid rgba(255,255,255,0.1)",
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 74,
                          height: 74,
                          borderRadius: 10,
                          background: "rgba(255,255,255,0.04)",
                          border: "1px solid rgba(255,255,255,0.08)",
                          display: "grid",
                          placeItems: "center",
                          flexShrink: 0,
                          color: "var(--text-secondary)",
                        }}
                      >
                        <ImageIcon size={22} />
                      </div>
                    )}

                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "1.05rem" }}>{ev.title}</strong>
                        <span
                          className="font-mono-num"
                          style={{
                            fontSize: "0.72rem",
                            padding: "2px 8px",
                            borderRadius: 999,
                            background: ev.is_requests_open
                              ? "rgba(16,185,129,0.16)"
                              : "rgba(244,63,94,0.16)",
                            color: ev.is_requests_open ? "#6ee7b7" : "#fda4af",
                          }}
                        >
                          {ev.is_requests_open ? "İSTEKLER AÇIK" : "İSTEKLER KAPALI"}
                        </span>
                      </div>
                      {ev.description && (
                        <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)", marginTop: 4 }}>
                          {ev.description}
                        </div>
                      )}
                      <div className="font-mono-num" style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginTop: 4 }}>
                        /e/{ev.slug}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      style={{ padding: "8px 12px", fontSize: "0.85rem" }}
                      onClick={() => (isEditing ? cancelEditingEvent() : startEditingEvent(ev))}
                    >
                      {isEditing ? <X size={15} /> : <Pencil size={15} />}
                      {isEditing ? "Kapat" : "Adı Değiştir"}
                    </button>

                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      style={{ padding: "8px 12px", fontSize: "0.85rem" }}
                      onClick={() => handleCopyLink(ev.slug)}
                    >
                      {copiedSlug === ev.slug ? <Check size={15} /> : <Copy size={15} />}
                      {copiedSlug === ev.slug ? "Kopyalandı" : "Linki Kopyala"}
                    </button>

                    <Link
                      to={`/e/${ev.slug}`}
                      className="dj-btn dj-btn-secondary"
                      style={{ padding: "8px 12px", fontSize: "0.85rem", textDecoration: "none" }}
                    >
                      <ExternalLink size={15} />
                      Sayfayı Aç
                    </Link>

                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      style={{ padding: "8px 12px", fontSize: "0.85rem" }}
                      onClick={() => handleToggleRequests(ev)}
                    >
                      {ev.is_requests_open ? <Lock size={15} /> : <Unlock size={15} />}
                      {ev.is_requests_open ? "Kapat" : "Aç"}
                    </button>

                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      style={{ padding: "8px 12px", fontSize: "0.85rem", color: "#fda4af" }}
                      onClick={() => handleDeleteEvent(ev.id)}
                    >
                      <Trash2 size={15} />
                      Sil
                    </button>
                  </div>
                </div>

                {/* Manuel Spotify Playlist Aktarma Barı */}
                <div
                  style={{
                    marginTop: 14,
                    paddingTop: 12,
                    borderTop: "1px solid rgba(255,255,255,0.07)",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--text-secondary)", fontSize: "0.82rem" }}>
                    <ListMusic size={15} color="#1db954" />
                    <span>Spotify Playlist:</span>
                  </div>
                  <input
                    className="dj-input"
                    type="text"
                    value={currentPlaylistName}
                    onChange={(e) => handlePlaylistNameChange(ev, e.target.value)}
                    placeholder={getDefaultPlaylistName(ev.title)}
                    style={{ flex: 1, minWidth: 200, padding: "7px 10px", fontSize: "0.84rem" }}
                  />
                  <button
                    type="button"
                    className="dj-btn dj-btn-secondary"
                    disabled={exportingEventId === ev.id}
                    onClick={() => handleExportToSpotify(ev)}
                    style={{ padding: "7px 12px", fontSize: "0.84rem" }}
                  >
                    <ListMusic size={15} />
                    {exportingEventId === ev.id ? "Aktarılıyor..." : "Spotify'a Aktar"}
                  </button>
                </div>

                {/* "Adı Değiştir" / Etkinlik & Görsel Düzenleme Formu */}
                {isEditing && (
                  <form
                    onSubmit={(e) => handleSaveEventEdit(e, ev)}
                    style={{
                      marginTop: 16,
                      paddingTop: 16,
                      borderTop: "1px solid rgba(255,255,255,0.08)",
                      display: "grid",
                      gap: 12,
                    }}
                  >
                    <div>
                      <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                        Etkinlik Adı *
                      </label>
                      <input
                        className="dj-input"
                        type="text"
                        required
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                      />
                    </div>

                    <div>
                      <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                        Açıklama
                      </label>
                      <input
                        className="dj-input"
                        type="text"
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                      />
                    </div>

                    <div style={{ display: "grid", gap: 10 }}>
                      <label style={{ display: "block", fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                        Kapak Görseli (Bilgisayardan Yükle)
                      </label>

                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
                        {editNewCoverPreview ? (
                          <img
                            src={editNewCoverPreview}
                            alt="Yeni seçilen görsel"
                            style={{ width: 72, height: 72, borderRadius: 10, objectFit: "cover" }}
                          />
                        ) : editExistingCoverUrl ? (
                          <img
                            src={editExistingCoverUrl}
                            alt="Mevcut görsel"
                            style={{ width: 72, height: 72, borderRadius: 10, objectFit: "cover" }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 72,
                              height: 72,
                              borderRadius: 10,
                              background: "rgba(255,255,255,0.04)",
                              display: "grid",
                              placeItems: "center",
                              color: "var(--text-secondary)",
                              fontSize: "0.75rem",
                            }}
                          >
                            Görsel Yok
                          </div>
                        )}

                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleEditFileChange}
                            style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}
                          />
                          <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                            {editNewCoverPreview
                              ? "Yeni görsel seçildi; kaydedince yüklenecek."
                              : editExistingCoverUrl
                              ? "Mevcut kapak görseli gösteriliyor. Değiştirmek için dosya seç."
                              : "Bilgisayardan yeni bir görsel seçebilirsin (maks. 5 MB)."}
                          </span>
                        </div>
                      </div>
                    </div>

                    <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.88rem", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={editRequestsOpen}
                        onChange={(e) => setEditRequestsOpen(e.target.checked)}
                      />
                      İstek alımı açık olsun
                    </label>

                    <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        className="dj-btn dj-btn-secondary"
                        style={{ padding: "9px 14px" }}
                        onClick={cancelEditingEvent}
                      >
                        İptal
                      </button>
                      <button
                        type="submit"
                        className="dj-btn dj-btn-primary"
                        disabled={savingEdit}
                        style={{ padding: "9px 16px" }}
                      >
                        <Save size={16} />
                        {savingEdit ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })
        )}
      </section>

      {/* 2. Sayfanın Altında Butonla Açılan Yeni Etkinlik Formu */}
      <section style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "flex-start" }}>
          <button
            type="button"
            className="dj-btn dj-btn-primary"
            onClick={() => setShowCreateForm((prev) => !prev)}
            style={{ padding: "11px 18px" }}
          >
            {showCreateForm ? <X size={18} /> : <PlusCircle size={18} />}
            {showCreateForm ? "Yeni Etkinlik Formunu Kapat" : "Yeni Etkinlik Ekle"}
          </button>
        </div>

        {showCreateForm && (
          <div className="dj-card" style={{ padding: 20 }}>
            <h2 style={{ margin: "0 0 14px", fontSize: "1.1rem" }}>Yeni Etkinlik Oluştur</h2>

            <form onSubmit={handleCreateEvent} style={{ display: "grid", gap: 12 }}>
              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  Etkinlik Adı *
                </label>
                <input
                  className="dj-input"
                  type="text"
                  required
                  placeholder="Örn: Atom Yılbaşı 27"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  Açıklama (isteğe bağlı)
                </label>
                <input
                  className="dj-input"
                  type="text"
                  placeholder="Örn: Şarkını seç, oyla ve kabine yön ver"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  Kapak Görseli (Bilgisayardan Seç - maks. 5 MB)
                </label>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
                  {coverPreviewUrl && (
                    <img
                      src={coverPreviewUrl}
                      alt="Önizleme"
                      style={{ width: 64, height: 64, borderRadius: 10, objectFit: "cover" }}
                    />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCreateFileChange}
                    style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}
                  />
                </div>
              </div>

              <button type="submit" className="dj-btn dj-btn-primary" disabled={creating} style={{ padding: "11px 16px" }}>
                <Upload size={18} />
                {creating ? "Oluşturuluyor..." : "Etkinliği Oluştur"}
              </button>
            </form>
          </div>
        )}
      </section>
    </div>
  );
}