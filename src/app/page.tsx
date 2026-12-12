'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Headphones, Link2, Music2, Radio, Users } from 'lucide-react';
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
import { normalizeRoomCode } from '@/lib/room-utils';

function extractRoomCode(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/room\/([A-Za-z0-9]+)/i);
  if (match?.[1]) {
    return normalizeRoomCode(match[1]);
  }
  return normalizeRoomCode(trimmed);
}

export default function LandingPage() {
  const router = useRouter();
  const [displayName, setDisplayName] = useState('');
  const [joinInput, setJoinInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = getSavedDisplayName();
    if (saved) setDisplayName(saved);
  }, []);

  async function handleCreateRoom(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const name = displayName.trim();
    if (!name) {
      setError('Masukkan display name terlebih dahulu.');
      return;
    }

    setCreating(true);
    try {
      const userId = getOrCreateGuestUserId();
      saveDisplayName(name);

      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: name, userId }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal membuat room.');
      }

      router.push(data.sharePath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.');
      setCreating(false);
    }
  }

  async function handleJoinRoom(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const name = displayName.trim();
    const code = extractRoomCode(joinInput);

    if (!name) {
      setError('Masukkan display name terlebih dahulu.');
      return;
    }
    if (!code) {
      setError('Masukkan Room Code atau link undangan yang valid.');
      return;
    }

    setJoining(true);
    try {
      const userId = getOrCreateGuestUserId();
      saveDisplayName(name);

      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: name, userId }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal bergabung ke room.');
      }

      router.push(`/room/${data.room.room_code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.');
      setJoining(false);
    }
  }

  return (
    <main className="min-h-screen flex flex-col justify-between px-5 py-8 sm:px-8 lg:px-10">
      <div className="mx-auto w-full max-w-3xl space-y-12">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold tracking-wide text-foreground">
            JAMMING
          </span>
          <ThemeToggle />
        </div>

        {/* Hero */}
        <header className="text-center space-y-4 pt-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-card px-4 py-1.5 text-xs font-medium text-muted-foreground shadow-xs">
            <Radio className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            Real-Time Collaborative YouTube Listening Room
          </div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Dengarkan bersama, lebih tenang.
          </h1>
          <p className="mx-auto max-w-lg text-base leading-relaxed text-muted-foreground">
            Buat room, bagikan link ke teman, susun antrian musik YouTube
            bersama, dan nikmati playback yang tersinkronisasi secara real-time.
          </p>
        </header>

        {/* Display Name + Actions */}
        <div className="space-y-6">
          <Card className="border-border/80">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Identitas Sesi</CardTitle>
              <CardDescription>
                Tidak perlu akun. Cukup masukkan nama tampilanmu untuk membuat
                atau masuk ke room.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Label htmlFor="display-name">Display Name</Label>
                <Input
                  id="display-name"
                  placeholder="Contoh: Iqbal"
                  maxLength={32}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
              {error}
            </div>
          )}

          <div className="grid gap-6 md:grid-cols-2">
            {/* Create Room */}
            <Card className="flex flex-col justify-between border-border/80">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Music2 className="h-5 w-5 text-emerald-400" />
                  Create Room
                </CardTitle>
                <CardDescription>
                  Buat room baru dengan kode unik dan bagikan link ke temanmu.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateRoom}>
                  <Button
                    type="submit"
                    className="w-full"
                    disabled={creating || joining}
                  >
                    {creating ? 'Membuat Room...' : 'Create Room'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Join Room */}
            <Card className="flex flex-col justify-between border-border/80">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Link2 className="h-5 w-5 text-sky-400" />
                  Join Room
                </CardTitle>
                <CardDescription>
                  Masukkan Room Code (mis. ABC123) atau tempel link undangan.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleJoinRoom} className="space-y-3">
                  <Input
                    aria-label="Room Code atau URL"
                    placeholder="Room Code atau URL undangan"
                    value={joinInput}
                    onChange={(e) => setJoinInput(e.target.value)}
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    className="w-full"
                    disabled={creating || joining}
                  >
                    {joining ? 'Bergabung...' : 'Join Room'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* How It Works */}
        <section className="space-y-4 pt-4">
          <h2 className="text-center text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            How It Works
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-border/60 bg-card/50 p-4 space-y-2">
              <div className="flex items-center gap-2 font-medium text-sm">
                <Radio className="h-4 w-4 text-emerald-400" />
                1. Buat atau Masuk Room
              </div>
              <p className="text-xs text-muted-foreground">
                Buat room instan atau masuk lewat link undangan. Kapasitas 2–10
                orang per room.
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-card/50 p-4 space-y-2">
              <div className="flex items-center gap-2 font-medium text-sm">
                <Users className="h-4 w-4 text-sky-400" />
                2. Kolaborasi Setara
              </div>
              <p className="text-xs text-muted-foreground">
                Semua anggota punya hak yang sama untuk menambah, mengurutkan,
                dan mengontrol lagu.
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-card/50 p-4 space-y-2">
              <div className="flex items-center gap-2 font-medium text-sm">
                <Headphones className="h-4 w-4 text-violet-400" />
                3. Playback Tersinkronisasi
              </div>
              <p className="text-xs text-muted-foreground">
                Memakai YouTube Embedded Player resmi dengan state yang
                dikendalikan server secara real-time.
              </p>
            </div>
          </div>
        </section>
      </div>

      <footer className="mt-12 text-center text-xs text-muted-foreground">
        JAMMING v1.0 • Powered by Next.js, Supabase Realtime &amp; YouTube
        Embedded Player API
      </footer>
    </main>
  );
}
