import { useEffect, useState } from "react";
import { Disc3 } from "lucide-react";

export default function EventHeader({ eventInfo, children }) {
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    setCoverFailed(false);
  }, [eventInfo?.cover_image_url]);

  if (!eventInfo) return null;

  const showCover = Boolean(eventInfo.cover_image_url?.trim()) && !coverFailed;

  return (
    <header
      className="dj-card"
      style={{
        padding: 14,
        marginBottom: 12,
        display: "grid",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
        {showCover ? (
          <img
            src={eventInfo.cover_image_url.trim()}
            alt={eventInfo.title}
            onError={() => setCoverFailed(true)}
            style={{
              width: 56,
              height: 56,
              borderRadius: 12,
              objectFit: "cover",
              flexShrink: 0,
              border: "1px solid rgba(255,255,255,0.12)",
            }}
          />
        ) : (
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 12,
              background: "rgba(192,132,252,0.12)",
              border: "1px solid rgba(192,132,252,0.25)",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
          >
            <Disc3 size={26} color="#c084fc" />
          </div>
        )}

        <div style={{ flex: 1, minWidth: 0 }}>
          <h1
            style={{
              margin: 0,
              fontSize: "1.18rem",
              lineHeight: 1.25,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {eventInfo.title}
          </h1>
          {eventInfo.description && (
            <p
              style={{
                margin: "4px 0 0",
                fontSize: "0.82rem",
                color: "var(--text-secondary)",
                lineHeight: 1.35,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {eventInfo.description}
            </p>
          )}
        </div>
      </div>

      {children && (
        <div
          style={{
            paddingTop: 10,
            borderTop: "1px solid rgba(255,255,255,0.07)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          {children}
        </div>
      )}
    </header>
  );
}