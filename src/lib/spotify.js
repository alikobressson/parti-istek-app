// Not: Spotify Client Secret tarayıcıda tutulmaz.
// Arama isteğini kendi proxy / Edge Function endpoint'ine yönlendirir.
const SEARCH_ENDPOINT = import.meta.env.VITE_SPOTIFY_SEARCH_ENDPOINT || "/api/spotify/search";

export async function searchSpotifyTracks(query) {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `${SEARCH_ENDPOINT}?q=${encodeURIComponent(trimmed)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error("Spotify şarkı araması şu an yapılamadı.");
  }

  const data = await res.json();
  const items = Array.isArray(data.tracks) ? data.tracks : [];

  return items.map((t) => ({
    spotify_track_id: t.id,
    track_name: t.name,
    artist_name: Array.isArray(t.artists)
      ? t.artists.map((a) => a.name).join(", ")
      : t.artist_name || "Bilinmeyen Sanatçı",
    album_art_url:
      t.album?.images?.[1]?.url ||
      t.album?.images?.[0]?.url ||
      t.album_art_url ||
      null,
  }));
}