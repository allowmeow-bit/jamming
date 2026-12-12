import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase/server';
import { normalizeRoomCode } from '@/lib/room-utils';
import type { LoopMode } from '@/types/jamming';

const VALID_LOOP_MODES: LoopMode[] = ['off', 'all', 'one'];

// PATCH /api/rooms/[code]/settings — Update Loop / Shuffle / Auto-Recommendation (Host only)
export async function PATCH(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const roomCode = normalizeRoomCode(code);
    const body = await request.json().catch(() => ({}));
    const userId = String(body.userId ?? '');

    if (!userId) {
      return NextResponse.json(
        { error: 'userId wajib diisi.' },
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
      return NextResponse.json(
        { error: 'Room tidak ditemukan.' },
        { status: 404 }
      );
    }

    if (room.created_by !== userId) {
      return NextResponse.json(
        { error: 'Hanya Host yang dapat mengubah mode playback.' },
        { status: 403 }
      );
    }

    const patch: Record<string, unknown> = {};

    if (typeof body.loopMode === 'string') {
      if (!VALID_LOOP_MODES.includes(body.loopMode as LoopMode)) {
        return NextResponse.json(
          { error: 'loopMode tidak valid (off, all, one).' },
          { status: 400 }
        );
      }
      patch.loop_mode = body.loopMode;
    }

    if (typeof body.shuffleEnabled === 'boolean') {
      patch.shuffle_enabled = body.shuffleEnabled;
      patch.shuffle_seed = body.shuffleEnabled
        ? crypto.randomBytes(8).toString('hex')
        : null;
    }

    if (typeof body.autoRecommendationEnabled === 'boolean') {
      patch.auto_recommendation_enabled = body.autoRecommendationEnabled;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json(
        { error: 'Tidak ada pengaturan yang diubah.' },
        { status: 400 }
      );
    }

    const { data: updatedSettings, error: updateErr } = await supabase
      .from('room_settings')
      .update(patch)
      .eq('room_id', room.id)
      .select('*')
      .single();

    if (updateErr) throw updateErr;

    return NextResponse.json({ settings: updatedSettings });
  } catch (err) {
    console.error('[PATCH /api/rooms/[code]/settings] Error:', err);
    return NextResponse.json(
      { error: 'Gagal memperbarui mode playback.' },
      { status: 500 }
    );
  }
}
