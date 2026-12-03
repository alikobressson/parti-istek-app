import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeCanvas } from "qrcode.react";
import {
  ArrowLeft,
  Printer,
  Download,
  Copy,
  Check,
  Music,
  Sparkles,
  Calendar,
} from "lucide-react";
import { supabase } from "../lib/supabase";

function pad2(num) {
  return String(num).padStart(2, "0");
}

function formatTurkishDateTime(startsAt) {
  if (!startsAt) return "";
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return "";
  const day = date.getDate();
  const monthName = date.toLocaleString("tr-TR", { month: "long" });
  const hours = pad2(date.getHours());
  const minutes = pad2(date.getMinutes());
  return `${day} ${monthName} • ${hours}:${minutes}`;
}

export default function EventPosterPage() {
  const { slug } = useParams();
  const qrWrapperRef = useRef(null);

  const [eventInfo, setEventInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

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

  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/e/${slug}` : `/e/${slug}`;
  const dateLabel = formatTurkishDateTime(eventInfo?.starts_at);

  function handleCopyLink() {
    navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handlePrint() {
    window.print();
  }

  function handleDownloadQrPng() {
    const canvas = qrWrapperRef.current?.querySelector("canvas");
    if (!canvas || downloading) return;
    setDownloading(true);
    try {
      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.download = `${slug || "etkinlik"}-karekod.png`;
      link.href = dataUrl;
      link.click();
    } finally {
      setDownloading(false);
    }
  }

  if (loading) {
    return (
      <div className="page-shell" style={{ maxWidth: 560, margin: "0 auto", padding: "24px 14px" }}>
        <p style={{ color: "var(--text-secondary)", textAlign: "center" }}>
          Afiş hazırlanıyor...
        </p>
      </div>
    );
  }

  if (notFound || !eventInfo) {
    return (
      <div className="page-shell" style={{ maxWidth: 560, margin: "0 auto", padding: "24px 14px" }}>
        <section className="dj-card" style={{ padding: 20, textAlign: "center" }}>
          <h1 style={{ margin: "0 0 12px", fontSize: "1.15rem" }}>Etkinlik Bulunamadı</h1>
          <Link
            to="/admin"
            className="dj-btn dj-btn-primary"
            style={{ textDecoration: "none", padding: "10px 16px", display: "inline-flex", gap: 6 }}
          >
            <ArrowLeft size={16} />
            Admin Paneline Dön
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        padding: "18px 14px 42px",
        background:
          "radial-gradient(circle at top, rgba(168,85,247,0.22), rgba(15,23,42,0.98) 60%)",
        color: "#f8fafc",
        boxSizing: "border-box",
      }}
    >
      <style>{`
        @media print {
          .no-print {
            display: none !important;
          }
          body {
            background: #ffffff !important;
            margin: 0 !important;
          }
          .poster-outer {
            padding: 0 !important;
            background: #ffffff !important;
          }
          .poster-sheet {
            box-shadow: none !important;
            border: 2px solid #1e1b4b !important;
            max-width: 100% !important;
            background: #ffffff !important;
            color: #0f172a !important;
          }
          .poster-muted {
            color: #475569 !important;
          }
          .poster-pill {
            background: #f3e8ff !important;
            color: #581c87 !important;
            border-color: #d8b4fe !important;
          }
        }
      `}</style>

      <div className="poster-outer" style={{ maxWidth: 540, margin: "0 auto" }}>
        {/* EKRAN AKSİYON BAR (YAZDIRMADA GİZLENİR) */}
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
            to="/admin"
            className="dj-btn dj-btn-secondary"
            style={{
              textDecoration: "none",
              height: 36,
              padding: "0 12px",
              fontSize: "0.84rem",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <ArrowLeft size={15} />
            Admin Panel
          </Link>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              className="dj-btn dj-btn-secondary"
              onClick={handleCopyLink}
              style={{
                height: 36,
                padding: "0 12px",
                fontSize: "0.82rem",
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? "Link Kopyalandı" : "Linki Kopyala"}
            </button>

            <button
              type="button"
              className="dj-btn dj-btn-secondary"
              onClick={handleDownloadQrPng}
              disabled={downloading}
              style={{
                height: 36,
                padding: "0 12px",
                fontSize: "0.82rem",
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <Download size={14} />
              QR İndir
            </button>

            <button
              type="button"
              className="dj-btn dj-btn-primary"
              onClick={handlePrint}
              style={{
                height: 36,
                padding: "0 14px",
                fontSize: "0.84rem",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Printer size={15} />
              Yazdır / PDF
            </button>
          </div>
        </div>

        {/* POSTER / AFİŞ KARTI */}
        <article
          className="poster-sheet"
          style={{
            borderRadius: 24,
            padding: "28px 24px",
            background:
              "linear-gradient(165deg, rgba(30,27,75,0.95) 0%, rgba(15,23,42,0.98) 55%, rgba(59,7,100,0.85) 100%)",
            border: "1px solid rgba(192,132,252,0.42)",
            boxShadow: "0 20px 50px rgba(0,0,0,0.45)",
            textAlign: "center",
            display: "grid",
            gap: 18,
          }}
        >
          <div style={{ display: "flex", justifyContent: "center" }}>
            <span
              className="poster-pill font-mono-num"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 12px",
                borderRadius: 999,
                fontSize: "0.72rem",
                fontWeight: 700,
                letterSpacing: "0.08em",
                background: "rgba(192,132,252,0.16)",
                border: "1px solid rgba(192,132,252,0.38)",
                color: "#f3e8ff",
              }}
            >
              <Sparkles size={13} />
              OFİS PARTİSİ • İSTEK KABİNİ
            </span>
          </div>

          {/* LOGO / KAPAK + ETKİNLİK ADI */}
          <div style={{ display: "grid", gap: 10, justifyItems: "center" }}>
            {eventInfo.cover_image_url ? (
              <img
                src={eventInfo.cover_image_url}
                alt={eventInfo.title}
                style={{
                  width: 88,
                  height: 88,
                  borderRadius: 20,
                  objectFit: "cover",
                  border: "2px solid rgba(255,255,255,0.2)",
                  boxShadow: "0 10px 24px rgba(0,0,0,0.35)",
                }}
              />
            ) : (
              <div
                style={{
                  width: 80,
                  height: 80,
                  borderRadius: 20,
                  background: "rgba(192,132,252,0.16)",
                  border: "1px solid rgba(192,132,252,0.35)",
                  display: "grid",
                  placeItems: "center",
                  color: "#e9d5ff",
                }}
              >
                <Music size={34} />
              </div>
            )}

            <h1
              style={{
                margin: 0,
                fontSize: "clamp(1.55rem, 5vw, 2.05rem)",
                lineHeight: 1.18,
                fontWeight: 800,
                letterSpacing: "-0.01em",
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
                  fontSize: "0.9rem",
                  fontWeight: 600,
                  color: "#e9d5ff",
                }}
              >
                <Calendar size={15} />
                {dateLabel}
              </div>
            )}
          </div>

          {/* KAREKOD KUTUSU */}
          <div style={{ display: "grid", gap: 10, justifyItems: "center" }}>
            <div
              ref={qrWrapperRef}
              style={{
                background: "#ffffff",
                padding: 16,
                borderRadius: 20,
                boxShadow: "0 12px 28px rgba(0,0,0,0.35)",
                display: "inline-grid",
                placeItems: "center",
              }}
            >
              <QRCodeCanvas
                value={shareUrl}
                size={210}
                bgColor="#ffffff"
                fgColor="#090d16"
                level="M"
              />
            </div>

            <div
              style={{
                fontSize: "1.02rem",
                fontWeight: 700,
                lineHeight: 1.35,
              }}
            >
              İstek şarkı göndermek için karekodu okut!
            </div>

            <p
              className="poster-muted"
              style={{
                margin: 0,
                maxWidth: 400,
                fontSize: "0.88rem",
                lineHeight: 1.45,
                color: "var(--text-secondary)",
              }}
            >
              Telefonunun kamerasını okut, favori şarkını ekle ve ekibinin isteklerine oy ver.
              Zirvedeki parçalar partide çalsın!
            </p>
          </div>

          {/* ALT KISA LİNK */}
          <div
            className="poster-muted font-mono-num"
            style={{
              paddingTop: 12,
              borderTop: "1px dashed rgba(192,132,252,0.3)",
              fontSize: "0.78rem",
              color: "var(--text-secondary)",
              wordBreak: "break-all",
            }}
          >
            {shareUrl}
          </div>
        </article>
      </div>
    </div>
  );
}