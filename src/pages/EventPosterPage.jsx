import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeCanvas } from "qrcode.react";
import {
  ArrowLeft,
  Printer,
  Share2,
  Copy,
  Check,
  Calendar,
} from "lucide-react";
import { supabase } from "../lib/supabase";

function formatPosterDate(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("tr-TR", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function EventPosterPage() {
  const { slug } = useParams();

  const [eventInfo, setEventInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadEvent() {
      setLoading(true);
      setNotFound(false);

      const { data, error } = await supabase
        .from("events")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();

      if (!active) return;

      if (error || !data) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      setEventInfo(data);
      setLoading(false);
    }

    if (slug) {
      loadEvent();
    }

    return () => {
      active = false;
    };
  }, [slug]);

  const eventPageUrl = useMemo(() => {
    if (typeof window === "undefined" || !slug) return "";
    return `${window.location.origin}/e/${slug}`;
  }, [slug]);

  const dateLabel = formatPosterDate(eventInfo?.starts_at);

  const whatsappShareHref = useMemo(() => {
    const title = eventInfo?.title || "Ofis Partisi";
    const timePart = dateLabel ? ` • ${dateLabel}` : "";
    const text = `🎶 ${title}${timePart}\nŞarkını iste ve oy ver:\n${eventPageUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [eventInfo?.title, dateLabel, eventPageUrl]);

  function handleCopyLink() {
    if (!eventPageUrl) return;
    navigator.clipboard?.writeText(eventPageUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (loading) {
    return (
      <div className="page-shell">
        <div className="dj-card" style={{ padding: 20, color: "var(--text-secondary)" }}>
          Afiş hazırlanıyor...
        </div>
      </div>
    );
  }

  if (notFound || !eventInfo) {
    return (
      <div className="page-shell">
        <section className="dj-card" style={{ padding: 22, textAlign: "center" }}>
          <h1 style={{ margin: "0 0 10px", fontSize: "1.2rem" }}>Etkinlik Bulunamadı</h1>
          <Link
            to="/admin"
            className="dj-btn dj-btn-primary"
            style={{ textDecoration: "none", padding: "10px 16px", display: "inline-flex" }}
          >
            Admin Paneline Dön
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div className="page-shell" style={{ maxWidth: 620 }}>
      <style>{`
        @media print {
          .no-print {
            display: none !important;
          }
          body, .page-shell {
            background: #ffffff !important;
            color: #0f172a !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .poster-sheet {
            background: #ffffff !important;
            color: #0f172a !important;
            border: 2px solid #0f172a !important;
            box-shadow: none !important;
          }
          .poster-muted {
            color: #334155 !important;
          }
        }
      `}</style>

      {/* ÜST AKSİYON ÇUBUĞU */}
      <div
        className="no-print"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          marginBottom: 14,
        }}
      >
        <Link
          to={`/e/${slug}`}
          className="dj-btn dj-btn-secondary"
          style={{
            textDecoration: "none",
            height: 38,
            padding: "0 12px",
            fontSize: "0.84rem",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <ArrowLeft size={15} />
          İstek Listesi
        </Link>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <a
            href={whatsappShareHref}
            target="_blank"
            rel="noopener noreferrer"
            className="dj-btn dj-btn-primary"
            style={{
              textDecoration: "none",
              height: 38,
              padding: "0 14px",
              fontSize: "0.84rem",
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              background: "#16a34a",
              borderColor: "#16a34a",
              color: "#ffffff",
            }}
          >
            <Share2 size={15} />
            WhatsApp ile Gönder
          </a>

          <button
            type="button"
            className="dj-btn dj-btn-secondary"
            onClick={handleCopyLink}
            style={{
              height: 38,
              padding: "0 12px",
              fontSize: "0.84rem",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "Kopyalandı" : "Linki Kopyala"}
          </button>

          <button
            type="button"
            className="dj-btn dj-btn-secondary"
            onClick={() => window.print()}
            style={{
              height: 38,
              padding: "0 12px",
              fontSize: "0.84rem",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Printer size={15} />
            Yazdır
          </button>
        </div>
      </div>

      {/* BASKI AFİŞ KARTI */}
      <section
        className="dj-card poster-sheet"
        style={{
          padding: "28px 22px",
          textAlign: "center",
          display: "grid",
          gap: 18,
          background:
            "linear-gradient(165deg, rgba(168,85,247,0.16) 0%, rgba(15,23,42,0.92) 60%, rgba(236,72,153,0.12) 100%)",
          borderColor: "rgba(192,132,252,0.4)",
        }}
      >
        <div style={{ display: "grid", gap: 8, justifyItems: "center" }}>
          {eventInfo.cover_image_url && (
            <img
              src={eventInfo.cover_image_url}
              alt={eventInfo.title}
              style={{
                width: 92,
                height: 92,
                borderRadius: 18,
                objectFit: "cover",
                border: "1px solid rgba(255,255,255,0.14)",
              }}
            />
          )}

          <h1
            style={{
              margin: 0,
              fontSize: "clamp(1.5rem, 5.5vw, 2.1rem)",
              fontWeight: 800,
              lineHeight: 1.18,
            }}
          >
            {eventInfo.title}
          </h1>

          {dateLabel && (
            <div
              className="poster-muted"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                fontSize: "1rem",
                fontWeight: 600,
                color: "#e9d5ff",
              }}
            >
              <Calendar size={16} />
              <span>{dateLabel}</span>
            </div>
          )}

          {eventInfo.description && (
            <p
              className="poster-muted"
              style={{
                margin: "2px 0 0",
                maxWidth: 440,
                fontSize: "0.9rem",
                color: "var(--text-secondary)",
                lineHeight: 1.4,
              }}
            >
              {eventInfo.description}
            </p>
          )}
        </div>

        <div
          style={{
            justifySelf: "center",
            background: "#ffffff",
            padding: 16,
            borderRadius: 20,
            boxShadow: "0 12px 30px rgba(0,0,0,0.28)",
          }}
        >
          <QRCodeCanvas value={eventPageUrl || `/e/${slug}`} size={210} />
        </div>

        <div style={{ display: "grid", gap: 4 }}>
          <div style={{ fontWeight: 700, fontSize: "1.02rem" }}>
            Karekod okut, şarkını iste ve oyla!
          </div>
          <div className="poster-muted" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
            {eventPageUrl}
          </div>
        </div>
      </section>
    </div>
  );
}