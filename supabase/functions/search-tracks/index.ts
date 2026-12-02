import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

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

    const itunesUrl = new URL("https://itunes.apple.com/search");
    itunesUrl.searchParams.set("term", q);
    itunesUrl.searchParams.set("media", "music");
    itunesUrl.searchParams.set("entity", "song");
    itunesUrl.searchParams.set("limit", "10");

    const res = await fetch(itunesUrl.toString());
    if (!res.ok) {
      return new Response(
        JSON.stringify({ error: `iTunes yanıt vermedi (${res.status})`, tracks: [] }),
        {
          status: 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const data = await res.json();
    const tracks = (data?.results || []).map(
      (item: {
        trackId?: number;
        trackName?: string;
        artistName?: string;
        collectionName?: string;
        artworkUrl100?: string;
        previewUrl?: string;
      }) => ({
        spotify_track_id: item.trackId ? String(item.trackId) : null,
        track_name: item.trackName || "Bilinmeyen Parça",
        artist_name: item.artistName || "Bilinmeyen Sanatçı",
        album_name: item.collectionName || "",
        artwork_url: item.artworkUrl100 || "",
        preview_url: item.previewUrl || null,
      })
    );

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