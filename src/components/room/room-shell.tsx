'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Crown,
  ListMusic,
  Loader2,
  Lock,
  Pause,
  Play,
  PlaySquare,
  Plus,
  Radio,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { ThemeToggle } from '@/components/theme-toggle';
import {
  YouTubePlayer,
  type YouTubePlayerHandle,
  type YTPlayerStateName,
} from '@/components/room/youtube-player';
import { useRoomPresence } from '@/hooks/use-room-presence';
import {
  extractYouTubeVideoId,
  formatDuration,
  type YouTubeVideoMetadata,
} from '@/lib/youtube';
import type { YouTubeSearchResult } from '@/app/api/youtube/search/route';
import type {
  ConnectionState,
  LoopMode,
  PlaybackState,
  QueueItem,
  RoomMember,
  RoomSettings,
  RoomSnapshot,
  SyncState,
} from '@/types/jamming';

interface RoomShellProps {
  snapshot: RoomSnapshot;
  currentMember: RoomMember;
  userId: string;
}

function getConnectionBadge(state: ConnectionState) {
  switch (state) {
    case 'connected':
      return (
        <Badge
          variant="outline"
          className="border-emerald-600/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 gap-1.5 font-normal"
        >
          <Wifi className="h-3 w-3" />
          Connected
        </Badge>
      );
    case 'reconnecting':
      return (
        <Badge
          variant="outline"
          className="border-amber-600/25 bg-amber-500/10 text-amber-700 dark:text-amber-400 gap-1.5 font-normal"
        >
          <Radio className="h-3 w-3 animate-pulse" />
          Reconnecting
        </Badge>
      );
    default:
      return (
        <Badge
          variant="outline"
          className="border-destructive/30 bg-destructive/10 text-destructive gap-1.5 font-normal"
        >
          <WifiOff className="h-3 w-3" />
          Disconnected
        </Badge>
      );
  }
}

function getSyncLabel(state: SyncState) {
  switch (state) {
    case 'synced':
      return {
        label: 'Synced',
        className: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'playback_blocked':
      return {
        label: 'Playback Blocked',
        className: 'text-amber-700 dark:text-amber-400',
      };
    default:
      return {
        label: 'Syncing',
        className: 'text-muted-foreground',
      };
  }
}

function computeTargetPosition(state: PlaybackState): number {
  const base = Number(state.position_seconds ?? 0);
  if (state.status !== 'playing') return base;
  const updatedMs = new Date(state.server_updated_at).getTime();
  if (!Number.isFinite(updatedMs)) return base;
  const elapsed = Math.max(0, (Date.now() - updatedMs) / 1000);
  return base + elapsed;
}

export function RoomShell({
  snapshot,
  currentMember,
  userId,
}: RoomShellProps) {
  const [copied, setCopied] = useState(false);

  // Room real-time state
  const [queue, setQueue] = useState<QueueItem[]>(snapshot.queue);
  const [playbackState, setPlaybackState] = useState<PlaybackState>(
    snapshot.playbackState
  );
  const [settings, setSettings] = useState<RoomSettings>(snapshot.settings);
  const [playerState, setPlayerState] =
    useState<YTPlayerStateName>('unstarted');

  // Search / Add URL state
  const [queryInput, setQueryInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [addingVideoId, setAddingVideoId] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<YouTubeSearchResult[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);

  const playerRef = useRef<YouTubePlayerHandle | null>(null);
  const lastAppliedRevisionRef = useRef<number>(snapshot.playbackState.revision);
  const suppressHostStateSyncRef = useRef<boolean>(false);
  const isHost = snapshot.room.created_by === userId;

  const applyPlaybackToPlayer = useCallback(
    (next: PlaybackState, isHeartbeat = false) => {
      setPlaybackState(next);
      if (!isHeartbeat && next.revision < lastAppliedRevisionRef.current) return;
      if (next.revision > lastAppliedRevisionRef.current) {
        lastAppliedRevisionRef.current = next.revision;
      }

      const player = playerRef.current;
      if (!player || !next.current_video_id) return;

      const targetPos = computeTargetPosition(next);
      const currentLocalPos = player.getCurrentTime();
      const localYtState = player.getPlayerState();

      if (isHost && isHeartbeat) return;

      suppressHostStateSyncRef.current = true;
      setTimeout(() => {
        suppressHostStateSyncRef.current = false;
      }, 600);

      if (next.status === 'playing') {
        if (Math.abs(currentLocalPos - targetPos) > 1.5) {
          player.seekTo(targetPos, true);
        }
        if (localYtState !== 1 && localYtState !== 3) {
          player.play();
        }
      } else if (next.status === 'paused') {
        if (localYtState !== 2) {
          player.pause();
        }
        if (Math.abs(currentLocalPos - targetPos) > 1.5) {
          player.seekTo(targetPos, true);
        }
      }
    },
    [isHost]
  );

  const {
    onlineMembers,
    connectionState,
    updateSyncState,
    broadcastQueueUpdate,
    broadcastPlaybackUpdate,
    broadcastSettingsUpdate,
  } = useRoomPresence({
    roomCode: snapshot.room.room_code,
    userId,
    displayName: currentMember.display_name,
    isCreator: isHost,
    enabled: true,
    onQueueBroadcast: (payload) => {
      setQueue(payload.queue);
      if (payload.playbackState) {
        applyPlaybackToPlayer(payload.playbackState);
      }
    },
    onPlaybackBroadcast: (payload) => {
      applyPlaybackToPlayer(payload.playbackState, true);
    },
    onSettingsBroadcast: (payload) => {
      setSettings(payload.settings);
    },
  });

  // Host periodic drift-reconciliation heartbeat (every 3s, Realtime Broadcast only)
  useEffect(() => {
    if (!isHost || !playbackState.current_video_id) return;

    const interval = setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      const ytState = player.getPlayerState();
      if (ytState !== 1 && ytState !== 2) return;

      const livePos = player.getCurrentTime();
      const liveStatus = ytState === 1 ? 'playing' : 'paused';
      broadcastPlaybackUpdate({
        playbackState: {
          ...playbackState,
          status: liveStatus,
          position_seconds: livePos,
          server_updated_at: new Date().toISOString(),
        },
      });
    }, 3000);

    return () => clearInterval(interval);
  }, [broadcastPlaybackUpdate, isHost, playbackState]);

  // Sync player when playbackState.current_video_id changes
  const activeVideoId = playbackState.current_video_id;
  const initialStartSeconds = computeTargetPosition(playbackState);

  useEffect(() => {
    if (!playerRef.current || !activeVideoId) return;
    // Let YouTubePlayer handle videoId changes; ensure play/pause matches status
    if (playbackState.status === 'paused') {
      playerRef.current.pause();
    }
  }, [activeVideoId, playbackState.status]);

  async function handleCopyInvite() {
    const shareUrl = `${window.location.origin}/room/${snapshot.room.room_code}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Salin link undangan room:', shareUrl);
    }
  }

  async function addVideoToQueue(video: {
    videoId: string;
    title: string;
    channelName: string;
    thumbnailUrl: string;
    durationSeconds?: number;
  }) {
    setActionError(null);
    setAddingVideoId(video.videoId);
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(snapshot.room.room_code)}/queue`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            videoId: video.videoId,
            title: video.title,
            channelName: video.channelName,
            thumbnailUrl: video.thumbnailUrl,
            durationSeconds: video.durationSeconds ?? 0,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menambahkan ke queue.');
      }

      setQueue(data.queue);
      if (data.playbackState) {
        applyPlaybackToPlayer(data.playbackState);
      }
      broadcastQueueUpdate({
        queue: data.queue,
        playbackState: data.playbackState,
        queueRevision: data.settings?.queue_revision,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal menambahkan ke queue.'
      );
    } finally {
      setAddingVideoId(null);
    }
  }

  async function handleSearchOrAddUrl(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);

    const trimmed = queryInput.trim();
    if (!trimmed) return;

    // Check if user pasted a YouTube URL or raw 11-char video ID
    const extractedId = extractYouTubeVideoId(trimmed);
    if (extractedId) {
      setSearching(true);
      try {
        const res = await fetch('/api/youtube/metadata', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: trimmed }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Video YouTube tidak valid.');
        }
        const meta = data as YouTubeVideoMetadata;
        await addVideoToQueue({
          videoId: meta.videoId,
          title: meta.title,
          channelName: meta.channelName,
          thumbnailUrl: meta.thumbnailUrl,
          durationSeconds: meta.durationSeconds,
        });
        setQueryInput('');
        setSearchResults([]);
      } catch (err) {
        setActionError(
          err instanceof Error ? err.message : 'Gagal memvalidasi URL YouTube.'
        );
      } finally {
        setSearching(false);
      }
      return;
    }

    // Otherwise, search YouTube directly
    setSearching(true);
    try {
      const res = await fetch(
        `/api/youtube/search?q=${encodeURIComponent(trimmed)}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mencari video YouTube.');
      }
      setSearchResults(data.results ?? []);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal mencari video YouTube.'
      );
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function handleReorder(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= queue.length) return;

    const reordered = [...queue];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setQueue(reordered);

    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(snapshot.room.room_code)}/queue`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            orderedItemIds: reordered.map((item) => item.id),
          }),
        }
      );
      const data = await res.json();
      if (res.ok) {
        setQueue(data.queue);
        broadcastQueueUpdate({
          queue: data.queue,
          queueRevision: data.settings?.queue_revision,
        });
      }
    } catch {
      setActionError('Gagal mengubah urutan antrian.');
    }
  }

  async function handleRemoveQueueItem(itemId: string) {
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(snapshot.room.room_code)}/queue?itemId=${encodeURIComponent(itemId)}`,
        { method: 'DELETE' }
      );
      const data = await res.json();
      if (res.ok) {
        setQueue(data.queue);
        broadcastQueueUpdate({
          queue: data.queue,
          queueRevision: data.settings?.queue_revision,
        });
      }
    } catch {
      setActionError('Gagal menghapus lagu dari antrian.');
    }
  }

  async function sendHostPlaybackCommand(
    action: 'play' | 'pause' | 'seek' | 'next' | 'previous' | 'play_item' | 'ended',
    extra?: { positionSeconds?: number; queueItemId?: string }
  ) {
    if (!isHost) return;
    setActionError(null);
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(snapshot.room.room_code)}/playback`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId,
            action,
            ...extra,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menjalankan perintah playback.');
      }
      if (data.queue) {
        setQueue(data.queue);
        broadcastQueueUpdate({
          queue: data.queue,
          playbackState: data.playbackState,
        });
      }
      if (data.playbackState) {
        applyPlaybackToPlayer(data.playbackState);
        broadcastPlaybackUpdate({ playbackState: data.playbackState });
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal memperbarui playback.'
      );
    }
  }

  async function updateRoomSettings(patch: {
    loopMode?: LoopMode;
    shuffleEnabled?: boolean;
    autoRecommendationEnabled?: boolean;
  }) {
    if (!isHost) return;
    setActionError(null);
    try {
      const res = await fetch(
        `/api/rooms/${encodeURIComponent(snapshot.room.room_code)}/settings`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, ...patch }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengubah mode playback.');
      }
      if (data.settings) {
        setSettings(data.settings);
        broadcastSettingsUpdate({ settings: data.settings });
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Gagal mengubah mode playback.'
      );
    }
  }

  function handleCycleLoopMode() {
    const nextMap: Record<LoopMode, LoopMode> = {
      off: 'all',
      all: 'one',
      one: 'off',
    };
    void updateRoomSettings({ loopMode: nextMap[settings.loop_mode] });
  }

  function handlePlayerStateChange(nextState: YTPlayerStateName) {
    setPlayerState(nextState);
    if (!isHost) return;

    if (nextState === 'ended') {
      void sendHostPlaybackCommand('ended');
      return;
    }

    if (suppressHostStateSyncRef.current) return;

    const currentPos = playerRef.current?.getCurrentTime() ?? 0;
    if (nextState === 'paused' && playbackState.status !== 'paused') {
      void sendHostPlaybackCommand('pause', { positionSeconds: currentPos });
    } else if (nextState === 'playing' && playbackState.status !== 'playing') {
      void sendHostPlaybackCommand('play', { positionSeconds: currentPos });
    }
  }

  const currentQueueItem = queue.find(
    (item) =>
      item.id === playbackState.current_queue_item_id ||
      item.video_id === playbackState.current_video_id
  );

  return (
    <div className="min-h-screen flex flex-col">
      {/* Room Header */}
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-base font-bold tracking-tight hover:opacity-80"
            >
              JAMMING
            </Link>
            <Separator orientation="vertical" className="h-5" />
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Room</span>
              <code className="rounded bg-muted px-2 py-0.5 font-mono text-sm font-semibold tracking-wider">
                {snapshot.room.room_code}
              </code>
              {isHost && (
                <Badge
                  variant="outline"
                  className="border-amber-500/40 bg-amber-500/10 text-amber-400 gap-1 text-[11px]"
                >
                  <Crown className="h-3 w-3" />
                  Host
                </Badge>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {getConnectionBadge(connectionState)}
            <Badge variant="secondary" className="gap-1">
              <Users className="h-3 w-3" />
              {onlineMembers.length} online
            </Badge>
            <Button
              size="sm"
              variant="outline"
              onClick={handleCopyInvite}
              className="gap-1.5"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Invite Link
                </>
              )}
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left / Main Column: Player + Search/Add + Queue */}
          <div className="space-y-7 lg:col-span-8">
            {/* Search / Add YouTube Video */}
            <Card className="border-border/80">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Search className="h-4 w-4 text-emerald-400" />
                  Cari Video YouTube atau Tempel Link
                </CardTitle>
                <CardDescription>
                  Ketik judul lagu/video untuk mencari langsung, atau tempel link
                  YouTube. Video otomatis masuk ke antrian (queue).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <form
                  onSubmit={handleSearchOrAddUrl}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <Input
                    placeholder="Cari lagu di YouTube atau tempel link https://youtu.be/..."
                    value={queryInput}
                    onChange={(e) => setQueryInput(e.target.value)}
                    disabled={searching}
                  />
                  <Button type="submit" disabled={searching} className="shrink-0">
                    {searching ? (
                      <>
                        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                        Memproses...
                      </>
                    ) : (
                      'Cari / Tambah'
                    )}
                  </Button>
                </form>

                {actionError && (
                  <p role="alert" className="text-xs text-destructive">
                    {actionError}
                  </p>
                )}

                {/* Search Results */}
                {searchResults.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">
                        Hasil Pencarian YouTube
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-xs"
                        onClick={() => setSearchResults([])}
                      >
                        Tutup
                      </Button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {searchResults.map((item) => (
                        <div
                          key={item.videoId}
                          className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-muted/20 p-2"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            className="h-12 w-20 shrink-0 rounded object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-xs font-medium leading-snug">
                              {item.title}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {item.channelName}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-8 shrink-0 px-2"
                            disabled={addingVideoId === item.videoId}
                            onClick={() => void addVideoToQueue(item)}
                          >
                            {addingVideoId === item.videoId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Plus className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Official YouTube Player + Host Controls */}
            <Card className="border-border/80">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <PlaySquare className="h-4 w-4 text-emerald-400" />
                    {currentQueueItem ? currentQueueItem.title : 'YouTube Player'}
                  </CardTitle>
                  <Badge
                    variant="outline"
                    className="font-mono text-[11px] uppercase"
                  >
                    {playbackState.status} • {playerState}
                  </Badge>
                </div>
                {currentQueueItem && (
                  <CardDescription>
                    {currentQueueItem.channel_name}
                    {currentQueueItem.duration_seconds > 0
                      ? ` • ${formatDuration(currentQueueItem.duration_seconds)}`
                      : ''}
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                <YouTubePlayer
                  ref={playerRef}
                  videoId={activeVideoId}
                  startSeconds={initialStartSeconds}
                  autoplayOnLoad={playbackState.status === 'playing'}
                  onStateChange={handlePlayerStateChange}
                  onAutoplayBlockedChange={(blocked) => {
                    updateSyncState(blocked ? 'playback_blocked' : 'synced');
                  }}
                />

                {/* Playback Control Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5">
                  {isHost ? (
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={queue.length === 0}
                        onClick={() => void sendHostPlaybackCommand('previous')}
                        title="Sebelumnya"
                      >
                        <SkipBack className="h-4 w-4" />
                      </Button>

                      {playbackState.status === 'playing' ? (
                        <Button
                          size="sm"
                          disabled={!activeVideoId}
                          onClick={() =>
                            void sendHostPlaybackCommand('pause', {
                              positionSeconds:
                                playerRef.current?.getCurrentTime() ?? 0,
                            })
                          }
                          className="gap-1.5"
                        >
                          <Pause className="h-4 w-4" />
                          Pause
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          disabled={!activeVideoId}
                          onClick={() =>
                            void sendHostPlaybackCommand('play', {
                              positionSeconds:
                                playerRef.current?.getCurrentTime() ?? 0,
                            })
                          }
                          className="gap-1.5"
                        >
                          <Play className="h-4 w-4" />
                          Play
                        </Button>
                      )}

                      <Button
                        size="sm"
                        variant="outline"
                        disabled={queue.length === 0}
                        onClick={() => void sendHostPlaybackCommand('next')}
                        title="Skip ke antrian berikutnya"
                      >
                        <SkipForward className="h-4 w-4" />
                      </Button>

                      <Separator orientation="vertical" className="mx-1 h-5" />

                      <Button
                        size="sm"
                        variant={
                          settings.loop_mode === 'off' ? 'outline' : 'secondary'
                        }
                        onClick={handleCycleLoopMode}
                        className="gap-1.5 text-xs"
                        title="Ubah mode Loop (Off / All / One)"
                      >
                        {settings.loop_mode === 'one' ? (
                          <Repeat1 className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Repeat
                            className={`h-3.5 w-3.5 ${
                              settings.loop_mode === 'all'
                                ? 'text-emerald-400'
                                : ''
                            }`}
                          />
                        )}
                        {settings.loop_mode === 'off'
                          ? 'Loop Off'
                          : settings.loop_mode === 'all'
                            ? 'Loop All'
                            : 'Loop One'}
                      </Button>

                      <Button
                        size="sm"
                        variant={
                          settings.shuffle_enabled ? 'secondary' : 'outline'
                        }
                        onClick={() =>
                          void updateRoomSettings({
                            shuffleEnabled: !settings.shuffle_enabled,
                          })
                        }
                        className="gap-1.5 text-xs"
                        title="Acak urutan playback (sinkron semua anggota)"
                      >
                        <Shuffle
                          className={`h-3.5 w-3.5 ${
                            settings.shuffle_enabled ? 'text-sky-400' : ''
                          }`}
                        />
                        Shuffle {settings.shuffle_enabled ? 'On' : 'Off'}
                      </Button>

                      <Button
                        size="sm"
                        variant={
                          settings.auto_recommendation_enabled
                            ? 'secondary'
                            : 'outline'
                        }
                        onClick={() =>
                          void updateRoomSettings({
                            autoRecommendationEnabled:
                              !settings.auto_recommendation_enabled,
                          })
                        }
                        className="gap-1.5 text-xs"
                        title="Otomatis tambahkan & putar video rekomendasi saat antrian habis"
                      >
                        <Sparkles
                          className={`h-3.5 w-3.5 ${
                            settings.auto_recommendation_enabled
                              ? 'text-violet-400'
                              : ''
                          }`}
                        />
                        Auto Rec{' '}
                        {settings.auto_recommendation_enabled ? 'On' : 'Off'}
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Lock className="h-3.5 w-3.5 text-amber-400" />
                        <span>
                          Playback dikendalikan Host. Kamu tetap bisa kelola
                          antrian.
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-[11px] gap-1">
                          {settings.loop_mode === 'one' ? (
                            <Repeat1 className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Repeat className="h-3 w-3" />
                          )}
                          Loop: {settings.loop_mode}
                        </Badge>
                        {settings.shuffle_enabled && (
                          <Badge
                            variant="outline"
                            className="text-[11px] gap-1 border-sky-500/40 text-sky-400"
                          >
                            <Shuffle className="h-3 w-3" />
                            Shuffle
                          </Badge>
                        )}
                        {settings.auto_recommendation_enabled && (
                          <Badge
                            variant="outline"
                            className="text-[11px] gap-1 border-violet-500/40 text-violet-400"
                          >
                            <Sparkles className="h-3 w-3" />
                            Auto Rec
                          </Badge>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Collaborative Queue */}
            <Card className="border-border/80">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ListMusic className="h-4 w-4 text-sky-400" />
                    Antrian (Queue)
                  </CardTitle>
                  <span className="text-xs text-muted-foreground">
                    {queue.length} video
                  </span>
                </div>
                <CardDescription>
                  Semua anggota dapat menambah, mengurutkan, atau menghapus video
                  dari antrian.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {queue.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
                    Antrian kosong. Cari lagu atau tempel link YouTube di atas!
                  </div>
                ) : (
                  queue.map((item, idx) => {
                    const isPlayingItem =
                      item.id === playbackState.current_queue_item_id;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
                          isPlayingItem
                            ? 'border-emerald-500/50 bg-emerald-500/10'
                            : 'border-border/60 bg-muted/20'
                        }`}
                      >
                        <span className="w-5 text-center font-mono text-xs text-muted-foreground">
                          {idx + 1}
                        </span>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.thumbnail_url}
                          alt={item.title}
                          className="h-11 w-16 shrink-0 rounded object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-medium">
                              {item.title}
                            </p>
                            {isPlayingItem && (
                              <Badge
                                variant="outline"
                                className="shrink-0 border-emerald-500/40 text-[10px] text-emerald-400"
                              >
                                Diputar
                              </Badge>
                            )}
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {item.channel_name}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {isHost && !isPlayingItem && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="h-7 px-2 text-xs gap-1"
                              onClick={() =>
                                void sendHostPlaybackCommand('play_item', {
                                  queueItemId: item.id,
                                })
                              }
                            >
                              <Play className="h-3 w-3" />
                              Putar
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0"
                            disabled={idx === 0}
                            onClick={() => void handleReorder(idx, -1)}
                            title="Naikkan urutan"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0"
                            disabled={idx === queue.length - 1}
                            onClick={() => void handleReorder(idx, 1)}
                            title="Turunkan urutan"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() => void handleRemoveQueueItem(item.id)}
                            title="Hapus dari antrian"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Live Room Members (Supabase Realtime Presence) */}
          <aside className="lg:col-span-4">
            <Card className="border-border/80">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center justify-between text-base">
                  <span className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-violet-400" />
                    Room Members
                  </span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {onlineMembers.length} / 10
                  </span>
                </CardTitle>
                <CardDescription>
                  Daftar anggota aktif via Supabase Realtime Presence.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {onlineMembers.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Menghubungkan ke channel presence...
                  </p>
                ) : (
                  onlineMembers.map((member) => {
                    const isSelf = member.user_id === userId;
                    const syncInfo = getSyncLabel(member.sync_state);
                    return (
                      <div
                        key={member.user_id}
                        className="flex items-center justify-between rounded-lg border border-border/60 bg-muted/30 px-3 py-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                            <span className="truncate text-sm font-medium">
                              {member.display_name}
                            </span>
                            {isSelf && (
                              <span className="text-[11px] text-muted-foreground">
                                (Kamu)
                              </span>
                            )}
                            {member.is_creator && (
                              <Crown
                                className="h-3.5 w-3.5 shrink-0 text-amber-400"
                                aria-label="Room Host"
                              />
                            )}
                          </div>
                          <p className="pl-3.5 text-[11px] text-muted-foreground">
                            {member.connection_state} •{' '}
                            <span className={syncInfo.className}>
                              {syncInfo.label}
                            </span>
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </aside>
        </div>
      </main>
    </div>
  );
}
