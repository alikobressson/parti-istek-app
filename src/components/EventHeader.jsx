import { useEffect, useState } from "react";
import { Clock, Sparkles } from "lucide-react";

function computeRemaining(startsAt) {
  if (!startsAt) return null;
  const targetMs = new Date(startsAt).getTime();
  if (Number.isNaN(targetMs)) return null;

  const diffMs = targetMs - Date.now();
  if (diffMs <= 0) {
    return { started: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }

  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  return { started: false, days, minutes, hours, seconds };
}

function pad2(num) {
  return String(num).padStart(2, "0");
}

function formatStartLabel(startsAt) {
  if (!startsAt) return "";
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function EventHeader({ eventInfo, children }) {
  const startsAt = eventInfo?.starts_at || null;
  const [countdown, setCountdown] = useState(() => computeRemaining(startsAt));

  useEffect(() => {
    setCountdown(computeRemaining(startsAt));
    if (!startsAt) return undefined;

    const interval = setInterval(() => {
      setCountdown(computeRemaining(startsAt));
    }, 1000);

    return () => clearInterval(interval);
  }, [startsAt]);

  const startDateText = formatStartLabel(startsAt);

  return (
    <header
      className="dj-card"
      style={{
        padding: "14px 16px",
        marginBottom: 14,
        display: "grid",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
        {eventInfo?.cover_image_url && (
          <img
            src={eventInfo.cover_image_url}
            alt={eventInfo.title}
            style={{
              width: 56,
              height: 56,
              borderRadius: 12,
              objectFit: "cover",
              flexShrink: 0,
              border: "1px solid rgba(255,255,255,0.12)",
            }}
          />
        )}

        <div style={{ flex: 1, minWidth: 0 }}>
          <h1
            style={{
              margin: 0,
              fontSize: "1.18rem",
              lineHeight: 1.25,
              fontWeight: 700,
              wordBreak: "break-word",
            }}
          >
            {eventInfo?.title}
          </h1>
          {eventInfo?.description && (
            <p
              style={{
                margin: "4px 0 0",
                fontSize: "0.84rem",
                color: "var(--text-secondary)",
                lineHeight: 1.35,
              }}
            >
              {eventInfo.description}
            </p>
          )}
        </div>
      </div>

      {/* Etkinlik Başlangıç Saati ve Büyük Fontlu Geri Sayım */}
      {countdown && (
        <div
          style={{
            padding: "10px 12px",
            borderRadius: 12,
            background: countdown.started
              ? "linear-gradient(135deg, rgba(16,185,129,0.16), rgba(168,85,247,0.16))"
              : "linear-gradient(135deg, rgba(168,85,247,0.16), rgba(59,130,246,0.12))",
            border: countdown.started
              ? "1px solid rgba(16,185,129,0.4)"
              : "1px solid rgba(192,132,252,0.34)",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            {countdown.started ? (
              <Sparkles size={16} color="#6ee7b7" />
            ) : (
              <Clock size={16} color="#c084fc" />
            )}
            <div>
              <div
                className="font-mono-num"
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  color: countdown.started ? "#6ee7b7" : "#e9d5ff",
                }}
              >
                {countdown.started ? "PARTİ BAŞLADI" : "BAŞLANGICA KALAN SÜRE"}
              </div>
              {startDateText && (
                <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                  Başlangıç: {startDateText}
                </div>
              )}
            </div>
          </div>

          {!countdown.started && (
            <div
              className="font-mono-num"
              aria-label="Etkinliğe kalan süre"
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: 6,
                fontWeight: 800,
                fontSize: "clamp(1.35rem, 5vw, 1.85rem)",
                lineHeight: 1,
                letterSpacing: "0.04em",
                color: "#f8fafc",
                textShadow: "0 0 18px rgba(192,132,252,0.38)",
              }}
            >
              {countdown.days > 0 && (
                <>
                  <span>{countdown.days}g</span>
                  <span style={{ opacity: 0.45, fontSize: "1.1rem" }}>:</span>
                </>
              )}
              <span>{pad2(countdown.hours)}</span>
              <span style={{ opacity: 0.55 }}>:</span>
              <span>{pad2(countdown.minutes)}</span>
              <span style={{ opacity: 0.55 }}>:</span>
              <span style={{ color: "#e9d5ff" }}>{pad2(countdown.seconds)}</span>
            </div>
          )}
        </div>
      )}

      {children && (
        <div
          style={{
            paddingTop: 10,
            borderTop: "1px solid rgba(255,255,255,0.07)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          {children}
        </div>
      )}
    </header>
  );
}