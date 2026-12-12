'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Radio, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ThemeToggle } from '@/components/theme-toggle';
import {
  getOrCreateGuestUserId,
  getSavedDisplayName,
  saveDisplayName,
} from '@/lib/guest-identity';
import type { Room, RoomMember } from '@/types/jamming';

interface JoinRoomGateProps {
  room: Room;
  memberCount: number;
  onJoined: (member: RoomMember, userId: string) => void;
}

export function JoinRoomGate({
  room,
  memberCount,
  onJoined,
}: JoinRoomGateProps) {
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = getSavedDisplayName();
    if (saved) setDisplayName(saved);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const name = displayName.trim();
    if (!name) {
      setError('Display name wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const userId = getOrCreateGuestUserId();
      saveDisplayName(name);

      const res = await fetch(
        `/api/rooms/${encodeURIComponent(room.room_code)}/join`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ displayName: name, userId }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal masuk ke room.');
      }

      onJoined(data.member, data.userId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.');
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-5 py-12">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Beranda
          </Link>
          <ThemeToggle />
        </div>

        <Card className="border-border/80">
          <CardHeader>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <Radio className="h-3.5 w-3.5" />
                Room Aktif
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Users className="h-3.5 w-3.5" />
                {memberCount} anggota terdaftar
              </span>
            </div>
            <CardTitle className="text-2xl tracking-wider font-mono pt-1">
              {room.room_code}
            </CardTitle>
            <CardDescription>
              Masukkan display name untuk bergabung ke sesi mendengarkan
              bersama.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="join-display-name">Display Name</Label>
                <Input
                  id="join-display-name"
                  placeholder="Nama tampilanmu"
                  maxLength={32}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  autoFocus
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {error}
                </div>
              )}

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? 'Bergabung...' : 'Join Room'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
