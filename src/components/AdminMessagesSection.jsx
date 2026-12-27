import { useCallback, useEffect, useState } from "react";
import { MessageSquare, Check, Pin, EyeOff, Trash2, RefreshCw } from "lucide-react";
import { supabase } from "../lib/supabase";

const TAG_LABELS = {
  selam: "Selam",
  kutlama: "Kutlama",
  dogum_gunu: "Doğum Günü",
  tempo: "Tempo",
  diger: "Diğer",
};

export default function AdminMessagesSection({ eventId }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  const loadMessages = useCallback(async () => {
    if (!eventId) return;
    setLoading(true);
    const { data } = await supabase
      .from("event_messages")
      .select("*")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false });
    setMessages(Array.isArray(data) ? data : []);
    setLoading(false);
  }, [eventId]);

  useEffect(() => {
    loadMessages();
    if (!eventId) return undefined;

    const channel = supabase
      .channel(`admin-messages-${eventId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "event_messages",
          filter: `event_id=eq.${eventId}`,
        },
        loadMessages
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventId, loadMessages]);

  async function updateStatus(id, nextStatus) {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, status: nextStatus } : m))
    );
    await supabase.from("event_messages").update({ status: nextStatus }).eq("id", id);
  }

  async function removeMessage(id) {
    setMessages((prev) => prev.filter((m) => m.id !== id));
    await supabase.from("event_messages").delete().eq("id", id);
  }

  const visibleMessages = messages
    .filter((m) => {
      if (filter === "all") return m.status !== "hidden";
      return m.status === filter;
    })
    .sort((a, b) => {
      if (a.status === "pinned" && b.status !== "pinned") return -1;
      if (b.status === "pinned" && a.status !== "pinned") return 1;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  const unreadCount = messages.filter((m) => m.status === "unread").length;

  return (
    <section className="dj-card" style={{ padding: 14, display: "grid", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <MessageSquare size={17} color="#c084fc" />
          <h3 style={{ margin: 0, fontSize: "0.98rem", fontWeight: 800 }}>
            DJ Notları {unreadCount > 0 ? `(${unreadCount} yeni)` : ""}
          </h3>
        </div>

        <button
          type="button"
          className="dj-btn dj-btn-secondary"
          onClick={loadMessages}
          style={{ height: 28, padding: "0 8px", fontSize: "0.72rem", display: "inline-flex", alignItems: "center", gap: 4 }}
        >
          <RefreshCw size={12} />
          Yenile
        </button>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {[
          { key: "all", label: "Aktif" },
          { key: "unread", label: "Okunmadı" },
          { key: "pinned", label: "Sabitli" },
          { key: "hidden", label: "Gizli" },
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className="dj-btn dj-btn-secondary"
            style={{
              height: 28,
              padding: "0 10px",
              fontSize: "0.72rem",
              borderRadius: 999,
              borderColor: filter === f.key ? "rgba(192,132,252,0.8)" : undefined,
              background: filter === f.key ? "rgba(139,92,246,0.28)" : undefined,
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>Mesajlar yükleniyor...</div>
      ) : visibleMessages.length === 0 ? (
        <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>Bu görünümde mesaj yok.</div>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {visibleMessages.map((msg) => {
            const isUnread = msg.status === "unread";
            const isPinned = msg.status === "pinned";
            return (
              <div
                key={msg.id}
                style={{
                  padding: "10px 12px",
                  borderRadius: 12,
                  background: isPinned
                    ? "rgba(250,204,21,0.1)"
                    : isUnread
                    ? "rgba(139,92,246,0.14)"
                    : "rgba(255,255,255,0.04)",
                  border: isPinned
                    ? "1px solid rgba(250,204,21,0.42)"
                    : isUnread
                    ? "1px solid rgba(192,132,252,0.45)"
                    : "1px solid rgba(255,255,255,0.1)",
                  display: "grid",
                  gap: 6,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span style={{ fontWeight: 700, fontSize: "0.84rem" }}>
                      {msg.sender_name || "Anonim"}
                    </span>
                    <span
                      style={{
                        fontSize: "0.66rem",
                        fontWeight: 700,
                        padding: "2px 7px",
                        borderRadius: 999,
                        background: "rgba(139,92,246,0.22)",
                        color: "#e9d5ff",
                      }}
                    >
                      {TAG_LABELS[msg.tag] || msg.tag}
                    </span>
                  </div>

                  <span className="font-mono-num" style={{ fontSize: "0.68rem", color: "var(--text-secondary)" }}>
                    {new Date(msg.created_at).toLocaleTimeString("tr-TR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

                <div style={{ fontSize: "0.88rem", lineHeight: 1.35, color: "#f8fafc" }}>
                  {msg.message}
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
                  {isUnread && (
                    <button
                      type="button"
                      className="dj-btn dj-btn-secondary"
                      onClick={() => updateStatus(msg.id, "read")}
                      style={{ height: 26, padding: "0 8px", fontSize: "0.7rem", display: "inline-flex", alignItems: "center", gap: 4 }}
                    >
                      <Check size={12} /> Okundu
                    </button>
                  )}
                  <button
                    type="button"
                    className="dj-btn dj-btn-secondary"
                    onClick={() => updateStatus(msg.id, isPinned ? "read" : "pinned")}
                    style={{ height: 26, padding: "0 8px", fontSize: "0.7rem", display: "inline-flex", alignItems: "center", gap: 4 }}
                  >
                    <Pin size={12} /> {isPinned ? "Sabitlemeyi Kaldır" : "Sabitle"}
                  </button>
                  <button
                    type="button"
                    className="dj-btn dj-btn-secondary"
                    onClick={() => updateStatus(msg.id, msg.status === "hidden" ? "read" : "hidden")}
                    style={{ height: 26, padding: "0 8px", fontSize: "0.7rem", display: "inline-flex", alignItems: "center", gap: 4 }}
                  >
                    <EyeOff size={12} /> {msg.status === "hidden" ? "Göster" : "Gizle"}
                  </button>
                  <button
                    type="button"
                    className="dj-btn dj-btn-secondary"
                    onClick={() => removeMessage(msg.id)}
                    style={{
                      height: 26,
                      padding: "0 8px",
                      fontSize: "0.7rem",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      color: "#fda4af",
                      borderColor: "rgba(244,63,94,0.35)",
                    }}
                  >
                    <Trash2 size={12} /> Sil
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}