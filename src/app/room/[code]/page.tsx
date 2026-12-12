'use client';

import { Suspense, use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { JoinRoomGate } from '@/components/room/join-room-gate';
import { RoomShell } from '@/components/room/room-shell';
import { getOrCreateGuestUserId } from '@/lib/guest-identity';
import type { RoomMember, RoomSnapshot } from '@/types/jamming';

function RoomPageContent({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [currentMember, setCurrentMember] = useState<RoomMember | null>(null);
  const [userId, setUserId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRoom = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const localUserId = getOrCreateGuestUserId();
      setUserId(localUserId);

      const res = await fetch(
        `/api/rooms/${encodeURIComponent(code)}?t=${Date.now()}`,
        {
          cache: 'no-store',
        }
      );
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Room tidak ditemukan.');
      }

      const loadedSnapshot = data as RoomSnapshot;
      setSnapshot(loadedSnapshot);

      const existing = loadedSnapshot.members.find(
        (m) => m.user_id === localUserId
      );
      if (existing) {
        setCurrentMember(existing);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat room.');
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void loadRoom();
  }, [loadRoom]);

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Memuat room {code.toUpperCase()}...
        </div>
      </main>
    );
  }

  if (error || !snapshot) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <Card className="w-full max-w-md border-border/80">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg text-destructive">
              <AlertCircle className="h-5 w-5" />
              Room Tidak Tersedia
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {error ?? 'Room tidak ditemukan atau sudah kedaluwarsa.'}
            </p>
            <Link href="/" className="block">
              <Button variant="secondary" className="w-full gap-1.5">
                <ArrowLeft className="h-4 w-4" />
                Kembali ke Beranda
              </Button>
            </Link>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (!currentMember) {
    return (
      <JoinRoomGate
        room={snapshot.room}
        memberCount={snapshot.members.length}
        onJoined={(member, joinedUserId) => {
          setUserId(joinedUserId);
          setCurrentMember(member);
          setSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  members: [
                    ...prev.members.filter((m) => m.user_id !== joinedUserId),
                    member,
                  ],
                }
              : prev
          );
        }}
      />
    );
  }

  return (
    <RoomShell
      snapshot={snapshot}
      currentMember={currentMember}
      userId={userId}
    />
  );
}

export default function RoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center px-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat room...
          </div>
        </main>
      }
    >
      <RoomPageContent params={params} />
    </Suspense>
  );
}
