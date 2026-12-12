import { NextResponse } from 'next/server';
import {
  extractYouTubeVideoId,
  parseIso8601Duration,
  type YouTubeVideoMetadata,
} from '@/lib/youtube';

async function fetchViaYouTubeDataApi(
  videoId: string,
  apiKey: string
): Promise<
  | { ok: true; data: YouTubeVideoMetadata }
  | { ok: false; status: number; error: string; fallbackAllowed?: boolean }
> {
  const endpoint = new URL('https://www.googleapis.com/youtube/v3/videos');
  endpoint.searchParams.set('part', 'snippet,contentDetails,status');
  endpoint.searchParams.set('id', videoId);
  endpoint.searchParams.set('key', apiKey);

  const res = await fetch(endpoint.toString(), { cache: 'no-store' });

  if (res.status === 403 || res.status === 429) {
    return {
      ok: false,
      status: res.status,
      error: 'YouTube Data API quota exceeded or key restricted.',
      fallbackAllowed: true,
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      status: 502,
      error: 'Failed to contact YouTube Data API.',
      fallbackAllowed: true,
    };
  }

  const json = await res.json();
  const item = json.items?.[0];

  if (!item) {
    return {
      ok: false,
      status: 404,
      error: 'Video tidak ditemukan, privat, atau sudah dihapus.',
    };
  }

  if (item.status?.embeddable === false) {
    return {
      ok: false,
      status: 422,
      error: 'Video ini menonaktifkan embedding oleh pemiliknya.',
    };
  }

  if (item.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted') {
    return {
      ok: false,
      status: 422,
      error: 'Video ini memiliki batasan usia (age-restricted) dan tidak dapat diputar di embedded player.',
    };
  }

  const thumbnails = item.snippet?.thumbnails ?? {};
  const thumbnailUrl =
    thumbnails.medium?.url ||
    thumbnails.high?.url ||
    thumbnails.default?.url ||
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  return {
    ok: true,
    data: {
      videoId,
      title: item.snippet?.title ?? 'Untitled Video',
      channelName: item.snippet?.channelTitle ?? 'Unknown Channel',
      thumbnailUrl,
      durationSeconds: parseIso8601Duration(item.contentDetails?.duration ?? ''),
      embeddable: true,
      source: 'youtube_data_api',
    },
  };
}

async function fetchViaOEmbed(
  videoId: string
): Promise<
  | { ok: true; data: YouTubeVideoMetadata }
  | { ok: false; status: number; error: string }
> {
  const oembedUrl = new URL('https://www.youtube.com/oembed');
  oembedUrl.searchParams.set(
    'url',
    `https://www.youtube.com/watch?v=${videoId}`
  );
  oembedUrl.searchParams.set('format', 'json');

  const res = await fetch(oembedUrl.toString(), { cache: 'no-store' });

  if (res.status === 401 || res.status === 403) {
    return {
      ok: false,
      status: 422,
      error: 'Video ini tidak mengizinkan embedding atau dibatasi.',
    };
  }

  if (res.status === 404 || res.status === 400) {
    return {
      ok: false,
      status: 404,
      error: 'Video tidak ditemukan, privat, atau sudah dihapus.',
    };
  }

  if (!res.ok) {
    return {
      ok: false,
      status: 502,
      error: 'Gagal mengambil metadata video dari YouTube.',
    };
  }

  const json = await res.json();
  return {
    ok: true,
    data: {
      videoId,
      title: String(json.title ?? 'Untitled Video'),
      channelName: String(json.author_name ?? 'Unknown Channel'),
      thumbnailUrl: String(
        json.thumbnail_url ?? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
      ),
      durationSeconds: 0,
      embeddable: true,
      source: 'oembed',
    },
  };
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawUrl = String(body.url ?? '');
    const videoId = extractYouTubeVideoId(rawUrl);

    if (!videoId) {
      return NextResponse.json(
        {
          error:
            'URL YouTube tidak valid. Gunakan format youtube.com/watch?v=..., youtu.be/..., atau youtube.com/shorts/...',
        },
        { status: 400 }
      );
    }

    const apiKey = process.env.YOUTUBE_API_KEY?.trim();

    if (apiKey) {
      const apiResult = await fetchViaYouTubeDataApi(videoId, apiKey);
      if (apiResult.ok) {
        return NextResponse.json(apiResult.data);
      }
      if (!apiResult.fallbackAllowed) {
        return NextResponse.json(
          { error: apiResult.error },
          { status: apiResult.status }
        );
      }
    }

    // Fallback to official YouTube oEmbed when YOUTUBE_API_KEY is not set or quota exceeded
    const oembedResult = await fetchViaOEmbed(videoId);
    if (!oembedResult.ok) {
      return NextResponse.json(
        { error: oembedResult.error },
        { status: oembedResult.status }
      );
    }

    return NextResponse.json(oembedResult.data);
  } catch (err) {
    console.error('[POST /api/youtube/metadata] Error:', err);
    return NextResponse.json(
      { error: 'Terjadi kesalahan saat memvalidasi video YouTube.' },
      { status: 500 }
    );
  }
}
