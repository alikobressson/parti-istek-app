import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface RequestTrack {
  id: string;
  track_name: string;
  artist_name: string;
  spotify_track_id?: string | null;
  score?: number;
}

async function getSpotifyAccessToken(): Promise<string> {
  const clientId = Deno.env.get("SPOTIFY_CLIENT_ID")?.trim();
  const clientSecret = Deno.env.get("SPOTIFY_CLIENT_SECRET")?.trim();
  const refreshToken = Deno.env.get("SPOTIFY_REFRESH_TOKEN")?.trim();

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET veya SPOTIFY_REFRESH_TOKEN eksik.");
  }

  const basicAuth = btoa(`${clientId}:${clientSecret}`);
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });

  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Spotify token yenilenemedi (${res.status}): ${errText}`);
  }

  const data = await res.json();
  if (!data.access_token) {
    throw new Error("Spotify access_token dönmedi.");
  }

  return data.access_token;
}

async function searchTrackUri(token: string, track: RequestTrack): Promise<string | null> {
  const parts = [track.track_name, track.artist_name].filter(Boolean).join(" ").trim();
  if (!parts) return null;

  const url = new URL("https://api.spotify.com/v1/search");
  url.searchParams.set("q", parts);
  url.searchParams.set("type", "track");
  url.searchParams.set("limit", "1");

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) return null;
  const data = await res.json();
  const uri = data?.tracks?.items?.[0]?.uri;
  return typeof uri === "string" ? uri : null;
}

async function findOrCreatePlaylist(
  token: string,
  playlistName: string,
  eventTitle: string
): Promise<{ id: string; url: string | null }> {
  const listRes = await fetch("https://api.spotify.com/v1/me/playlists?limit=50", {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (listRes.ok) {
    const listData = await listRes.json();
    const matched = (listData?.items || []).find(
      (pl: { name?: string; id?: string; external_urls?: { spotify?: string } }) =>
        (pl.name || "").trim().toLowerCase() === playlistName.trim().toLowerCase()
    );
    if (matched?.id) {
      return {
        id: matched.id,
        url: matched.external_urls?.spotify || null,
      };
    }
  }

  const createRes = await fetch("https://api.spotify.com/v1/me/playlists", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: playlistName,
      public: false,
      description: `${eventTitle} etkinliği şarkı istekleri`,
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Playlist oluşturulamadı (${createRes.status}): ${errText}`);
  }

  const created = await createRes.json();
  return {
    id: created.id,
    url: created.external_urls?.spotify || null,
  };
}

async function getExistingTrackUris(token: string, playlistId: string): Promise<Set<string>> {
  const existing = new Set<string>();
  const res = await fetch(
    `https://api.spotify.com/v1/playlists/${playlistId}/tracks?fields=items(track(uri))&limit=100`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (!res.ok) return existing;
  const data = await res.json();
  for (const row of data?.items || []) {
    const uri = row?.track?.uri;
    if (typeof uri === "string") {
      existing.add(uri);
    }
  }
  return existing;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { eventTitle, playlistName, tracks } = await req.json();

    if (!Array.isArray(tracks) || tracks.length === 0) {
      return new Response(JSON.stringify({ error: "Aktarılacak parça bulunamadı." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = await getSpotifyAccessToken();
    const targetName = (playlistName || `${eventTitle || "Etkinlik"} — İstekler`).trim();
    const playlist = await findOrCreatePlaylist(token, targetName, eventTitle || "Etkinlik");
    const existingUris = await getExistingTrackUris(token, playlist.id);

    const newUris: string[] = [];
    for (const tr of tracks as RequestTrack[]) {
      const uri = await searchTrackUri(token, tr);
      if (uri && !existingUris.has(uri) && !newUris.includes(uri)) {
        newUris.push(uri);
      }
    }

    for (let i = 0; i < newUris.length; i += 100) {
      const chunk = newUris.slice(i, i + 100);
      const addRes = await fetch(`https://api.spotify.com/v1/playlists/${playlist.id}/tracks`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ uris: chunk }),
      });

      if (!addRes.ok) {
        const errText = await addRes.text();
        throw new Error(`Parçalar playliste eklenemedi (${addRes.status}): ${errText}`);
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        playlistName: targetName,
        playlistUrl: playlist.url,
        addedCount: newUris.length,
        totalRequested: tracks.length,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Bilinmeyen hata";
    console.error("spotify-export error:", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});