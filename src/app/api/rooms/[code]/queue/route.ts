import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { normalizeRoomCode } from '@/lib/room-utils';

async function getActiveRoom(roomCode: string) {
  const supabase = getSupabaseAdminClient();
  const { data: room, error } = await supabase
    .from('rooms')
    .select('*')
    .eq('room_code', roomCode)
    .eq('status', 'active')
    .single();
  if (error || !room) return null;
  return room;
}

async function fetchQueueAndState(roomId: string) {
  const supabase = getSupabaseAdminClient();
  const [queueRes, playbackRes, settingsRes] = await Promise.all([
    supabase
      .from('queue_items')
      .select('*')
      .eq('room_id', roomId)
      .order('position', { ascending: true }),
    supabase
      .from('playback_states')
      .select('*')
      .eq('room_id', roomId)
      .single(),
    supabase
      .from('room_settings')
      .select('*')
      .eq('room_id', roomId)
      .single(),
  ]);

  return {
    queue: queueRes.data ?? [],
    playbackState: playbackRes.data,
    settings: settingsRes.data,
  };
}

// POST /api/rooms/[code]/queue — Add video to queue (Host & Member)
export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const roomCode = normalizeRoomCode(code);
    const room = await getActiveRoom(roomCode);
    if (!room) {
      return NextResponse.json({ error: 'Room tidak ditemukan.' }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const {
      userId,
      videoId,
      title,
      channelName = '',
      thumbnailUrl = '',
      durationSeconds = 0,
    } = body;

    if (!userId || !videoId || !title) {
      return NextResponse.json(
        { error: 'userId, videoId, dan title wajib diisi.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();

    // Get current queue length & settings
    const { queue: existingQueue, playbackState, settings } =
      await fetchQueueAndState(room.id);
    const nextPosition = existingQueue.length;

    const { data: inserted, error: insertErr } = await supabase
      .from('queue_items')
      .insert({
        room_id: room.id,
        video_id: String(videoId),
        title: String(title),
        channel_name: String(channelName),
        thumbnail_url: String(thumbnailUrl),
        duration_seconds: Math.max(0, Number(durationSeconds) || 0),
        added_by: String(userId),
        position: nextPosition,
      })
      .select('*')
      .single();

    if (insertErr) throw insertErr;

    // Increment queue_revision
    const nextQueueRev = (settings?.queue_revision ?? 0) + 1;
    await supabase
      .from('room_settings')
      .update({ queue_revision: nextQueueRev })
      .eq('room_id', room.id);

    // Auto-start playback if nothing is currently playing
    const shouldAutoStart =
      !playbackState?.current_video_id ||
      playbackState.status === 'stopped' ||
      playbackState.status === 'ended';

    if (shouldAutoStart && inserted) {
      await supabase
        .from('playback_states')
        .update({
          current_video_id: inserted.video_id,
          current_queue_item_id: inserted.id,
          status: 'playing',
          position_seconds: 0,
          server_updated_at: new Date().toISOString(),
          revision: (playbackState?.revision ?? 0) + 1,
        })
        .eq('room_id', room.id);
    }

    const updated = await fetchQueueAndState(room.id);
    return NextResponse.json(updated, { status: 201 });
  } catch (err) {
    console.error('[POST /api/rooms/[code]/queue] Error:', err);
    return NextResponse.json(
      { error: 'Gagal menambahkan video ke queue.' },
      { status: 500 }
    );
  }
}

// PATCH /api/rooms/[code]/queue — Reorder queue (Host & Member)
export async function PATCH(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const roomCode = normalizeRoomCode(code);
    const room = await getActiveRoom(roomCode);
    if (!room) {
      return NextResponse.json({ error: 'Room tidak ditemukan.' }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const orderedItemIds: string[] = Array.isArray(body.orderedItemIds)
      ? body.orderedItemIds
      : [];

    if (orderedItemIds.length === 0) {
      return NextResponse.json(
        { error: 'orderedItemIds wajib diisi.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();

    await Promise.all(
      orderedItemIds.map((id, index) =>
        supabase
          .from('queue_items')
          .update({ position: index })
          .eq('id', id)
          .eq('room_id', room.id)
      )
    );

    const { data: settings } = await supabase
      .from('room_settings')
      .select('queue_revision')
      .eq('room_id', room.id)
      .single();

    await supabase
      .from('room_settings')
      .update({ queue_revision: (settings?.queue_revision ?? 0) + 1 })
      .eq('room_id', room.id);

    const updated = await fetchQueueAndState(room.id);
    return NextResponse.json(updated);
  } catch (err) {
    console.error('[PATCH /api/rooms/[code]/queue] Error:', err);
    return NextResponse.json(
      { error: 'Gagal mengubah urutan queue.' },
      { status: 500 }
    );
  }
}

// DELETE /api/rooms/[code]/queue — Remove item or clear queue (Host & Member)
export async function DELETE(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const roomCode = normalizeRoomCode(code);
    const room = await getActiveRoom(roomCode);
    if (!room) {
      return NextResponse.json({ error: 'Room tidak ditemukan.' }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get('itemId');
    const clearAll = searchParams.get('clear') === 'true';

    const supabase = getSupabaseAdminClient();

    if (clearAll) {
      await supabase.from('queue_items').delete().eq('room_id', room.id);
    } else if (itemId) {
      await supabase
        .from('queue_items')
        .delete()
        .eq('id', itemId)
        .eq('room_id', room.id);

      // Re-index remaining items
      const { data: remaining } = await supabase
        .from('queue_items')
        .select('id')
        .eq('room_id', room.id)
        .order('position', { ascending: true });

      if (remaining && remaining.length > 0) {
        await Promise.all(
          remaining.map((item, idx) =>
            supabase
              .from('queue_items')
              .update({ position: idx })
              .eq('id', item.id)
          )
        );
      }
    } else {
      return NextResponse.json(
        { error: 'Berikan itemId atau clear=true.' },
        { status: 400 }
      );
    }

    const { data: settings } = await supabase
      .from('room_settings')
      .select('queue_revision')
      .eq('room_id', room.id)
      .single();

    await supabase
      .from('room_settings')
      .update({ queue_revision: (settings?.queue_revision ?? 0) + 1 })
      .eq('room_id', room.id);

    const updated = await fetchQueueAndState(room.id);
    return NextResponse.json(updated);
  } catch (err) {
    console.error('[DELETE /api/rooms/[code]/queue] Error:', err);
    return NextResponse.json(
      { error: 'Gagal menghapus item dari queue.' },
      { status: 500 }
    );
  }
}
