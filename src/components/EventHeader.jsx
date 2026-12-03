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

function CountdownUnit({ value, label, accent = false }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 3,
      }}
    >
      <span
        style={{
          fontWeight: 800,
          fontStyle: "normal",
          fontSize: "clamp(1.25rem, 5vw, 1.68rem)",
          lineHeight: 1,
          letterSpacing: "0.03em",
          color: accent ? "#e9d5ff" : "#f8fafc",
        }}
      >
        {value}
      </span>
      <span
        style={{
          fontSize: "0.64rem",
          fontWeight: 600,
          fontStyle: "normal",
          lineHeight: 1.1,
          letterSpacing: "0.04em",
          color: "var(--text-secondary)",
        }}
      >
        {label}
      </span>
    </div>
  );
}

function UnitSeparator() {
  return (
    <span
      aria-hidden="true"
      style={{
        fontWeight: 800,
        fontStyle: "normal",
        fontSize: "clamp(1.15rem, 4.6vw, 1.52rem)",
        lineHeight: 1,
        opacity: 0.5,
        alignSelf: "center",
        marginBottom: 12,
      }}
    >
      :
    </span>
  );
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

  const partyDateLabel = formatTurkishDayMonthTime24(startsAt);
  const showActionSlot = eventInfo?.is_requests_open !== false && Boolean(children);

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

      {/* ALT BÖLÜM: SOLDA GERİ SAYIM BİRİMLERİ / PARTİ BAŞLADI, SAĞDA YENİ ŞARKI İSTE BUTONU */}
      {(countdown || showActionSlot) && (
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
            countdown.started ? (
              <span
                className="font-mono-num"
                style={{
                  minHeight: 44,
                  display: "inline-flex",
                  alignItems: "center",
                  fontSize: "1.05rem",
                  fontWeight: 800,
                  fontStyle: "normal",
                  color: "#34d399",
                  lineHeight: 1,
                  whiteSpace: "nowrap",
                }}
              >
                Parti Başladı
              </span>
            ) : (
              <div
                className="font-mono-num"
                aria-label="Etkinliğe kalan süre"
                style={{
                  minHeight: 44,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontStyle: "normal",
                  whiteSpace: "nowrap",
                }}
              >
                {countdown.days > 0 && (
                  <>
                    <CountdownUnit value={countdown.days} label="gün" />
                    <UnitSeparator />
                  </>
                )}
                <CountdownUnit value={pad2(countdown.hours)} label="saat" />
                <UnitSeparator />
                <CountdownUnit value={pad2(countdown.minutes)} label="dakika" />
                <UnitSeparator />
                <CountdownUnit value={pad2(countdown.seconds)} label="saniye" accent />
              </div>
            )
          ) : (
            <div />
          )}

          {showActionSlot ? (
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
          ) : (
            <div />
          )}
        </div>
      )}
    </header>
  );
}