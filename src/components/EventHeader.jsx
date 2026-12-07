import { useEffect, useState } from "react";

const APP_NAME = "Song Request Board";
const APP_TAGLINE = "Şarkı İstekleri & Oylama";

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
        gap: 2,
      }}
    >
      <span
        style={{
          fontWeight: 800,
          fontStyle: "normal",
          fontSize: "clamp(1.1rem, 4.4vw, 1.55rem)",
          lineHeight: 1,
          letterSpacing: "0.02em",
          color: accent ? "#e9d5ff" : "#f8fafc",
        }}
      >
        {value}
      </span>
      <span
        style={{
          fontSize: "0.62rem",
          fontWeight: 600,
          fontStyle: "normal",
          lineHeight: 1.1,
          letterSpacing: "0.03em",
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
        fontSize: "clamp(1rem, 4vw, 1.4rem)",
        lineHeight: 1,
        opacity: 0.5,
        alignSelf: "center",
        marginBottom: 10,
      }}
    >
      :
    </span>
  );
}

export default function EventHeader({ eventInfo, children }) {
  const startsAt = eventInfo?.starts_at || null;
  const [countdown, setCountdown] = useState(() => computeRemaining(startsAt));
  const [bannerOk, setBannerOk] = useState(true);
  const [logoOk, setLogoOk] = useState(true);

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
        padding: 0,
        marginBottom: 14,
        width: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
        overflow: "hidden",
        minWidth: 0,
      }}
    >
      {/* EN ÜST YATAY BANNER + LOGO + UYGULAMA ADI */}
      <div
        style={{
          position: "relative",
          minHeight: 54,
          padding: "8px 14px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          background:
            "linear-gradient(90deg, rgba(15,23,42,0.96) 0%, rgba(30,27,75,0.92) 55%, rgba(15,23,42,0.96) 100%)",
          boxSizing: "border-box",
          minWidth: 0,
        }}
      >
        {bannerOk && (
          <img
            src="/images/dj-banner.jpg"
            alt=""
            aria-hidden="true"
            loading="eager"
            decoding="async"
            onError={() => setBannerOk(false)}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              opacity: 0.42,
              pointerEvents: "none",
            }}
          />
        )}

        <div
          style={{
            position: "relative",
            zIndex: 1,
            display: "flex",
            alignItems: "center",
            gap: 9,
            minWidth: 0,
          }}
        >
          {logoOk && (
            <img
              src="/images/dj-logo.png"
              alt={APP_NAME}
              loading="eager"
              decoding="async"
              onError={() => setLogoOk(false)}
              style={{
                width: 32,
                height: 32,
                borderRadius: 9,
                objectFit: "cover",
                flexShrink: 0,
                border: "1px solid rgba(125,211,252,0.45)",
                boxShadow: "0 2px 10px rgba(0,0,0,0.4)",
              }}
            />
          )}

          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: "0.92rem",
                fontWeight: 800,
                letterSpacing: "0.02em",
                color: "#f8fafc",
                lineHeight: 1.15,
                wordBreak: "break-word",
                overflowWrap: "anywhere",
              }}
            >
              {APP_NAME}
            </div>
            <div
              style={{
                fontSize: "0.68rem",
                fontWeight: 500,
                color: "#cbd5e1",
                lineHeight: 1.15,
                marginTop: 1,
              }}
            >
              {APP_TAGLINE}
            </div>
          </div>
        </div>
      </div>

      {/* İÇERİĞİN ANA GÖVDESİ */}
      <div
        style={{
          padding: "14px 14px 16px",
          display: "grid",
          gap: 14,
          boxSizing: "border-box",
          minWidth: 0,
        }}
      >
        {/* KAPAK GÖRSELİ + ETKİNLİK ADI + TÜRKÇE TARİH */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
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
                fontSize: "clamp(1.18rem, 4.5vw, 1.58rem)",
                lineHeight: 1.2,
                fontWeight: 800,
                color: "#f8fafc",
                wordBreak: "break-word",
                overflowWrap: "anywhere",
              }}
            >
              {eventInfo?.title}
            </h1>

            {partyDateLabel && (
              <div
                style={{
                  marginTop: 6,
                  fontSize: "clamp(0.9rem, 3.5vw, 1.1rem)",
                  fontWeight: 500,
                  color: "#e2e8f0",
                  lineHeight: 1.25,
                  wordBreak: "break-word",
                }}
              >
                {partyDateLabel}
              </div>
            )}
          </div>
        </div>

        {/* ALT BÖLÜM: SOLDA GERİ SAYIM / PARTİ BAŞLADI, SAĞDA AKSİYON BUTONU */}
        {(countdown || showActionSlot) && (
          <div
            style={{
              paddingTop: 12,
              borderTop: "1px solid rgba(255,255,255,0.08)",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              minWidth: 0,
            }}
          >
            {countdown ? (
              countdown.started ? (
                <span
                  className="font-mono-num"
                  style={{
                    minHeight: 40,
                    display: "inline-flex",
                    alignItems: "center",
                    fontSize: "1rem",
                    fontWeight: 800,
                    fontStyle: "normal",
                    color: "#34d399",
                    lineHeight: 1,
                  }}
                >
                  Parti Başladı
                </span>
              ) : (
                <div
                  className="font-mono-num"
                  aria-label="Etkinliğe kalan süre"
                  style={{
                    minHeight: 40,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    fontStyle: "normal",
                    flexWrap: "wrap",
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
                  maxWidth: "100%",
                }}
              >
                {children}
              </div>
            ) : (
              <div />
            )}
          </div>
        )}
      </div>
    </header>
  );
}
