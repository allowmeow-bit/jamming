import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { normalizeRoomCode } from '@/lib/room-utils';

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const roomCode = normalizeRoomCode(code);

    if (!roomCode || roomCode.length < 4) {
      return NextResponse.json(
        { error: 'Invalid room code.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();

    const { data: room, error: roomError } = await supabase
      .from('rooms')
      .select('*')
      .eq('room_code', roomCode)
      .single();

    if (roomError || !room) {
      return NextResponse.json({ error: 'Room not found.' }, { status: 404 });
    }

    if (
      room.status !== 'active' ||
      new Date(room.expires_at).getTime() <= Date.now()
    ) {
      return NextResponse.json(
        { error: 'This room is no longer active or has expired.' },
        { status: 410 }
      );
    }

    const [membersRes, queueRes, playbackRes, settingsRes] = await Promise.all([
      supabase
        .from('room_members')
        .select('*')
        .eq('room_id', room.id)
        .order('joined_at', { ascending: true }),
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

    if (membersRes.error) throw membersRes.error;
    if (queueRes.error) throw queueRes.error;
    if (playbackRes.error) throw playbackRes.error;
    if (settingsRes.error) throw settingsRes.error;

    return NextResponse.json(
      {
        room,
        members: membersRes.data ?? [],
        queue: queueRes.data ?? [],
        playbackState: playbackRes.data,
        settings: settingsRes.data,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
      }
    );
  } catch (err) {
    console.error('[GET /api/rooms/[code]] Error:', err);
    const message =
      err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
