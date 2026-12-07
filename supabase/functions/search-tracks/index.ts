import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function mapItunesResults(results: unknown[]) {
  return (Array.isArray(results) ? results : []).map((raw) => {
    const item = (raw || {}) as {
      trackId?: number;
      trackName?: string;
      artistName?: string;
      collectionName?: string;
      artworkUrl100?: string;
      previewUrl?: string;
    };
    return {
      spotify_track_id: item.trackId ? String(item.trackId) : null,
      track_name: item.trackName || "Bilinmeyen Parça",
      artist_name: item.artistName || "Bilinmeyen Sanatçı",
      album_name: item.collectionName || "",
      artwork_url: item.artworkUrl100 || "",
      preview_url: item.previewUrl || null,
    };
  });
}

async function fetchItunes(term: string, country?: string) {
  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("term", term);
  url.searchParams.set("media", "music");
  url.searchParams.set("entity", "song");
  url.searchParams.set("limit", "15");
  if (country) {
    url.searchParams.set("country", country);
  }

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`iTunes yanıt vermedi (${res.status})`);
  }
  const data = await res.json();
  return mapItunesResults(data?.results || []);
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    let q = url.searchParams.get("q")?.trim() || "";

    if (!q && req.method === "POST") {
      try {
        const body = await req.json();
        q = typeof body?.q === "string" ? body.q.trim() : "";
      } catch {
        // JSON gövdesi yoksa boş kalır
      }
    }

    if (!q) {
      return new Response(JSON.stringify({ tracks: [] }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let tracks = await fetchItunes(q, "TR");
    if (tracks.length === 0) {
      tracks = await fetchItunes(q);
    }

    return new Response(JSON.stringify({ tracks }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Arama hatası";
    return new Response(JSON.stringify({ error: message, tracks: [] }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});