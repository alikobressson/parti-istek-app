import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeCanvas } from "qrcode.react";
import {
  ArrowLeft,
  Printer,
  Share2,
  Copy,
  Check,
  Music,
  ListMusic,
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

  const posterUrl = useMemo(() => {
    if (typeof window === "undefined" || !slug) return "";
    return `${window.location.origin}/e/${slug}/afis`;
  }, [slug]);

  const requestsUrl = `/e/${slug}`;
  const requestSongUrl = `/e/${slug}/iste`;
  const dateLabel = formatPosterDate(eventInfo?.starts_at);

  const whatsappShareHref = useMemo(() => {
    const title = eventInfo?.title || "Ofis Partisi";
    const timePart = dateLabel ? ` (${dateLabel})` : "";
    const text = `${title}${timePart} için şarkı istek ve oylama afişi: ${posterUrl}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [eventInfo?.title, dateLabel, posterUrl]);

  function handleCopyPosterLink() {
    if (!posterUrl) return;
    navigator.clipboard?.writeText(posterUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handlePrint() {
    window.print();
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

      {/* ÜST AKSİYON ÇUBUĞU: PAYLAŞ, KOPYALA, YAZDIR */}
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
          to={requestsUrl}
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
            onClick={handleCopyPosterLink}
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
            onClick={handlePrint}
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

      {/* DİJİTAL VE BASKIYA UYGUN AFİŞ KARTI */}
      <section
        className="dj-card poster-sheet"
        style={{
          padding: "26px 22px",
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
                width: 84,
                height: 84,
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
                fontSize: "0.98rem",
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
          <QRCodeCanvas value={posterUrl || requestsUrl} size={200} />
        </div>

        <div style={{ display: "grid", gap: 4 }}>
          <div style={{ fontWeight: 700, fontSize: "1rem" }}>
            Karekod okut veya aşağıdaki bağlantılara tıkla
          </div>
          <div className="poster-muted" style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>
            Favori şarkını iste, listedeki şarkılara oy ver ve geceyi birlikte yönlendir.
          </div>
        </div>

        {/* TELEFONDAN TIKLANABİLİR DOĞRUDAN LİNKLER */}
        <div
          className="no-print"
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 10,
            paddingTop: 4,
          }}
        >
          <Link
            to={requestsUrl}
            className="dj-btn dj-btn-secondary"
            style={{
              textDecoration: "none",
              height: 42,
              padding: "0 16px",
              fontSize: "0.9rem",
              fontWeight: 700,
              borderRadius: 12,
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <ListMusic size={17} />
            İstek Listesine Git
          </Link>

          {eventInfo.is_requests_open !== false && (
            <Link
              to={requestSongUrl}
              className="dj-btn dj-btn-primary"
              style={{
                textDecoration: "none",
                height: 42,
                padding: "0 18px",
                fontSize: "0.9rem",
                fontWeight: 700,
                borderRadius: 12,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Music size={17} />
              Yeni Şarkı İste
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}