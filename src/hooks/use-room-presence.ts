'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  getSupabaseBrowserClient,
  isSupabaseClientConfigured,
} from '@/lib/supabase/client';
import type {
  ConnectionState,
  PlaybackState,
  PresencePayload,
  QueueItem,
  RoomSettings,
  SyncState,
} from '@/types/jamming';

export interface QueueBroadcastPayload {
  queue: QueueItem[];
  playbackState?: PlaybackState | null;
  queueRevision?: number;
}

export interface PlaybackBroadcastPayload {
  playbackState: PlaybackState;
}

export interface SettingsBroadcastPayload {
  settings: RoomSettings;
}

interface UseRoomPresenceOptions {
  roomCode: string;
  userId: string;
  displayName: string;
  isCreator: boolean;
  enabled: boolean;
  onQueueBroadcast?: (payload: QueueBroadcastPayload) => void;
  onPlaybackBroadcast?: (payload: PlaybackBroadcastPayload) => void;
  onSettingsBroadcast?: (payload: SettingsBroadcastPayload) => void;
}

interface UseRoomPresenceResult {
  onlineMembers: PresencePayload[];
  connectionState: ConnectionState;
  syncState: SyncState;
  updateSyncState: (next: SyncState) => void;
  broadcastQueueUpdate: (payload: QueueBroadcastPayload) => void;
  broadcastPlaybackUpdate: (payload: PlaybackBroadcastPayload) => void;
  broadcastSettingsUpdate: (payload: SettingsBroadcastPayload) => void;
}

export function useRoomPresence({
  roomCode,
  userId,
  displayName,
  isCreator,
  enabled,
  onQueueBroadcast,
  onPlaybackBroadcast,
  onSettingsBroadcast,
}: UseRoomPresenceOptions): UseRoomPresenceResult {
  const [onlineMembers, setOnlineMembers] = useState<PresencePayload[]>([]);
  const [connectionState, setConnectionState] =
    useState<ConnectionState>('disconnected');
  const [syncState, setSyncState] = useState<SyncState>('syncing');

  const channelRef = useRef<RealtimeChannel | null>(null);
  const syncStateRef = useRef<SyncState>('syncing');
  const joinedAtRef = useRef<string>(new Date().toISOString());

  const onQueueBroadcastRef = useRef(onQueueBroadcast);
  const onPlaybackBroadcastRef = useRef(onPlaybackBroadcast);
  const onSettingsBroadcastRef = useRef(onSettingsBroadcast);

  useEffect(() => {
    onQueueBroadcastRef.current = onQueueBroadcast;
    onPlaybackBroadcastRef.current = onPlaybackBroadcast;
    onSettingsBroadcastRef.current = onSettingsBroadcast;
  }, [onPlaybackBroadcast, onQueueBroadcast, onSettingsBroadcast]);

  const trackCurrentState = useCallback(
    async (
      channel: RealtimeChannel,
      connState: ConnectionState,
      currentSyncState: SyncState
    ) => {
      const payload: PresencePayload = {
        user_id: userId,
        display_name: displayName,
        is_creator: isCreator,
        connection_state: connState,
        sync_state: currentSyncState,
        joined_at: joinedAtRef.current,
      };
      await channel.track(payload);
    },
    [displayName, isCreator, userId]
  );

  const updateSyncState = useCallback(
    (next: SyncState) => {
      syncStateRef.current = next;
      setSyncState(next);
      if (channelRef.current) {
        void trackCurrentState(channelRef.current, 'connected', next);
      }
    },
    [trackCurrentState]
  );

  const broadcastQueueUpdate = useCallback((payload: QueueBroadcastPayload) => {
    if (!channelRef.current) return;
    void channelRef.current.send({
      type: 'broadcast',
      event: 'queue.updated',
      payload,
    });
  }, []);

  const broadcastPlaybackUpdate = useCallback(
    (payload: PlaybackBroadcastPayload) => {
      if (!channelRef.current) return;
      void channelRef.current.send({
        type: 'broadcast',
        event: 'playback.state_updated',
        payload,
      });
    },
    []
  );

  const broadcastSettingsUpdate = useCallback(
    (payload: SettingsBroadcastPayload) => {
      if (!channelRef.current) return;
      void channelRef.current.send({
        type: 'broadcast',
        event: 'playback.mode_changed',
        payload,
      });
    },
    []
  );

  useEffect(() => {
    if (!enabled || !roomCode || !userId || !displayName) {
      return;
    }

    if (!isSupabaseClientConfigured()) {
      setConnectionState('disconnected');
      return;
    }

    const supabase = getSupabaseBrowserClient();
    const channelName = `jamming:room:${roomCode}`;
    const channel = supabase.channel(channelName, {
      config: {
        broadcast: { self: false },
        presence: {
          key: userId,
        },
      },
    });

    channelRef.current = channel;
    setConnectionState('reconnecting');

    const syncPresenceList = () => {
      const state = channel.presenceState<PresencePayload>();
      const flattened: PresencePayload[] = [];
      const seen = new Set<string>();

      Object.values(state).forEach((entries) => {
        const latest = entries[entries.length - 1];
        if (latest && !seen.has(latest.user_id)) {
          seen.add(latest.user_id);
          flattened.push(latest);
        }
      });

      flattened.sort((a, b) => a.joined_at.localeCompare(b.joined_at));
      setOnlineMembers(flattened);
    };

    channel
      .on('presence', { event: 'sync' }, syncPresenceList)
      .on('presence', { event: 'join' }, syncPresenceList)
      .on('presence', { event: 'leave' }, syncPresenceList)
      .on('broadcast', { event: 'queue.updated' }, ({ payload }) => {
        if (payload) {
          onQueueBroadcastRef.current?.(payload as QueueBroadcastPayload);
        }
      })
      .on('broadcast', { event: 'playback.state_updated' }, ({ payload }) => {
        if (payload) {
          onPlaybackBroadcastRef.current?.(payload as PlaybackBroadcastPayload);
        }
      })
      .on('broadcast', { event: 'playback.mode_changed' }, ({ payload }) => {
        if (payload) {
          onSettingsBroadcastRef.current?.(payload as SettingsBroadcastPayload);
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          setConnectionState('connected');
          syncStateRef.current = 'synced';
          setSyncState('synced');
          await trackCurrentState(channel, 'connected', 'synced');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setConnectionState('reconnecting');
        } else if (status === 'CLOSED') {
          setConnectionState('disconnected');
        }
      });

    return () => {
      void channel.untrack();
      void supabase.removeChannel(channel);
      channelRef.current = null;
      setConnectionState('disconnected');
    };
  }, [displayName, enabled, isCreator, roomCode, trackCurrentState, userId]);

  return {
    onlineMembers,
    connectionState,
    syncState,
    updateSyncState,
    broadcastQueueUpdate,
    broadcastPlaybackUpdate,
    broadcastSettingsUpdate,
  };
}
