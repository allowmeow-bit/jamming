export interface RecommendedVideoCandidate {
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
}

/**
 * Fetches one valid, embeddable YouTube video recommendation using official
 * YouTube Data API v3 based on the last played track's metadata, excluding
 * videos already in the queue or recent playback history.
 */
export async function findRecommendedYouTubeVideo(options: {
  seedTitle: string;
  seedChannel: string;
  excludeVideoIds: Set<string>;
}): Promise<RecommendedVideoCandidate | null> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) return null;

  const cleanChannel = options.seedChannel.trim();
  const cleanTitle = options.seedTitle
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .trim()
    .slice(0, 60);

  const query = cleanChannel
    ? `${cleanChannel} ${cleanTitle}`.trim()
    : cleanTitle || 'music';

  const endpoint = new URL('https://www.googleapis.com/youtube/v3/search');
  endpoint.searchParams.set('part', 'snippet');
  endpoint.searchParams.set('type', 'video');
  endpoint.searchParams.set('videoEmbeddable', 'true');
  endpoint.searchParams.set('maxResults', '10');
  endpoint.searchParams.set('q', query);
  endpoint.searchParams.set('key', apiKey);

  try {
    const res = await fetch(endpoint.toString(), { cache: 'no-store' });
    if (!res.ok) return null;

    const json = await res.json();
    const items = Array.isArray(json.items) ? json.items : [];

    for (const item of items) {
      const videoId: string | undefined = item?.id?.videoId;
      if (!videoId || options.excludeVideoIds.has(videoId)) {
        continue;
      }

      const snippet = item.snippet ?? {};
      return {
        videoId,
        title: String(snippet.title ?? 'Recommended Video'),
        channelName: String(snippet.channelTitle ?? 'YouTube'),
        thumbnailUrl: String(
          snippet.thumbnails?.medium?.url ||
            snippet.thumbnails?.default?.url ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
        ),
      };
    }

    return null;
  } catch (err) {
    console.error('[findRecommendedYouTubeVideo] Error:', err);
    return null;
  }
}
