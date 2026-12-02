import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") || "").trim();

    if (!q) {
      return new Response(JSON.stringify({ tracks: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const itunesUrl = `https://itunes.apple.com/search?entity=song&country=TR&limit=30&term=${encodeURIComponent(q)}`;
    const res = await fetch(itunesUrl);

    if (!res.ok) {
      return new Response(
        JSON.stringify({ error: "Şarkı arama servisine ulaşılamadı.", status: res.status }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];

    const tracks = results.map((item) => ({
      id: String(item.trackId),
      name: item.trackName || "Bilinmeyen Şarkı",
      artists: [{ name: item.artistName || "Bilinmeyen Sanatçı" }],
      album: {
        images: item.artworkUrl100 ? [{ url: item.artworkUrl100 }] : [],
      },
    }));

    return new Response(JSON.stringify({ tracks }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Bilinmeyen hata" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});