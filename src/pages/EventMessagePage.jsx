import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, MessageSquare, Send, CheckCircle2 } from "lucide-react";
import { supabase } from "../lib/supabase";

const VOTER_STORAGE_KEY = "dj_voter_id";

function getOrCreateVoterId() {
  try {
    const existing = window.localStorage.getItem(VOTER_STORAGE_KEY);
    if (existing && existing.trim()) {
      return existing.trim();
    }

    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `guest-${crypto.randomUUID()}`
        : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    window.localStorage.setItem(VOTER_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export default function EventMessagePage() {
  const { slug } = useParams();
  const [eventInfo, setEventInfo] = useState(null);
  const [loadingEvent, setLoadingEvent] = useState(true);

  const [senderName, setSenderName] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadEvent() {
      setLoadingEvent(true);
      const { data, error: fetchErr } = await supabase
        .from("events")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();

      if (!active) return;

      if (fetchErr) {
        setError(
          `Etkinlik yüklenemedi (${fetchErr.message}${fetchErr.code ? ` • ${fetchErr.code}` : ""}).`
        );
        setEventInfo(null);
      } else {
        setEventInfo(data || null);
      }
      setLoadingEvent(false);
    }

    if (slug) {
      loadEvent();
    } else {
      setLoadingEvent(false);
    }

    return () => {
      active = false;
    };
  }, [slug]);

  const trimmedName = senderName.trim();
  const trimmedMessage = message.trim();
  const isFormValid = trimmedName.length > 0 && trimmedMessage.length > 0;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!trimmedName) {
      setError("Lütfen adını yaz.");
      return;
    }
    if (!trimmedMessage) {
      setError("Lütfen mesajını yaz.");
      return;
    }
    if (!eventInfo?.id) {
      setError("Etkinlik bulunamadı.");
      return;
    }

    setSubmitting(true);
    const voterId = getOrCreateVoterId();

    const { error: insErr } = await supabase.from("event_messages").insert({
      event_id: eventInfo.id,
      voter_id: voterId,
      sender_name: trimmedName,
      message: trimmedMessage,
      tag: "diger",
      status: "unread",
    });
    setSubmitting(false);

    if (insErr) {
      setError(
        `Not gönderilemedi (${insErr.message}${insErr.code ? ` • ${insErr.code}` : ""}).`
      );
      return;
    }

    setSenderName("");
    setMessage("");
    setSent(true);
  }

  return (
    <div
      className="page-shell"
      style={{ maxWidth: 520, margin: "0 auto", padding: "18px 14px 40px" }}
    >
      <div style={{ marginBottom: 14 }}>
        <Link
          to={`/e/${slug}`}
          className="dj-btn dj-btn-secondary"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 12px",
            fontSize: "0.84rem",
            textDecoration: "none",
          }}
        >
          <ArrowLeft size={15} />
          Listeye Dön
        </Link>
      </div>

      <section className="dj-card" style={{ padding: 20 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 6,
          }}
        >
          <MessageSquare size={22} color="#c084fc" />
          <h1 style={{ margin: 0, fontSize: "1.2rem" }}>DJ'e Not Gönder</h1>
        </div>

        {loadingEvent ? (
          <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
            Etkinlik yükleniyor...
          </p>
        ) : !eventInfo ? (
          <p style={{ color: "#fda4af", fontSize: "0.9rem" }}>
            {error || "Etkinlik bulunamadı."}
          </p>
        ) : sent ? (
          <div
            style={{
              display: "grid",
              gap: 14,
              paddingTop: 12,
              textAlign: "center",
            }}
          >
            <CheckCircle2
              size={40}
              color="#34d399"
              style={{ margin: "0 auto" }}
            />
            <div style={{ fontSize: "1rem", fontWeight: 700, color: "#ecfdf5" }}>
              Notun DJ'e iletildi!
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: 10,
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                className="dj-btn dj-btn-secondary"
                onClick={() => {
                  setError("");
                  setSent(false);
                }}
                style={{ padding: "9px 14px", fontSize: "0.86rem" }}
              >
                Yeni Not Gönder
              </button>
              <Link
                to={`/e/${slug}`}
                className="dj-btn dj-btn-primary"
                style={{
                  padding: "9px 14px",
                  fontSize: "0.86rem",
                  textDecoration: "none",
                }}
              >
                Şarkı Listesine Dön
              </Link>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            style={{ display: "grid", gap: 14, marginTop: 12 }}
          >
            <div>
              <label
                htmlFor="dj-note-name"
                style={{
                  display: "block",
                  marginBottom: 6,
                  fontSize: "0.85rem",
                  color: "var(--text-secondary)",
                }}
              >
                Adın *
              </label>
              <input
                id="dj-note-name"
                className="dj-input"
                type="text"
                required
                maxLength={60}
                placeholder="Örn: Ahmet"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="dj-note-message"
                style={{
                  display: "block",
                  marginBottom: 6,
                  fontSize: "0.85rem",
                  color: "var(--text-secondary)",
                }}
              >
                Mesajın *
              </label>
              <textarea
                id="dj-note-message"
                className="dj-input"
                required
                rows={4}
                maxLength={300}
                placeholder="DJ'e iletmek istediğin notu yaz..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                style={{ resize: "vertical" }}
              />
            </div>

            {error && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: "rgba(244, 63, 94, 0.14)",
                  border: "1px solid rgba(244, 63, 94, 0.4)",
                  color: "#fda4af",
                  fontSize: "0.84rem",
                }}
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              className="dj-btn dj-btn-primary"
              disabled={submitting || !isFormValid}
              style={{
                padding: "11px 16px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                fontWeight: 700,
                opacity: submitting || !isFormValid ? 0.55 : 1,
                cursor: submitting || !isFormValid ? "not-allowed" : "pointer",
              }}
            >
              <Send size={15} />
              {submitting ? "Gönderiliyor..." : "Not Gönder"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}