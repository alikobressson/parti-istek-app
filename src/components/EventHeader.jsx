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

export default function EventHeader({ eventInfo, rightTopSlot, children }) {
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

  return (
    <header
      className="dj-card"
      style={{
        padding: "16px 18px",
        marginBottom: 14,
        display: "grid",
        gap: 14,
        minWidth: 0,
      }}
    >
      {/* ÜST BÖLÜM: KAPAK GÖRSELİ + ETKİNLİK ADI + TÜRKÇE TARİH */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          minWidth: 0,
        }}
      >
        {eventInfo?.cover_image_url && (
          <img
            src={eventInfo.cover_image_url}
            alt={eventInfo.title}
            style={{
              width: 68,
              height: 68,
              borderRadius: 14,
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
              fontSize: "clamp(1.25rem, 4.8vw, 1.65rem)",
              lineHeight: 1.2,
              fontWeight: 800,
              color: "#f8fafc",
              wordBreak: "break-word",
            }}
          >
            {eventInfo?.title}
          </h1>

          {partyDateLabel && (
            <div
              style={{
                marginTop: 7,
                fontSize: "clamp(0.95rem, 3.6vw, 1.15rem)",
                fontWeight: 500,
                color: "#e2e8f0",
                lineHeight: 1.25,
              }}
            >
              {partyDateLabel}
            </div>
          )}
        </div>
      </div>

      {/* ALT BÖLÜM: SOLDA GERİ SAYIM, SAĞDA İSTEKLER DURUMU + AKSİYON BUTONU */}
      {(countdown || rightTopSlot || children) && (
        <div
          style={{
            paddingTop: 14,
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
                gap: 8,
                minWidth: 0,
              }}
            >
              <span
                className="font-mono-num"
                style={{
                  fontSize: "0.85rem",
                  fontWeight: 600,
                  letterSpacing: "0.02em",
                  color: countdown.started ? "#6ee7b7" : "#e2e8f0",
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
                    gap: 6,
                    fontWeight: 800,
                    fontStyle: "italic",
                    fontSize: "clamp(1.35rem, 5.4vw, 1.9rem)",
                    lineHeight: 1,
                    letterSpacing: "0.03em",
                    color: "#f8fafc",
                    whiteSpace: "nowrap",
                  }}
                >
                  {countdown.days > 0 && (
                    <>
                      <span>{countdown.days}g</span>
                      <span style={{ opacity: 0.45, fontStyle: "normal" }}>:</span>
                    </>
                  )}
                  <span>{pad2(countdown.hours)}</span>
                  <span style={{ opacity: 0.5, fontStyle: "normal" }}>:</span>
                  <span>{pad2(countdown.minutes)}</span>
                  <span style={{ opacity: 0.5, fontStyle: "normal" }}>:</span>
                  <span>{pad2(countdown.seconds)}</span>
                </div>
              )}
            </div>
          ) : (
            <div />
          )}

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: 10,
              flexShrink: 0,
            }}
          >
            {rightTopSlot}
            {children}
          </div>
        </div>
      )}
    </header>
  );
}