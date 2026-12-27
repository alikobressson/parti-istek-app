import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Send, MessageSquare, CheckCircle2 } from "lucide-react";
import { supabase } from "../lib/supabase";
import EventHeader from "../components/EventHeader";

const VOTER_TOKEN_KEY = "parti_istek_voter_token_v1";
const LAST_MESSAGE_TS_KEY = "parti_istek_last_msg_ts_v1";
const COOLDOWN_MS = 60 * 1000;
const MAX_LENGTH = 160;

const TAG_OPTIONS = [
  { key: "selam", label: "Selam 👋" },
  { key: "kutlama", label: "Kutlama 🎉" },
  { key: "dogum_gunu", label: "Doğum Günü 🎂" },
  { key: "tempo", label: "Tempo / Enerji 🔥" },
  { key: "diger", label: "Diğer 💬" },
];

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

export default function EventMessagePage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const voterToken = useMemo(() => getVoterToken(), []);

  const [eventInfo, setEventInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [senderName, setSenderName] = useState("");
  const [tag, setTag] = useState("selam");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadEvent() {
      setLoading(true);
      const { data } = await supabase
        .from("events")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      if (!active) return;
      setEventInfo(data || null);
      setLoading(false);
    }
    if (slug) loadEvent();
    return () => {
      active = false;
    };
  }, [slug]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!eventInfo || submitting) return;

    const trimmed = message.trim();
    if (!trimmed) {
      setError("Lütfen DJ'e iletilecek kısa bir not yaz.");
      return;
    }
    if (trimmed.length > MAX_LENGTH) {
      setError(`Mesaj en fazla ${MAX_LENGTH} karakter olabilir.`);
      return;
    }

    try {
      const lastTs = Number(window.localStorage.getItem(LAST_MESSAGE_TS_KEY) || 0);
      const remaining = COOLDOWN_MS - (Date.now() - lastTs);
      if (remaining > 0) {
        const sec = Math.ceil(remaining / 1000);
        setError(`Yeni bir not göndermek için ${sec} saniye bekle.`);
        return;
      }
    } catch {
      // localStorage erişilemiyorsa devam et
    }

    setSubmitting(true);
    setError("");

    const { error: insErr } = await supabase.from("event_messages").insert({
      event_id: eventInfo.id,
      sender_name: senderName.trim() || null,
      tag,
      message: trimmed,
      voter_id: voterToken,
      status: "unread",
    });

    setSubmitting(false);

    if (insErr) {
      setError(`Mesaj gönderilemedi (${insErr.message}).`);
      return;
    }

    try {
      window.localStorage.setItem(LAST_MESSAGE_TS_KEY, String(Date.now()));
    } catch {
      // ignore
    }

    setSent(true);
    setMessage("");
    setTimeout(() => {
      navigate(`/e/${slug}`);
    }, 1500);
  }

  const shellStyle = {
    width: "100%",
    maxWidth: 640,
    margin: "0 auto",
    padding: "14px 12px 36px",
    boxSizing: "border-box",
  };

  if (loading) {
    return (
      <div className="page-shell" style={shellStyle}>
        <div className="dj-card" style={{ padding: 18, color: "var(--text-secondary)" }}>
          Yükleniyor...
        </div>
      </div>
    );
  }

  if (!eventInfo) {
    return (
      <div className="page-shell" style={shellStyle}>
        <div className="dj-card" style={{ padding: 20, textAlign: "center" }}>
          <h1 style={{ margin: "0 0 10px", fontSize: "1.1rem" }}>Etkinlik Bulunamadı</h1>
          <Link to="/" className="dj-btn dj-btn-primary" style={{ textDecoration: "none", padding: "10px 16px" }}>
            Ana Sayfa
          </Link>
        </div>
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
            padding: "0 10px",
            fontSize: "0.78rem",
            fontWeight: 700,
            borderRadius: 11,
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            whiteSpace: "nowrap",
          }}
        >
          <ArrowLeft size={14} />
          Listeye Dön
        </Link>
      </EventHeader>

      <section className="dj-card" style={{ padding: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
          <MessageSquare size={18} color="#c084fc" />
          <h2 style={{ margin: 0, fontSize: "1.02rem", fontWeight: 800 }}>DJ'e Not Gönder</h2>
        </div>

        {sent ? (
          <div
            style={{
              padding: "18px 14px",
              borderRadius: 12,
              background: "rgba(16,185,129,0.14)",
              border: "1px solid rgba(52,211,153,0.4)",
              color: "#6ee7b7",
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: "0.92rem",
              fontWeight: 600,
            }}
          >
            <CheckCircle2 size={20} />
            Notun DJ ekranına iletildi! Listeye yönlendiriliyorsun...
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "grid", gap: 14 }}>
            <div>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, marginBottom: 6, color: "#cbd5e1" }}>
                Kategori
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {TAG_OPTIONS.map((opt) => {
                  const active = tag === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setTag(opt.key)}
                      className="dj-btn dj-btn-secondary"
                      style={{
                        height: 32,
                        padding: "0 10px",
                        borderRadius: 999,
                        fontSize: "0.76rem",
                        fontWeight: 700,
                        borderColor: active ? "rgba(192,132,252,0.85)" : "rgba(255,255,255,0.14)",
                        background: active ? "rgba(139,92,246,0.3)" : "rgba(255,255,255,0.04)",
                        color: active ? "#f5f3ff" : "#cbd5e1",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, marginBottom: 6, color: "#cbd5e1" }}>
                İsim / Masa (Opsiyonel)
              </label>
              <input
                type="text"
                maxLength={40}
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Örn: Selin • Masa 4"
                className="dj-input"
                style={{ width: "100%", boxSizing: "border-box" }}
              />
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#cbd5e1" }}>
                  Mesajın
                </label>
                <span className="font-mono-num" style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                  {message.length}/{MAX_LENGTH}
                </span>
              </div>
              <textarea
                rows={4}
                maxLength={MAX_LENGTH}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Örn: Doğum günü kutlaması yapabilir misin, şimdiden teşekkürler!"
                className="dj-input"
                style={{ width: "100%", boxSizing: "border-box", resize: "vertical" }}
              />
            </div>

            {error && (
              <div style={{ color: "#fda4af", fontSize: "0.82rem", fontWeight: 600 }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="dj-btn dj-btn-primary"
              style={{
                height: 44,
                borderRadius: 12,
                fontSize: "0.92rem",
                fontWeight: 700,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <Send size={16} />
              {submitting ? "Gönderiliyor..." : "Notu Gönder"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}