export type RoomStatus = 'active' | 'inactive';
export type PlaybackStatus = 'playing' | 'paused' | 'ended' | 'stopped';
export type LoopMode = 'off' | 'all' | 'one';
export type HistorySource = 'queue' | 'recommendation';

export type ConnectionState = 'connected' | 'reconnecting' | 'disconnected';
export type SyncState = 'synced' | 'syncing' | 'playback_blocked';

export interface Room {
  id: string;
  room_code: string;
  created_by: string;
  status: RoomStatus;
  created_at: string;
  expires_at: string;
}

export interface RoomMember {
  id: string;
  room_id: string;
  user_id: string;
  display_name: string;
  is_online: boolean;
  joined_at: string;
  last_seen_at: string;
}

export interface QueueItem {
  id: string;
  room_id: string;
  video_id: string;
  title: string;
  channel_name: string;
  thumbnail_url: string;
  duration_seconds: number;
  added_by: string;
  position: number;
  created_at: string;
}

export interface PlaybackState {
  room_id: string;
  current_video_id: string | null;
  current_queue_item_id: string | null;
  status: PlaybackStatus;
  position_seconds: number;
  scheduled_start_at: string | null;
  server_updated_at: string;
  revision: number;
}

export interface RoomSettings {
  room_id: string;
  loop_mode: LoopMode;
  shuffle_enabled: boolean;
  shuffle_seed: string | null;
  auto_recommendation_enabled: boolean;
  queue_revision: number;
}

export interface PresencePayload {
  user_id: string;
  display_name: string;
  is_creator: boolean;
  connection_state: ConnectionState;
  sync_state: SyncState;
  joined_at: string;
}

export interface RoomSnapshot {
  room: Room;
  members: RoomMember[];
  queue: QueueItem[];
  playbackState: PlaybackState;
  settings: RoomSettings;
}
