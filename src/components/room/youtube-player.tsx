'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { AlertTriangle, Play, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type YTPlayerStateName =
  | 'unstarted'
  | 'ended'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'cued';

export interface YouTubePlayerHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  loadVideo: (videoId: string, startSeconds?: number, autoplay?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  loadVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      videoId?: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: {
          data: number;
          target: YTPlayerInstance;
        }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window is not available'));
  }

  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<YTNamespace>((resolve) => {
    const previousCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (previousCallback) previousCallback();
      if (window.YT) {
        resolve(window.YT);
      }
    };

    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

function mapYTState(code: number): YTPlayerStateName {
  switch (code) {
    case 0:
      return 'ended';
    case 1:
      return 'playing';
    case 2:
      return 'paused';
    case 3:
      return 'buffering';
    case 5:
      return 'cued';
    default:
      return 'unstarted';
  }
}

function mapYTError(code: number): string {
  switch (code) {
    case 2:
      return 'ID video YouTube tidak valid.';
    case 5:
      return 'Terjadi kesalahan pada HTML5 YouTube Player.';
    case 100:
      return 'Video tidak ditemukan, privat, atau sudah dihapus.';
    case 101:
    case 150:
      return 'Pemilik video tidak mengizinkan pemutaran di embedded player.';
    default:
      return `Video tidak dapat diputar (kode error YouTube: ${code}).`;
  }
}

interface YouTubePlayerProps {
  videoId: string | null;
  startSeconds?: number;
  autoplayOnLoad?: boolean;
  onReady?: () => void;
  onStateChange?: (state: YTPlayerStateName, durationSeconds: number) => void;
  onError?: (message: string, code: number) => void;
  onAutoplayBlockedChange?: (blocked: boolean) => void;
}

export const YouTubePlayer = forwardRef<
  YouTubePlayerHandle,
  YouTubePlayerProps
>(function YouTubePlayer(
  {
    videoId,
    startSeconds = 0,
    autoplayOnLoad = true,
    onReady,
    onStateChange,
    onError,
    onAutoplayBlockedChange,
  },
  ref
) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const loadedVideoIdRef = useRef<string | null>(null);
  const autoplayCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const [isReady, setIsReady] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const onReadyRef = useRef(onReady);
  const onStateChangeRef = useRef(onStateChange);
  const onErrorRef = useRef(onError);
  const onAutoplayBlockedRef = useRef(onAutoplayBlockedChange);

  useEffect(() => {
    onReadyRef.current = onReady;
    onStateChangeRef.current = onStateChange;
    onErrorRef.current = onError;
    onAutoplayBlockedRef.current = onAutoplayBlockedChange;
  }, [onAutoplayBlockedChange, onError, onReady, onStateChange]);

  const clearAutoplayTimer = () => {
    if (autoplayCheckTimerRef.current) {
      clearTimeout(autoplayCheckTimerRef.current);
      autoplayCheckTimerRef.current = null;
    }
  };

  const scheduleAutoplayDetection = () => {
    clearAutoplayTimer();
    autoplayCheckTimerRef.current = setTimeout(() => {
      const state = playerRef.current?.getPlayerState?.() ?? -1;
      if (state === -1 || state === 5) {
        setAutoplayBlocked(true);
        onAutoplayBlockedRef.current?.(true);
      }
    }, 1800);
  };

  useImperativeHandle(
    ref,
    () => ({
      play: () => {
        playerRef.current?.playVideo();
        scheduleAutoplayDetection();
      },
      pause: () => {
        clearAutoplayTimer();
        playerRef.current?.pauseVideo();
      },
      seekTo: (seconds: number, allowSeekAhead = true) => {
        playerRef.current?.seekTo(seconds, allowSeekAhead);
      },
      loadVideo: (id: string, start = 0, autoplay = true) => {
        setPlayerError(null);
        setAutoplayBlocked(false);
        onAutoplayBlockedRef.current?.(false);
        loadedVideoIdRef.current = id;
        if (!playerRef.current) return;
        if (autoplay) {
          playerRef.current.loadVideoById({ videoId: id, startSeconds: start });
          scheduleAutoplayDetection();
        } else {
          playerRef.current.cueVideoById({ videoId: id, startSeconds: start });
        }
      },
      getCurrentTime: () => playerRef.current?.getCurrentTime?.() ?? 0,
      getDuration: () => playerRef.current?.getDuration?.() ?? 0,
      getPlayerState: () => playerRef.current?.getPlayerState?.() ?? -1,
    }),
    []
  );

  // Initialize YT.Player ONLY once we have a valid videoId so onReady always fires
  useEffect(() => {
    if (!videoId || playerRef.current) return;

    let cancelled = false;

    async function init(initialVideoId: string) {
      const YT = await loadYouTubeIframeApi();
      if (cancelled || !hostRef.current || playerRef.current) return;

      const mountEl = document.createElement('div');
      mountEl.className = 'h-full w-full';
      hostRef.current.innerHTML = '';
      hostRef.current.appendChild(mountEl);

      loadedVideoIdRef.current = initialVideoId;

      playerRef.current = new YT.Player(mountEl, {
        width: '100%',
        height: '100%',
        videoId: initialVideoId,
        playerVars: {
          autoplay: autoplayOnLoad ? 1 : 0,
          controls: 1,
          rel: 0,
          playsinline: 1,
          enablejsapi: 1,
          start: Math.floor(startSeconds),
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            if (cancelled) return;
            setIsReady(true);
            onReadyRef.current?.();
            if (autoplayOnLoad) {
              event.target.playVideo();
              scheduleAutoplayDetection();
            }
          },
          onStateChange: (event) => {
            if (cancelled) return;
            const stateName = mapYTState(event.data);
            if (stateName === 'playing' || stateName === 'buffering') {
              clearAutoplayTimer();
              setAutoplayBlocked(false);
              onAutoplayBlockedRef.current?.(false);
            }
            const duration = event.target.getDuration?.() ?? 0;
            onStateChangeRef.current?.(stateName, duration);
          },
          onError: (event) => {
            if (cancelled) return;
            clearAutoplayTimer();
            const message = mapYTError(event.data);
            setPlayerError(message);
            onErrorRef.current?.(message, event.data);
          },
        },
      });
    }

    void init(videoId);

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  // Cleanup player on unmount
  useEffect(() => {
    return () => {
      clearAutoplayTimer();
      playerRef.current?.destroy();
      playerRef.current = null;
      loadedVideoIdRef.current = null;
      setIsReady(false);
    };
  }, []);

  // Load new videoId when prop changes after player is already initialized
  useEffect(() => {
    if (!isReady || !videoId || !playerRef.current) return;
    if (loadedVideoIdRef.current === videoId) return;

    setPlayerError(null);
    setAutoplayBlocked(false);
    onAutoplayBlockedRef.current?.(false);
    loadedVideoIdRef.current = videoId;

    if (autoplayOnLoad) {
      playerRef.current.loadVideoById({
        videoId,
        startSeconds: Math.floor(startSeconds),
      });
      scheduleAutoplayDetection();
    } else {
      playerRef.current.cueVideoById({
        videoId,
        startSeconds: Math.floor(startSeconds),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, videoId]);

  function handleUserUnlockPlayback() {
    setAutoplayBlocked(false);
    onAutoplayBlockedRef.current?.(false);
    playerRef.current?.playVideo();
  }

  return (
    <div className="space-y-3">
      {/* Official YouTube Player viewport: min 200x200px, never covered by overlays */}
      <div className="relative aspect-video min-h-[220px] min-w-[200px] w-full overflow-hidden rounded-lg border border-border bg-black">
        <div ref={hostRef} className="h-full w-full" />
        {!videoId && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-muted/40 p-6 text-center">
            <Volume2 className="mb-2 h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium">Belum ada video diputar</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Cari video YouTube atau tempel link di bawah untuk mulai mendengarkan.
            </p>
          </div>
        )}
      </div>

      {/* Actionable Autoplay Blocked banner (placed OUTSIDE player frame) */}
      {autoplayBlocked && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-300"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Browser memblokir autoplay. Klik Play untuk mengaktifkan audio &amp;
              sinkronisasi.
            </span>
          </div>
          <Button
            size="sm"
            onClick={handleUserUnlockPlayback}
            className="gap-1.5"
          >
            <Play className="h-3.5 w-3.5" />
            Aktifkan Playback
          </Button>
        </div>
      )}

      {/* Video / Player Error banner */}
      {playerError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{playerError}</span>
        </div>
      )}
    </div>
  );
});
