import { NextResponse } from 'next/server';

export interface YouTubeSearchResult {
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = (searchParams.get('q') ?? '').trim();

    if (!query) {
      return NextResponse.json(
        { error: 'Kata kunci pencarian wajib diisi.' },
        { status: 400 }
      );
    }

    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            'YOUTUBE_API_KEY belum diisi di .env.local. Isi YOUTUBE_API_KEY untuk mengaktifkan pencarian YouTube langsung, atau tempel link YouTube langsung di kolom input.',
          requiresApiKey: true,
        },
        { status: 503 }
      );
    }

    const endpoint = new URL('https://www.googleapis.com/youtube/v3/search');
    endpoint.searchParams.set('part', 'snippet');
    endpoint.searchParams.set('type', 'video');
    endpoint.searchParams.set('videoEmbeddable', 'true');
    endpoint.searchParams.set('maxResults', '8');
    endpoint.searchParams.set('q', query);
    endpoint.searchParams.set('key', apiKey);

    const res = await fetch(endpoint.toString(), { cache: 'no-store' });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const reason = errData?.error?.message ?? 'Gagal mencari video di YouTube.';
      return NextResponse.json({ error: reason }, { status: res.status });
    }

    const json = await res.json();
    const results: YouTubeSearchResult[] = (json.items ?? [])
      .filter((item: { id?: { videoId?: string } }) => Boolean(item.id?.videoId))
      .map(
        (item: {
          id: { videoId: string };
          snippet: {
            title?: string;
            channelTitle?: string;
            thumbnails?: {
              medium?: { url?: string };
              default?: { url?: string };
            };
          };
        }) => ({
          videoId: item.id.videoId,
          title: item.snippet?.title ?? 'Untitled Video',
          channelName: item.snippet?.channelTitle ?? 'Unknown Channel',
          thumbnailUrl:
            item.snippet?.thumbnails?.medium?.url ||
            item.snippet?.thumbnails?.default?.url ||
            `https://i.ytimg.com/vi/${item.id.videoId}/hqdefault.jpg`,
        })
      );

    return NextResponse.json({ results });
  } catch (err) {
    console.error('[GET /api/youtube/search] Error:', err);
    return NextResponse.json(
      { error: 'Terjadi kesalahan saat mencari video YouTube.' },
      { status: 500 }
    );
  }
}
