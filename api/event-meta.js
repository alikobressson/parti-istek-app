export default async function handler(req, res) {
  const { slug } = req.query;
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers.host;
  const origin = `${proto}://${host}`;
  const targetUrl = `${origin}/e/${encodeURIComponent(slug || "")}`;

  let title = "Ofis Partisi • Şarkı İstek & Oylama";
  let description = "Parti listesine şarkını ekle ve favorilerine oy ver!";
  let imageUrl = "";

  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

  if (slug && supabaseUrl && supabaseAnonKey) {
    try {
      const apiUrl = `${supabaseUrl}/rest/v1/events?slug=eq.${encodeURIComponent(
        slug
      )}&select=title,description,starts_at,cover_image_url&limit=1`;

      const evRes = await fetch(apiUrl, {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
        },
      });

      if (evRes.ok) {
        const rows = await evRes.json();
        const ev = rows?.[0];
        if (ev) {
          title = ev.title || title;
          const dateStr = ev.starts_at
            ? new Date(ev.starts_at).toLocaleString("tr-TR", {
                day: "numeric",
                month: "long",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Europe/Istanbul",
              })
            : "";

          const parts = [dateStr, ev.description || "Şarkını iste ve oy ver!"].filter(Boolean);
          description = parts.join(" • ");
          imageUrl = ev.cover_image_url || "";
        }
      }
    } catch {
      // Varsayılan meta değerleriyle devam et
    }
  }

  const esc = (str) =>
    String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const html = `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(targetUrl)}" />
  ${imageUrl ? `<meta property="og:image" content="${esc(imageUrl)}" />` : ""}
  <meta name="twitter:card" content="${imageUrl ? "summary_large_image" : "summary"}" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  ${imageUrl ? `<meta name="twitter:image" content="${esc(imageUrl)}" />` : ""}
</head>
<body>
  <script>window.location.replace(${JSON.stringify(targetUrl)});</script>
</body>
</html>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  res.status(200).send(html);
}