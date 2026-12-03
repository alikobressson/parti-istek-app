import { useEffect, useState } from "react";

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

  return { started: false, days, hours, minutes, seconds };
}

function pad2(num) {
  return String(num).padStart(2, "0");
}

function formatTurkishDayMonthTime24(startsAt) {
  if (!startsAt) return "";
  const date = new Date(startsAt);
  if (Number.isNaN(date.getTime())) return "";

  const day = date.getDate();
  const monthName = date.toLocaleString("tr-TR", { month: "long" });
  const hours = pad2(date.getHours());
  const minutes = pad2(date.getMinutes());

  return `${day} ${monthName} ${hours}:${minutes}`;
}

export default function EventHeader({ eventInfo, statusBadge, children }) {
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

  const partyDateLabel = formatTurkishDayMonthTime24(startsAt);
  const resolvedBadge =
    statusBadge ??
    (typeof eventInfo?.is_requests_open === "boolean" ? (
      <span
        className="font-mono-num"
        style={{
          fontSize: "0.72rem",
          fontWeight: 700,
          padding: "5px 10px",
          borderRadius: 999,
          whiteSpace: "nowrap",
          flexShrink: 0,
          background: eventInfo.is_requests_open
            ? "rgba(16,185,129,0.16)"
            : "rgba(244,63,94,0.16)",
          color: eventInfo.is_requests_open ? "#6ee7b7" : "#fda4af",
          border: eventInfo.is_requests_open
            ? "1px solid rgba(16,185,129,0.32)"
            : "1px solid rgba(244,63,94,0.32)",
        }}
      >
        {eventInfo.is_requests_open ? "İSTEKLER AÇIK" : "İSTEKLER KAPALI"}
      </span>
    ) : null);

  return (
    <header
      className="dj-card"
      style={{
        padding: "14px 16px",
        marginBottom: 14,
        display: "grid",
        gap: 12,
        minWidth: 0,
      }}
    >
      {/* ÜST SATIR: SOLDA EVENT BİLGİSİ, SAĞDA İSTEKLER AÇIK/KAPALI DURUMU */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 10,
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 12,
            flex: 1,
            minWidth: 0,
          }}
        >
          {eventInfo?.cover_image_url && (
            <img
              src={eventInfo.cover_image_url}
              alt={eventInfo.title}
              style={{
                width: 60,
                height: 60,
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

            {partyDateLabel && (
              <div
                style={{
                  marginTop: 5,
                  fontSize: "0.86rem",
                  fontWeight: 500,
                  color: "#e9d5ff",
                  lineHeight: 1.3,
                }}
              >
                {partyDateLabel}
              </div>
            )}

            {eventInfo?.description && (
              <p
                style={{
                  margin: "4px 0 0",
                  fontSize: "0.82rem",
                  color: "var(--text-secondary)",
                  lineHeight: 1.35,
                }}
              >
                {eventInfo.description}
              </p>
            )}
          </div>
        </div>

        {resolvedBadge}
      </div>

      {/* ALT SATIR: SOLDA GERİ SAYIM, SAĞDA YENİ ŞARKI İSTE / AKSİYON BUTONU */}
      {(countdown || children) && (
        <div
          style={{
            paddingTop: 12,
            borderTop: "1px solid rgba(255,255,255,0.08)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            minWidth: 0,
          }}
        >
          {countdown ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                textAlign: "left",
                gap: 4,
                minWidth: 0,
              }}
            >
              <span
                className="font-mono-num"
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  color: countdown.started ? "#6ee7b7" : "#e9d5ff",
                  lineHeight: 1.2,
                }}
              >
                {countdown.started ? "Parti Başladı" : "Geri Sayım Başladı"}
              </span>

              {!countdown.started && (
                <div
                  className="font-mono-num"
                  aria-label="Etkinliğe kalan süre"
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    gap: 4,
                    fontWeight: 800,
                    fontSize: "clamp(1.1rem, 4.4vw, 1.55rem)",
                    lineHeight: 1,
                    letterSpacing: "0.03em",
                    color: "#f8fafc",
                    textShadow: "0 0 18px rgba(192,132,252,0.38)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {countdown.days > 0 && (
                    <>
                      <span>{countdown.days}g</span>
                      <span style={{ opacity: 0.45, fontSize: "0.95rem" }}>:</span>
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
          ) : (
            <div />
          )}

          {children && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: 8,
                flexShrink: 0,
              }}
            >
              {children}
            </div>
          )}
        </div>
      )}
    </header>
  );
}