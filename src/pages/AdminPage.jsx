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
  SlidersHorizontal,
  X,
  Save,
} from "lucide-react";
import { supabase } from "../lib/supabase";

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

function normalizeSafeHttpsUrl(rawUrl) {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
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

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingEventId, setEditingEventId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCoverUrl, setEditCoverUrl] = useState("");
  const [editRequestsOpen, setEditRequestsOpen] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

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
      setEvents(data || []);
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

  async function handleCreateEvent(e) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Etkinlik adı zorunlu.");
      return;
    }

    const safeCoverUrl = normalizeSafeHttpsUrl(coverUrl);
    if (coverUrl.trim() && !safeCoverUrl) {
      setError("Kapak görseli yalnızca geçerli bir https:// bağlantısı olmalıdır.");
      return;
    }

    setCreating(true);
    setError("");
    setNotice("");

    const slug = slugifyTitle(title.trim());

    const { data, error: insErr } = await supabase
      .from("events")
      .insert({
        title: title.trim(),
        description: description.trim() || null,
        cover_image_url: safeCoverUrl,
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
    setCoverUrl("");
    setShowCreateForm(false);
    setNotice("Yeni etkinlik oluşturuldu.");
    if (data) {
      setEvents((prev) => [data, ...prev]);
    } else {
      await loadEvents();
    }
  }

  function startEditingEvent(ev) {
    setError("");
    setNotice("");
    setEditingEventId(ev.id);
    setEditTitle(ev.title || "");
    setEditDescription(ev.description || "");
    setEditCoverUrl(ev.cover_image_url || "");
    setEditRequestsOpen(Boolean(ev.is_requests_open));
  }

  function cancelEditingEvent() {
    setEditingEventId(null);
    setEditTitle("");
    setEditDescription("");
    setEditCoverUrl("");
  }

  async function handleSaveEventEdit(e, evId) {
    e.preventDefault();
    if (!editTitle.trim()) {
      setError("Etkinlik adı zorunlu.");
      return;
    }

    const safeCoverUrl = normalizeSafeHttpsUrl(editCoverUrl);
    if (editCoverUrl.trim() && !safeCoverUrl) {
      setError("Kapak görseli yalnızca geçerli bir https:// bağlantısı olmalıdır.");
      return;
    }

    setSavingEdit(true);
    setError("");
    setNotice("");

    const updates = {
      title: editTitle.trim(),
      description: editDescription.trim() || null,
      cover_image_url: safeCoverUrl,
      is_requests_open: editRequestsOpen,
    };

    const { data, error: updErr } = await supabase
      .from("events")
      .update(updates)
      .eq("id", evId)
      .select()
      .single();

    setSavingEdit(false);

    if (updErr) {
      setError("Etkinlik bilgileri güncellenemedi.");
      return;
    }

    setEvents((prev) =>
      prev.map((item) => (item.id === evId ? (data ? data : { ...item, ...updates }) : item))
    );
    setEditingEventId(null);
    setNotice("Etkinlik bilgileri güncellendi.");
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

      <section style={{ display: "grid", gap: 14, marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Etkinliklerim</h2>

        {eventsLoading ? (
          <p style={{ color: "var(--text-secondary)" }}>Etkinlikler yükleniyor...</p>
        ) : sortedEvents.length === 0 ? (
          <div className="dj-card" style={{ padding: 20, color: "var(--text-secondary)" }}>
            Henüz etkinlik oluşturulmamış.
          </div>
        ) : (
          sortedEvents.map((ev) => {
            const shareUrl = `${window.location.origin}/e/${ev.slug}`;
            const isEditing = editingEventId === ev.id;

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
                  <div style={{ display: "flex", alignItems: "center", gap: 16, flex: 1, minWidth: 240 }}>
                    <div style={{ background: "#ffffff", padding: 8, borderRadius: 10, flexShrink: 0 }}>
                      <QRCodeCanvas value={shareUrl} size={76} />
                    </div>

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
                      {isEditing ? <X size={15} /> : <SlidersHorizontal size={15} />}
                      {isEditing ? "Kapat" : "Yönet"}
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

                {isEditing && (
                  <form
                    onSubmit={(e) => handleSaveEventEdit(e, ev.id)}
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

                    <div>
                      <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                        Kapak Görseli URL (https://)
                      </label>
                      <input
                        className="dj-input"
                        type="url"
                        placeholder="https://..."
                        value={editCoverUrl}
                        onChange={(e) => setEditCoverUrl(e.target.value)}
                      />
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
                  Kapak Görseli URL (https://)
                </label>
                <input
                  className="dj-input"
                  type="url"
                  placeholder="https://..."
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                />
              </div>

              <button type="submit" className="dj-btn dj-btn-primary" disabled={creating} style={{ padding: "11px 16px" }}>
                <PlusCircle size={18} />
                {creating ? "Oluşturuluyor..." : "Etkinliği Oluştur"}
              </button>
            </form>
          </div>
        )}
      </section>
    </div>
  );
}