import { useEffect, useMemo, useRef, useState } from "react";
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
  Image as ImageIcon,
  ListMusic,
  Music,
  Clock,
  Printer,
  Eraser,
  Play,
  Pause,
  CheckCircle2,
} from "lucide-react";
import { supabase } from "../lib/supabase";

const COVER_BUCKET = "event-covers";

const DJ_REACTIONS = [
  { key: "liked", emoji: "👍", label: "Beğendim" },
  { key: "disliked", emoji: "👎", label: "Beğenmedim" },
  { key: "surprised", emoji: "😮", label: "Şaşırdım" },
];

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

function toDatetimeLocalValue(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  const offsetMs = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
}

function fromDatetimeLocalValue(localValue) {
  if (!localValue) return null;
  const d = new Date(localValue);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function formatEventStartDisplay(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function uploadCoverFile(file, slug) {
  if (!file) return null;

  if (!file.type.startsWith("image/")) {
    throw new Error("Lütfen geçerli bir görsel dosyası seç.");
  }

  const maxBytes = 5 * 1024 * 1024;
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

function extractMissingColumn(message) {
  if (!message) return null;
  const match = message.match(/Could not find the '([^']+)' column/i);
  return match ? match[1] : null;
}

function getArtworkSrc(item) {
  const raw =
    item?.artwork_url ||
    item?.album_art_url ||
    item?.cover_url ||
    item?.artworkUrl ||
    "";
  return typeof raw === "string" ? raw.trim() : "";
}

function getPreviewSrc(item) {
  const raw = item?.preview_url || item?.previewUrl || "";
  return typeof raw === "string" ? raw.trim() : "";
}

function isTrackPlayed(item) {
  return Boolean(item?.is_played ?? item?.isPlayed ?? item?.played);
}

function AdminTrackArtwork({ src, alt }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        style={{
          width: 42,
          height: 42,
          borderRadius: 8,
          background: "rgba(255,255,255,0.06)",
          border: "1px solid rgba(255,255,255,0.08)",
          display: "grid",
          placeItems: "center",
          flexShrink: 0,
          color: "var(--text-secondary)",
        }}
      >
        <Music size={17} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="eager"
      decoding="async"
      onError={() => setFailed(true)}
      style={{
        width: 42,
        height: 42,
        borderRadius: 8,
        objectFit: "cover",
        display: "block",
        flexShrink: 0,
        border: "1px solid rgba(255,255,255,0.1)",
      }}
    />
  );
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

  const [openRequestsEventId, setOpenRequestsEventId] = useState(null);
  const [eventRequests, setEventRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [updatingRequestId, setUpdatingRequestId] = useState(null);
  const [playingPreviewUrl, setPlayingPreviewUrl] = useState("");

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startsAtLocal, setStartsAtLocal] = useState("");
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingEventId, setEditingEventId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editStartsAtLocal, setEditStartsAtLocal] = useState("");
  const [editExistingCoverUrl, setEditExistingCoverUrl] = useState("");
  const [editNewCoverFile, setEditNewCoverFile] = useState(null);
  const [editNewCoverPreview, setEditNewCoverPreview] = useState("");
  const [editRequestsOpen, setEditRequestsOpen] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copiedSlug, setCopiedSlug] = useState("");

  const audioRef = useRef(null);

  function stopPreviewAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingPreviewUrl("");
  }

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, []);

  function handleTogglePreview(previewUrl) {
    if (!previewUrl) return;

    if (playingPreviewUrl === previewUrl) {
      stopPreviewAudio();
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }

    const audio = new Audio(previewUrl);
    audio.onended = () => setPlayingPreviewUrl("");
    audio.onerror = () => setPlayingPreviewUrl("");
    audioRef.current = audio;
    setPlayingPreviewUrl(previewUrl);
    audio.play().catch(() => setPlayingPreviewUrl(""));
  }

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
      setEvents(data || []);
    }
    setEventsLoading(false);
  }

  useEffect(() => {
    if (session) {
      loadEvents();
    } else {
      stopPreviewAudio();
      setEvents([]);
      setEditingEventId(null);
      setShowCreateForm(false);
      setOpenRequestsEventId(null);
      setEventRequests([]);
    }
  }, [session]);

  async function loadEventRequests(eventId) {
    setLoadingRequests(true);
    setError("");

    const { data, error: reqErr } = await supabase
      .from("song_requests")
      .select("*")
      .eq("event_id", eventId)
      .order("score", { ascending: false })
      .order("created_at", { ascending: true });

    if (reqErr) {
      setError("İstek şarkılar yüklenemedi.");
      setEventRequests([]);
    } else {
      setEventRequests(data || []);
    }
    setLoadingRequests(false);
  }

  async function handleToggleEventRequestsPanel(eventId) {
    stopPreviewAudio();
    if (openRequestsEventId === eventId) {
      setOpenRequestsEventId(null);
      setEventRequests([]);
      return;
    }
    setOpenRequestsEventId(eventId);
    await loadEventRequests(eventId);
  }

  async function handleTogglePlayed(reqItem) {
    if (!reqItem?.id || updatingRequestId) return;
    setError("");
    setNotice("");
    setUpdatingRequestId(reqItem.id);

    const nextPlayed = !isTrackPlayed(reqItem);
    let payload = { is_played: nextPlayed };

    try {
      let updatedRow = { ...reqItem, is_played: nextPlayed };

      for (let attempt = 0; attempt < 2; attempt += 1) {
        const { data, error: updErr } = await supabase
          .from("song_requests")
          .update(payload)
          .eq("id", reqItem.id)
          .select("*")
          .single();

        if (!updErr) {
          updatedRow = data || updatedRow;
          break;
        }

        const missingCol = extractMissingColumn(updErr.message);
        if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
          const nextPayload = { ...payload };
          delete nextPayload[missingCol];
          payload = nextPayload;
          continue;
        }

        throw updErr;
      }

      setEventRequests((prev) =>
        prev.map((item) =>
          item.id === reqItem.id ? { ...item, ...updatedRow, is_played: nextPlayed } : item
        )
      );
      setNotice(
        nextPlayed
          ? `"${reqItem.track_name}" çalındı olarak işaretlendi.`
          : `"${reqItem.track_name}" çalındı işareti kaldırıldı.`
      );
    } catch (err) {
      setError(`Çalındı durumu güncellenemedi${err?.message ? ` (${err.message})` : ""}.`);
    } finally {
      setUpdatingRequestId(null);
    }
  }

  async function handleSetDjReaction(reqItem, reactionKey) {
    if (!reqItem || updatingRequestId) return;
    setError("");
    setUpdatingRequestId(reqItem.id);

    const currentReaction = reqItem.dj_reaction || reqItem.djReaction || null;
    const nextReaction = currentReaction === reactionKey ? null : reactionKey;

    let payload = {
      dj_reaction: nextReaction,
      dj_comment: nextReaction
        ? DJ_REACTIONS.find((r) => r.key === nextReaction)?.emoji || null
        : null,
    };

    try {
      let updatedRow = { ...reqItem, dj_reaction: nextReaction };

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const { data, error: updErr } = await supabase
          .from("song_requests")
          .update(payload)
          .eq("id", reqItem.id)
          .select("*")
          .single();

        if (!updErr) {
          updatedRow = data || updatedRow;
          break;
        }

        const missingCol = extractMissingColumn(updErr.message);
        if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
          const nextPayload = { ...payload };
          delete nextPayload[missingCol];
          payload = nextPayload;
          continue;
        }

        throw updErr;
      }

      setEventRequests((prev) =>
        prev.map((item) =>
          item.id === reqItem.id ? { ...item, ...updatedRow, dj_reaction: nextReaction } : item
        )
      );
    } catch (err) {
      setError(
        `DJ tepkisi kaydedilemedi${
          err?.message ? ` (${err.message})` : ""
        }. Gerekirse song_requests tablosuna dj_reaction kolonu ekleyin.`
      );
    } finally {
      setUpdatingRequestId(null);
    }
  }

  async function handleClearRequesterNote(reqItem) {
    if (!reqItem?.id || updatingRequestId) return;
    setError("");
    setNotice("");
    setUpdatingRequestId(reqItem.id);

    let payload = {
      requester_name: null,
      message: null,
    };

    try {
      let updatedRow = { ...reqItem, requester_name: null, message: null };

      for (let attempt = 0; attempt < 4; attempt += 1) {
        const { data, error: updErr } = await supabase
          .from("song_requests")
          .update(payload)
          .eq("id", reqItem.id)
          .select("*")
          .single();

        if (!updErr) {
          updatedRow = data || updatedRow;
          break;
        }

        const missingCol = extractMissingColumn(updErr.message);
        if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
          const nextPayload = { ...payload };
          delete nextPayload[missingCol];
          payload = nextPayload;
          continue;
        }

        throw updErr;
      }

      setEventRequests((prev) =>
        prev.map((item) =>
          item.id === reqItem.id
            ? { ...item, ...updatedRow, requester_name: null, message: null }
            : item
        )
      );
      setNotice(`"${reqItem.track_name}" şarkısındaki isim ve mesaj silindi.`);
    } catch (err) {
      setError(`İsim ve mesaj silinemedi${err?.message ? ` (${err.message})` : ""}.`);
    } finally {
      setUpdatingRequestId(null);
    }
  }

  async function handleRemoveSongRequest(requestId, trackName) {
    if (!requestId || updatingRequestId) return;
    setError("");
    setNotice("");
    setUpdatingRequestId(requestId);

    const { error: delErr } = await supabase
      .from("song_requests")
      .delete()
      .eq("id", requestId);

    setUpdatingRequestId(null);

    if (delErr) {
      setError(`"${trackName}" listeden çıkarılamadı.`);
      return;
    }

    setEventRequests((prev) => prev.filter((item) => item.id !== requestId));
    setNotice(`"${trackName}" istek listesinden çıkarıldı.`);
  }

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
    stopPreviewAudio();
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
          starts_at: fromDatetimeLocalValue(startsAtLocal),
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
      setStartsAtLocal("");
      setCoverFile(null);
      setShowCreateForm(false);
      setNotice("Yeni etkinlik oluşturuldu.");

      if (data) {
        setEvents((prev) => [data, ...prev]);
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
    setEditStartsAtLocal(toDatetimeLocalValue(ev.starts_at));
    setEditExistingCoverUrl(ev.cover_image_url || "");
    setEditNewCoverFile(null);
    setEditRequestsOpen(Boolean(ev.is_requests_open));
  }

  function cancelEditingEvent() {
    setEditingEventId(null);
    setEditTitle("");
    setEditDescription("");
    setEditStartsAtLocal("");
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
        starts_at: fromDatetimeLocalValue(editStartsAtLocal),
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
      setEditingEventId(null);
      setEditNewCoverFile(null);
      setNotice("Etkinlik bilgileri ve başlangıç saati güncellendi.");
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
    if (openRequestsEventId === evId) {
      stopPreviewAudio();
      setOpenRequestsEventId(null);
      setEventRequests([]);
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
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>Etkinliklerim</h2>
          <span className="font-mono-num" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
            {sortedEvents.length} etkinlik
          </span>
        </div>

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
            const isRequestsOpenPanel = openRequestsEventId === ev.id;
            const startLabel = formatEventStartDisplay(ev.starts_at);

            return (
              <div key={ev.id} className="dj-card" style={{ padding: 18 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
                    <div style={{ background: "#ffffff", padding: 7, borderRadius: 10, flexShrink: 0 }}>
                      <QRCodeCanvas value={shareUrl} size={72} />
                    </div>

                    {ev.cover_image_url ? (
                      <img
                        src={ev.cover_image_url}
                        alt={ev.title}
                        style={{
                          width: 72,
                          height: 72,
                          borderRadius: 10,
                          objectFit: "cover",
                          flexShrink: 0,
                          border: "1px solid rgba(255,255,255,0.1)",
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 72,
                          height: 72,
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

                    <div style={{ flex: 1, minWidth: 220 }}>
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

                      {startLabel && (
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            fontSize: "0.8rem",
                            color: "#e9d5ff",
                            marginTop: 5,
                          }}
                        >
                          <Clock size={13} color="#c084fc" />
                          Başlangıç: {startLabel}
                        </div>
                      )}

                      <div className="font-mono-num" style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginTop: 4 }}>
                        /e/{ev.slug}
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      paddingTop: 12,
                      borderTop: "1px solid rgba(255,255,255,0.07)",
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 8,
                    }}
                  >
                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      style={{
                        padding: "8px 12px",
                        fontSize: "0.85rem",
                        borderColor: isRequestsOpenPanel ? "rgba(192,132,252,0.55)" : undefined,
                      }}
                      onClick={() => handleToggleEventRequestsPanel(ev.id)}
                    >
                      <ListMusic size={15} />
                      {isRequestsOpenPanel ? "İstekleri Gizle" : "İstekleri Yönet"}
                    </button>

                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      style={{ padding: "8px 12px", fontSize: "0.85rem" }}
                      onClick={() => (isEditing ? cancelEditingEvent() : startEditingEvent(ev))}
                    >
                      {isEditing ? <X size={15} /> : <Pencil size={15} />}
                      {isEditing ? "Kapat" : "Düzenle"}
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
                      to={`/e/${ev.slug}/afis`}
                      className="dj-btn dj-btn-secondary"
                      style={{ padding: "8px 12px", fontSize: "0.85rem", textDecoration: "none" }}
                    >
                      <Printer size={15} />
                      QR Afiş
                    </Link>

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

                {isRequestsOpenPanel && (
                  <div
                    style={{
                      marginTop: 16,
                      paddingTop: 14,
                      borderTop: "1px solid rgba(255,255,255,0.08)",
                      display: "grid",
                      gap: 8,
                    }}
                  >
                    <div style={{ fontSize: "0.9rem", fontWeight: 600, color: "#e9d5ff" }}>
                      İstek Şarkılar
                    </div>

                    {loadingRequests ? (
                      <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                        İstek şarkılar yükleniyor...
                      </p>
                    ) : eventRequests.length === 0 ? (
                      <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                        Bu etkinlik için henüz şarkı isteği yok.
                      </p>
                    ) : (
                      eventRequests.map((reqItem) => {
                        const played = isTrackPlayed(reqItem);
                        const activeReaction = reqItem.dj_reaction || reqItem.djReaction || null;
                        const busy = updatingRequestId === reqItem.id;
                        const artworkSrc = getArtworkSrc(reqItem);
                        const previewSrc = getPreviewSrc(reqItem);
                        const isPlaying = Boolean(previewSrc && playingPreviewUrl === previewSrc);
                        const hasRequesterNote = Boolean(
                          String(reqItem.requester_name || "").trim() ||
                            String(reqItem.message || "").trim()
                        );
                        const noteText =
                          reqItem.requester_name &&
                          reqItem.message &&
                          !String(reqItem.requester_name).includes(String(reqItem.message))
                            ? `${reqItem.requester_name} • "${reqItem.message}"`
                            : reqItem.requester_name ||
                              (reqItem.message ? `"${reqItem.message}"` : "");

                        return (
                          <div
                            key={reqItem.id}
                            className="dj-card"
                            style={{
                              padding: "8px 10px",
                              display: "flex",
                              flexWrap: "wrap",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: 10,
                              minWidth: 0,
                              background: played
                                ? "rgba(16,185,129,0.06)"
                                : "rgba(255,255,255,0.025)",
                              borderColor: played ? "rgba(52,211,153,0.32)" : undefined,
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                                minWidth: 190,
                                flex: 1,
                              }}
                            >
                              <AdminTrackArtwork src={artworkSrc} alt={reqItem.track_name} />

                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 6,
                                    minWidth: 0,
                                  }}
                                >
                                  <span
                                    style={{
                                      fontWeight: 600,
                                      fontSize: "0.9rem",
                                      lineHeight: 1.25,
                                      whiteSpace: "nowrap",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                      color: played ? "#d1fae5" : "inherit",
                                    }}
                                  >
                                    {reqItem.track_name}
                                  </span>

                                  {played && (
                                    <span
                                      className="font-mono-num"
                                      style={{
                                        fontSize: "0.68rem",
                                        fontWeight: 700,
                                        padding: "1px 6px",
                                        borderRadius: 999,
                                        background: "rgba(16,185,129,0.18)",
                                        color: "#6ee7b7",
                                        flexShrink: 0,
                                      }}
                                    >
                                      Çalındı
                                    </span>
                                  )}

                                  {activeReaction && DJ_REACTIONS.find((r) => r.key === activeReaction) && (
                                    <span style={{ fontSize: "0.95rem", lineHeight: 1, flexShrink: 0 }}>
                                      {DJ_REACTIONS.find((r) => r.key === activeReaction).emoji}
                                    </span>
                                  )}
                                </div>

                                <div
                                  style={{
                                    fontSize: "0.76rem",
                                    color: "var(--text-secondary)",
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    marginTop: 2,
                                  }}
                                >
                                  {reqItem.artist_name} • Oy: {reqItem.score ?? 0}
                                  {noteText ? ` • ${noteText}` : ""}
                                </div>
                              </div>
                            </div>

                            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                              <button
                                type="button"
                                className="dj-btn dj-btn-secondary"
                                disabled={busy}
                                onClick={() => handleTogglePlayed(reqItem)}
                                aria-label={played ? "Çalındı işaretini kaldır" : "Çalındı olarak işaretle"}
                                title={played ? "Çalındı işaretini kaldır" : "Çalındı olarak işaretle"}
                                style={{
                                  padding: "6px 10px",
                                  height: 32,
                                  fontSize: "0.78rem",
                                  color: played ? "#6ee7b7" : "var(--text-secondary)",
                                  borderColor: played
                                    ? "rgba(52,211,153,0.65)"
                                    : "rgba(255,255,255,0.16)",
                                  background: played
                                    ? "rgba(16,185,129,0.18)"
                                    : "rgba(255,255,255,0.03)",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <CheckCircle2 size={13} />
                                <span>{played ? "Çalındı" : "Çalındı İşaretle"}</span>
                              </button>

                              {previewSrc && (
                                <button
                                  type="button"
                                  className="dj-btn dj-btn-secondary"
                                  onClick={() => handleTogglePreview(previewSrc)}
                                  aria-label={isPlaying ? "Önizlemeyi durdur" : "Önizlemeyi dinle"}
                                  title={isPlaying ? "Durdur" : "Dinle"}
                                  style={{
                                    width: 34,
                                    height: 32,
                                    padding: 0,
                                    display: "grid",
                                    placeItems: "center",
                                    borderColor: isPlaying
                                      ? "rgba(192,132,252,0.8)"
                                      : undefined,
                                    background: isPlaying
                                      ? "rgba(168,85,247,0.24)"
                                      : undefined,
                                    color: isPlaying ? "#f3e8ff" : "var(--text-secondary)",
                                  }}
                                >
                                  {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                                </button>
                              )}

                              {DJ_REACTIONS.map((rx) => {
                                const isSelected = activeReaction === rx.key;

                                return (
                                  <button
                                    key={rx.key}
                                    type="button"
                                    className="dj-btn dj-btn-secondary"
                                    disabled={busy}
                                    onClick={() => handleSetDjReaction(reqItem, rx.key)}
                                    aria-label={rx.label}
                                    title={rx.label}
                                    style={{
                                      width: 34,
                                      height: 32,
                                      padding: 0,
                                      fontSize: "0.95rem",
                                      display: "grid",
                                      placeItems: "center",
                                      borderColor: isSelected ? "rgba(192,132,252,0.8)" : undefined,
                                      background: isSelected ? "rgba(168,85,247,0.24)" : undefined,
                                    }}
                                  >
                                    {rx.emoji}
                                  </button>
                                );
                              })}

                              {hasRequesterNote && (
                                <button
                                  type="button"
                                  className="dj-btn dj-btn-secondary"
                                  disabled={busy}
                                  onClick={() => handleClearRequesterNote(reqItem)}
                                  title="Şarkıdaki isim ve mesajı sil"
                                  style={{
                                    padding: "6px 10px",
                                    fontSize: "0.78rem",
                                    color: "#fde68a",
                                    borderColor: "rgba(245,158,11,0.35)",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                  }}
                                >
                                  <Eraser size={13} />
                                  Notu Sil
                                </button>
                              )}

                              <button
                                type="button"
                                className="dj-btn dj-btn-secondary"
                                disabled={busy}
                                onClick={() => handleRemoveSongRequest(reqItem.id, reqItem.track_name)}
                                style={{
                                  padding: "6px 10px",
                                  fontSize: "0.78rem",
                                  color: "#fda4af",
                                  borderColor: "rgba(244,63,94,0.3)",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <Trash2 size={13} />
                                Listeden Çıkar
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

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

                    <div>
                      <label style={{ display: "block", marginBottom: 6, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                        Etkinlik Başlangıç Tarihi & Saati (Header geri sayımı için)
                      </label>
                      <input
                        className="dj-input"
                        type="datetime-local"
                        value={editStartsAtLocal}
                        onChange={(e) => setEditStartsAtLocal(e.target.value)}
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
                  placeholder="Örn: Ofis Yılbaşı Partisi 2026"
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
                  placeholder="Örn: Parti öncesi şarkını ekle, oyla!"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: 6, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  Etkinlik Başlangıç Tarihi & Saati (Header geri sayımı için)
                </label>
                <input
                  className="dj-input"
                  type="datetime-local"
                  value={startsAtLocal}
                  onChange={(e) => setStartsAtLocal(e.target.value)}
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
