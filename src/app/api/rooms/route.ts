import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import {
  generateRoomCode,
  isValidUuid,
  sanitizeDisplayName,
} from '@/lib/room-utils';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const displayName = sanitizeDisplayName(String(body.displayName ?? ''));
    const rawUserId = String(body.userId ?? '');
    const userId = isValidUuid(rawUserId) ? rawUserId : crypto.randomUUID();

    if (!displayName) {
      return NextResponse.json(
        { error: 'Display name is required (1-32 characters).' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();

    // Generate a unique room code with retry on collision
    let room = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const roomCode = generateRoomCode();
      const { data, error } = await supabase
        .from('rooms')
        .insert({
          room_code: roomCode,
          created_by: userId,
          status: 'active',
        })
        .select('*')
        .single();

      if (!error && data) {
        room = data;
        break;
      }

      // 23505 = unique_violation on room_code -> retry
      if (error?.code !== '23505') {
        throw error;
      }
    }

    if (!room) {
      return NextResponse.json(
        { error: 'Failed to generate a unique room code. Please try again.' },
        { status: 500 }
      );
    }

    // Initialize default room_settings, playback_states, and creator membership
    const [settingsRes, playbackRes, memberRes] = await Promise.all([
      supabase.from('room_settings').insert({
        room_id: room.id,
        loop_mode: 'off',
        shuffle_enabled: false,
        auto_recommendation_enabled: false,
        queue_revision: 0,
      }),
      supabase.from('playback_states').insert({
        room_id: room.id,
        current_video_id: null,
        current_queue_item_id: null,
        status: 'stopped',
        position_seconds: 0,
        scheduled_start_at: null,
        revision: 0,
      }),
      supabase
        .from('room_members')
        .insert({
          room_id: room.id,
          user_id: userId,
          display_name: displayName,
          is_online: true,
        })
        .select('*')
        .single(),
    ]);

    if (settingsRes.error) throw settingsRes.error;
    if (playbackRes.error) throw playbackRes.error;
    if (memberRes.error) throw memberRes.error;

    return NextResponse.json(
      {
        room,
        member: memberRes.data,
        userId,
        sharePath: `/room/${room.room_code}`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[POST /api/rooms] Error:', err);
    const message =
      err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
