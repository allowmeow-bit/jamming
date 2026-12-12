import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import {
  isValidUuid,
  MAX_ROOM_MEMBERS,
  normalizeRoomCode,
  sanitizeDisplayName,
} from '@/lib/room-utils';

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const roomCode = normalizeRoomCode(code);
    const body = await request.json().catch(() => ({}));
    const displayName = sanitizeDisplayName(String(body.displayName ?? ''));
    const rawUserId = String(body.userId ?? '');
    const userId = isValidUuid(rawUserId) ? rawUserId : crypto.randomUUID();

    if (!roomCode) {
      return NextResponse.json(
        { error: 'Invalid room code.' },
        { status: 400 }
      );
    }

    if (!displayName) {
      return NextResponse.json(
        { error: 'Display name is required (1-32 characters).' },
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

    // Check existing members for capacity limit (MVP: 2-10 users)
    const { data: existingMembers, error: membersErr } = await supabase
      .from('room_members')
      .select('user_id')
      .eq('room_id', room.id);

    if (membersErr) throw membersErr;

    const alreadyMember = (existingMembers ?? []).some(
      (m) => m.user_id === userId
    );

    if (!alreadyMember && (existingMembers?.length ?? 0) >= MAX_ROOM_MEMBERS) {
      return NextResponse.json(
        { error: `Room is full (maximum ${MAX_ROOM_MEMBERS} members).` },
        { status: 403 }
      );
    }

    const now = new Date().toISOString();
    const { data: member, error: upsertError } = await supabase
      .from('room_members')
      .upsert(
        {
          room_id: room.id,
          user_id: userId,
          display_name: displayName,
          is_online: true,
          last_seen_at: now,
        },
        { onConflict: 'room_id,user_id' }
      )
      .select('*')
      .single();

    if (upsertError) throw upsertError;

    return NextResponse.json({
      room,
      member,
      userId,
    });
  } catch (err) {
    console.error('[POST /api/rooms/[code]/join] Error:', err);
    const message =
      err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
