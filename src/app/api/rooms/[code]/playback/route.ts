import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { normalizeRoomCode } from '@/lib/room-utils';
import { getEffectiveQueueOrder } from '@/lib/shuffle';
import { findRecommendedYouTubeVideo } from '@/lib/youtube-recommendation';
import type { LoopMode, QueueItem } from '@/types/jamming';

type PlaybackAction =
  | 'play'
  | 'pause'
  | 'seek'
  | 'next'
  | 'previous'
  | 'play_item'
  | 'ended';

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const roomCode = normalizeRoomCode(code);
    const body = await request.json().catch(() => ({}));
    const userId = String(body.userId ?? '');
    const action = body.action as PlaybackAction;

    if (!userId || !action) {
      return NextResponse.json(
        { error: 'userId dan action wajib diisi.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();

    const { data: room, error: roomErr } = await supabase
      .from('rooms')
      .select('*')
      .eq('room_code', roomCode)
      .eq('status', 'active')
      .single();

    if (roomErr || !room) {
      return NextResponse.json({ error: 'Room tidak ditemukan.' }, { status: 404 });
    }

    // Strict Host-Only Playback Control
    if (room.created_by !== userId) {
      return NextResponse.json(
        { error: 'Hanya Host yang dapat mengontrol playback.' },
        { status: 403 }
      );
    }

    const [queueRes, playbackRes, settingsRes] = await Promise.all([
      supabase
        .from('queue_items')
        .select('*')
        .eq('room_id', room.id)
        .order('position', { ascending: true }),
      supabase
        .from('playback_states')
        .select('*')
        .eq('room_id', room.id)
        .single(),
      supabase
        .from('room_settings')
        .select('*')
        .eq('room_id', room.id)
        .single(),
    ]);

    const rawQueue = (queueRes.data ?? []) as QueueItem[];
    const current = playbackRes.data;
    const settings = settingsRes.data;
    if (!current) {
      return NextResponse.json(
        { error: 'Playback state tidak ditemukan.' },
        { status: 404 }
      );
    }

    const loopMode: LoopMode = (settings?.loop_mode as LoopMode) ?? 'off';
    const shuffleEnabled = Boolean(settings?.shuffle_enabled);
    const shuffleSeed: string | null = settings?.shuffle_seed ?? null;
    const autoRecEnabled = Boolean(settings?.auto_recommendation_enabled);

    const effectiveQueue = getEffectiveQueueOrder(
      rawQueue,
      shuffleEnabled,
      shuffleSeed
    );

    const now = new Date().toISOString();
    const nextRev = (current.revision ?? 0) + 1;
    let updatedQueueForResponse: QueueItem[] | null = null;

    let patch: Record<string, unknown> = {
      server_updated_at: now,
      revision: nextRev,
    };

    const currentIdx = effectiveQueue.findIndex(
      (item) => item.id === current.current_queue_item_id
    );

    switch (action) {
      case 'play': {
        patch = {
          ...patch,
          status: 'playing',
          position_seconds:
            typeof body.positionSeconds === 'number'
              ? Math.max(0, body.positionSeconds)
              : Number(current.position_seconds ?? 0),
        };
        break;
      }

      case 'pause': {
        patch = {
          ...patch,
          status: 'paused',
          position_seconds:
            typeof body.positionSeconds === 'number'
              ? Math.max(0, body.positionSeconds)
              : Number(current.position_seconds ?? 0),
        };
        break;
      }

      case 'seek': {
        patch = {
          ...patch,
          position_seconds: Math.max(0, Number(body.positionSeconds ?? 0)),
        };
        break;
      }

      case 'play_item': {
        const target = rawQueue.find((item) => item.id === body.queueItemId);
        if (!target) {
          return NextResponse.json(
            { error: 'Item antrian tidak ditemukan.' },
            { status: 404 }
          );
        }
        patch = {
          ...patch,
          current_video_id: target.video_id,
          current_queue_item_id: target.id,
          status: 'playing',
          position_seconds: 0,
        };
        break;
      }

      case 'ended': {
        // Loop One: repeat current video from 0s
        if (loopMode === 'one' && current.current_video_id) {
          patch = {
            ...patch,
            status: 'playing',
            position_seconds: 0,
          };
          break;
        }

        let nextItem: QueueItem | undefined =
          currentIdx >= 0 ? effectiveQueue[currentIdx + 1] : effectiveQueue[0];

        // Loop All: wrap back to first item
        if (!nextItem && loopMode === 'all' && effectiveQueue.length > 0) {
          nextItem = effectiveQueue[0];
        }

        if (nextItem) {
          patch = {
            ...patch,
            current_video_id: nextItem.video_id,
            current_queue_item_id: nextItem.id,
            status: 'playing',
            position_seconds: 0,
          };
        } else if (loopMode === 'off' && autoRecEnabled) {
          // Auto Recommendation: find 1 valid embeddable candidate, add to queue & play
          const lastItem =
            rawQueue.find((i) => i.id === current.current_queue_item_id) ??
            rawQueue[rawQueue.length - 1];

          const { data: historyRows } = await supabase
            .from('playback_history')
            .select('video_id')
            .eq('room_id', room.id)
            .order('played_at', { ascending: false })
            .limit(30);

          const excludeIds = new Set<string>([
            ...rawQueue.map((i) => i.video_id),
            ...(historyRows ?? []).map((h) => h.video_id),
          ]);
          if (current.current_video_id) {
            excludeIds.add(current.current_video_id);
          }

          const candidate = await findRecommendedYouTubeVideo({
            seedTitle: lastItem?.title ?? '',
            seedChannel: lastItem?.channel_name ?? '',
            excludeVideoIds: excludeIds,
          });

          if (candidate) {
            const { data: insertedRec } = await supabase
              .from('queue_items')
              .insert({
                room_id: room.id,
                video_id: candidate.videoId,
                title: candidate.title,
                channel_name: candidate.channelName,
                thumbnail_url: candidate.thumbnailUrl,
                duration_seconds: 0,
                added_by: userId,
                position: rawQueue.length,
              })
              .select('*')
              .single();

            if (insertedRec) {
              await Promise.all([
                supabase
                  .from('room_settings')
                  .update({ queue_revision: (settings?.queue_revision ?? 0) + 1 })
                  .eq('room_id', room.id),
                supabase.from('playback_history').insert({
                  room_id: room.id,
                  video_id: candidate.videoId,
                  source: 'recommendation',
                }),
              ]);

              updatedQueueForResponse = [...rawQueue, insertedRec as QueueItem];
              patch = {
                ...patch,
                current_video_id: insertedRec.video_id,
                current_queue_item_id: insertedRec.id,
                status: 'playing',
                position_seconds: 0,
              };
            } else {
              patch = { ...patch, status: 'ended', position_seconds: 0 };
            }
          } else {
            patch = { ...patch, status: 'ended', position_seconds: 0 };
          }
        } else {
          patch = {
            ...patch,
            status: 'ended',
            position_seconds: 0,
          };
        }
        break;
      }

      case 'next': {
        let nextItem: QueueItem | undefined =
          currentIdx >= 0 ? effectiveQueue[currentIdx + 1] : effectiveQueue[0];

        if (!nextItem && loopMode === 'all' && effectiveQueue.length > 0) {
          nextItem = effectiveQueue[0];
        }

        if (nextItem) {
          patch = {
            ...patch,
            current_video_id: nextItem.video_id,
            current_queue_item_id: nextItem.id,
            status: 'playing',
            position_seconds: 0,
          };
        } else if (loopMode === 'off' && autoRecEnabled) {
          // Auto Recommendation: find 1 valid embeddable candidate, add to queue & play
          const lastItem =
            rawQueue.find((i) => i.id === current.current_queue_item_id) ??
            rawQueue[rawQueue.length - 1];

          const { data: historyRows } = await supabase
            .from('playback_history')
            .select('video_id')
            .eq('room_id', room.id)
            .order('played_at', { ascending: false })
            .limit(30);

          const excludeIds = new Set<string>([
            ...rawQueue.map((i) => i.video_id),
            ...(historyRows ?? []).map((h) => h.video_id),
          ]);
          if (current.current_video_id) {
            excludeIds.add(current.current_video_id);
          }

          const candidate = await findRecommendedYouTubeVideo({
            seedTitle: lastItem?.title ?? '',
            seedChannel: lastItem?.channel_name ?? '',
            excludeVideoIds: excludeIds,
          });

          if (candidate) {
            const { data: insertedRec } = await supabase
              .from('queue_items')
              .insert({
                room_id: room.id,
                video_id: candidate.videoId,
                title: candidate.title,
                channel_name: candidate.channelName,
                thumbnail_url: candidate.thumbnailUrl,
                duration_seconds: 0,
                added_by: userId,
                position: rawQueue.length,
              })
              .select('*')
              .single();

            if (insertedRec) {
              await Promise.all([
                supabase
                  .from('room_settings')
                  .update({ queue_revision: (settings?.queue_revision ?? 0) + 1 })
                  .eq('room_id', room.id),
                supabase.from('playback_history').insert({
                  room_id: room.id,
                  video_id: candidate.videoId,
                  source: 'recommendation',
                }),
              ]);

              updatedQueueForResponse = [...rawQueue, insertedRec as QueueItem];
              patch = {
                ...patch,
                current_video_id: insertedRec.video_id,
                current_queue_item_id: insertedRec.id,
                status: 'playing',
                position_seconds: 0,
              };
            } else {
              patch = { ...patch, status: 'ended', position_seconds: 0 };
            }
          } else {
            patch = { ...patch, status: 'ended', position_seconds: 0 };
          }
        } else {
          patch = {
            ...patch,
            status: 'ended',
            position_seconds: 0,
          };
        }
        break;
      }

      case 'previous': {
        let prevItem: QueueItem | undefined =
          currentIdx > 0 ? effectiveQueue[currentIdx - 1] : undefined;

        if (!prevItem && loopMode === 'all' && effectiveQueue.length > 0) {
          prevItem = effectiveQueue[effectiveQueue.length - 1];
        } else if (!prevItem && effectiveQueue.length > 0) {
          prevItem = effectiveQueue[0];
        }

        if (prevItem) {
          patch = {
            ...patch,
            current_video_id: prevItem.video_id,
            current_queue_item_id: prevItem.id,
            status: 'playing',
            position_seconds: 0,
          };
        }
        break;
      }

      default:
        return NextResponse.json(
          { error: 'Action playback tidak valid.' },
          { status: 400 }
        );
    }

    const { data: updatedPlayback, error: updateErr } = await supabase
      .from('playback_states')
      .update(patch)
      .eq('room_id', room.id)
      .select('*')
      .single();

    if (updateErr) throw updateErr;

    return NextResponse.json({
      playbackState: updatedPlayback,
      ...(updatedQueueForResponse ? { queue: updatedQueueForResponse } : {}),
    });
  } catch (err) {
    console.error('[POST /api/rooms/[code]/playback] Error:', err);
    return NextResponse.json(
      { error: 'Gagal memperbarui status playback.' },
      { status: 500 }
    );
  }
}
