# PRODUCT REQUIREMENTS DOCUMENT (PRD)
# JAMMING — Real-Time Collaborative YouTube Listening Room

**Versi:** 1.0  
**Platform:** Responsive Web Application  
**Target:** Desktop, Laptop, Android, iOS  
**Development approach:** AI-Assisted / Vibe Coding  
**Primary objective:** Real-Time Synchronized YouTube Listening

---

## 1. PRODUCT OVERVIEW

### 1.1 Product Description

Jamming adalah website yang memungkinkan beberapa orang mendengarkan video musik YouTube secara bersamaan melalui sebuah room virtual.

Pengguna dapat membuat room, membagikan link kepada teman, memasukkan video YouTube ke dalam queue, serta mengontrol pemutaran secara kolaboratif.

Seluruh anggota room memiliki queue dan status playback yang sama.

Ketika seseorang menambahkan lagu, menghapus lagu, mengubah urutan, melakukan skip, pause, atau play, perubahan tersebut langsung disinkronkan ke seluruh anggota room.

Jamming bukan layanan ekstraksi audio YouTube. Seluruh konten dimainkan melalui YouTube Embedded Player API sesuai ketentuan YouTube.

### 1.2 Product Vision

Menciptakan pengalaman mendengarkan musik bersama secara online yang terasa seperti berada di satu ruangan, meskipun setiap orang berada di lokasi berbeda.

### 1.3 Core Principles

1. Real-time synchronization.
2. Collaborative queue management.
3. Equal control for room members.
4. Simple room creation and joining.
5. Automatic playback progression.
6. Reliable synchronization and reconnection.
7. Compliance with YouTube API policies.

---

## 2. USER AND ROOM CONCEPT

### 2.1 User Roles

Untuk MVP, tidak ada hierarki kontrol musik antara host dan anggota.

Semua anggota memiliki hak yang sama.

**Room Creator**
- Membuat room.
- Mendapatkan room link.
- Dapat meninggalkan room.
- Tidak memiliki hak eksklusif atas playback.

**Room Member**
- Bergabung menggunakan room link.
- Menambahkan video.
- Menghapus video dari queue.
- Mengubah urutan queue.
- Play dan Pause.
- Skip.
- Mengatur mode Loop dan Shuffle.
- Mengaktifkan atau menonaktifkan Auto Recommendation.

### 2.2 Room Rules

- Satu room menampung 2–10 orang pada MVP.
- Setiap room memiliki ID unik.
- Room memiliki URL undangan.
- Siapa pun yang memiliki link dapat bergabung.
- Tidak wajib membuat akun untuk MVP.
- Pengguna memasukkan display name sebelum bergabung.
- Room memiliki status active dan inactive.
- Room dapat kedaluwarsa setelah tidak aktif dalam periode yang ditentukan.

---

## 3. CORE FEATURES

### 3.1 Create Room

Pengguna dapat membuat room baru melalui tombol Create Room.

Sistem menghasilkan:
- Unique Room ID.
- Shareable Room URL.
- Room session.
- Empty queue.
- Default playback configuration.

Setelah room dibuat, pengguna otomatis menjadi anggota room.

### 3.2 Join Room

Pengguna dapat masuk melalui:
- Shareable room URL.
- Room ID.

Ketika masuk:
1. Pengguna mengisi display name.
2. Sistem memvalidasi room.
3. Pengguna masuk ke room.
4. Sistem mengambil queue terbaru.
5. Sistem mengambil playback state terbaru.
6. Sistem menginisialisasi YouTube Player.
7. Pengguna melakukan interaksi awal untuk mengaktifkan playback sesuai kebijakan browser.

### 3.3 Add YouTube Video

Anggota dapat memasukkan link YouTube satu per satu.

Format link yang perlu didukung:
- `youtube.com/watch?v=VIDEO_ID`
- `youtu.be/VIDEO_ID`
- `youtube.com/shorts/VIDEO_ID`

Alur:
1. Pengguna menekan Add Song.
2. Memasukkan URL YouTube.
3. Sistem memvalidasi URL dan Video ID.
4. Sistem memeriksa apakah video dapat di-embed.
5. Sistem mengambil metadata video melalui YouTube Data API jika tersedia.
6. Sistem memasukkan video ke queue.
7. Seluruh anggota menerima pembaruan queue secara real-time.

Metadata:
- Video ID.
- Video title.
- Channel name.
- Thumbnail URL.
- Duration.
- Added by.
- Date added.

Video yang tidak dapat di-embed atau dibatasi secara geografis harus ditandai dan tidak boleh dianggap siap diputar.

### 3.4 Collaborative Queue Management

Ini merupakan fitur utama Jamming.

Seluruh anggota room memiliki hak yang sama dalam mengelola queue.

Fungsi:

**Add**
- Menambahkan video YouTube.

**Remove**
- Menghapus video dari queue.

**Reorder**
- Mengubah urutan lagu melalui drag and drop.

**Skip**
- Melewati video yang sedang diputar.

**Clear Queue**
- Mengosongkan queue.

Setiap perubahan harus langsung dikirim ke server dan disiarkan ke seluruh anggota.

#### Conflict Handling

Jika dua pengguna mengubah queue secara bersamaan:
- Server menjadi sumber data utama.
- Setiap perubahan memiliki operation ID.
- Setiap perubahan menggunakan queue revision/version.
- Server memvalidasi dan mengurutkan operasi.
- Semua anggota menerima queue revision terbaru.
- Client yang tertinggal melakukan refresh state.

Tidak boleh menggunakan pendekatan yang hanya mengubah queue secara lokal.

### 3.5 Synchronized Playback

Seluruh anggota harus mengikuti playback state yang sama.

Playback commands:
- Play.
- Pause.
- Seek.
- Next.
- Previous.
- Load Video.

Server menjadi otoritas playback.

Setiap playback event menyimpan:
- Current Video ID.
- Playback status.
- Current position.
- Server timestamp.
- Playback sequence number.
- Playback revision.

#### Synchronization Mechanism

1. Pengguna mengirim perintah ke server.
2. Server memvalidasi perintah.
3. Server memperbarui playback state.
4. Server menentukan waktu eksekusi yang akan datang.
5. Server mengirim event ke seluruh anggota.
6. Client mempersiapkan player.
7. Player menjalankan perintah pada waktu yang dijadwalkan jika browser mengizinkan.
8. Client melaporkan actual playback state.
9. Server dan client melakukan periodic reconciliation.

Jika terdapat perbedaan posisi, sistem melakukan koreksi menggunakan seek atau metode koreksi yang kompatibel dengan YouTube Player API.

Target internal:
- Realtime command propagation: p95 kurang dari 500 ms pada kondisi jaringan yang baik.
- Playback start alignment: target selisih maksimal 1 detik pada jaringan yang baik.
- Drift monitoring: dilakukan secara berkala.
- Nilai tersebut adalah target pengujian, bukan jaminan semua jaringan.

Jangan menjanjikan zero-latency synchronization.

### 3.6 Queue Playback Engine

Sistem harus mendukung pemutaran berdasarkan urutan queue.

Default:
- Auto Next: ON.
- Loop: OFF.
- Shuffle: OFF.
- Auto Recommendation: ON setelah diaktifkan dan disetujui anggota pada sesi.

Behavior:

1. Lagu selesai.
2. Sistem memeriksa mode playback.
3. Jika masih ada lagu berikutnya, sistem memainkan lagu berikutnya.
4. Jika queue habis, sistem memeriksa Auto Recommendation.
5. Jika Auto Recommendation aktif dan tersedia video valid, sistem mencoba memutar rekomendasi.
6. Jika tidak tersedia, playback berhenti.

### 3.7 Loop Mode

Tiga mode:

**Loop Off**
- Setiap video diputar satu kali.
- Queue berhenti ketika habis.

**Loop All**
- Setelah lagu terakhir, kembali ke awal queue.
- Urutan queue tetap dipertahankan, kecuali Shuffle aktif.

**Loop One**
- Mengulang video yang sedang diputar.

Mode ini harus sama untuk seluruh anggota room.

### 3.8 Shuffle Mode

- Mengacak urutan pemutaran queue.
- Semua anggota menerima urutan shuffle yang sama.
- Shuffle menggunakan seed/order yang ditentukan server.
- Perubahan mode disinkronkan ke seluruh room.
- Jangan mengacak queue secara independen pada setiap client.

Pertahankan original queue order agar pengguna dapat kembali ke urutan awal jika Shuffle dimatikan.

### 3.9 Auto Recommendation

Fitur ini membuat sesi mendengarkan dapat berlanjut meskipun queue habis.

**Expected Behavior:**

1. Queue habis.
2. Sistem mendeteksi queue empty.
3. Recommendation engine mencari kandidat video berikutnya.
4. Sistem memvalidasi kandidat.
5. Server memilih satu video.
6. Server menyebarkan video ID yang sama ke seluruh anggota.
7. Semua player memuat video yang sama.
8. Sistem mencoba melanjutkan playback secara otomatis.
9. Jika autoplay diblokir, tampilkan permintaan interaksi Play pada perangkat terkait.

**Recommendation Sources:**

Prioritas:
1. YouTube Embedded Player's native related-video/autoplay experience, jika kompatibel dan dapat digunakan tanpa mengubah perilaku standar YouTube.
2. Recommendation engine berbasis metadata menggunakan YouTube Data API.
3. Metadata video terakhir, channel, kategori, dan kata kunci sebagai sinyal rekomendasi.

PENTING:
- Jangan mengakses endpoint rekomendasi internal YouTube.
- Jangan scraping halaman YouTube.
- Jangan mengklaim dapat mengambil rekomendasi personal dari akun YouTube.
- YouTube Data API bukan API rekomendasi personal.
- Jika API tidak menyediakan kandidat yang memadai, sistem harus berhenti secara aman.

**Recommendation Controls:**

- Auto Recommendation ON/OFF.
- Tampilkan video yang akan diputar.
- Skip Recommendation.
- Add Recommendation to Queue.

**Automatic Playback:**

Keinginan produk adalah langsung memainkan rekomendasi tanpa voting atau konfirmasi per lagu.

Namun, fitur hanya berjalan jika:
- Pengguna telah menyetujui mode Auto Recommendation pada awal sesi.
- Player terlihat dan memenuhi persyaratan YouTube.
- Browser mengizinkan autoplay.
- Video dapat diputar.
- Tidak ada interaksi tambahan yang diwajibkan oleh YouTube atau browser.

Jangan mengakali autoplay restrictions.

### 3.10 Online Presence

Tampilkan anggota room yang sedang terhubung.

Data:
- Display name.
- Online status.
- Host/creator indicator.
- Connection state.
- Synchronization state.

Status:
- Connected.
- Reconnecting.
- Disconnected.
- Synced.
- Syncing.
- Playback blocked.

---

## 4. USER INTERFACE REQUIREMENTS

### 4.1 Design Direction

Visual:
- Modern.
- Minimalist.
- Music-oriented.
- Dark theme sebagai default.
- Responsive.
- Clean typography.
- Tidak terlalu ramai.

### 4.2 Required Pages

**A. Landing Page**
- Logo Jamming.
- Short product description.
- Create Room button.
- Join Room button.
- How It Works.

**B. Join Room**
- Display name input.
- Room information.
- Join button.

**C. Main Room**

Sections:

1. Room Header
   - Room name/code.
   - Copy invitation link.
   - Member count.
   - Connection status.

2. YouTube Player
   - Official embedded player.
   - Visible and functional YouTube controls.
   - Minimum 200 × 200 px viewport.
   - Must not hide or cover player controls, branding, or advertisements.

3. Playback Controls
   - Play/Pause.
   - Previous.
   - Next.
   - Seek.
   - Loop.
   - Shuffle.
   - Auto Recommendation.

4. Current Track
   - Thumbnail.
   - Title.
   - Channel.
   - Duration.

5. Queue
   - Ordered list.
   - Drag and drop.
   - Add Song.
   - Remove Song.
   - Clear Queue.

6. Room Members
   - Online users.
   - Connection indicators.
   - Synchronization indicators.

**D. Empty Queue State**
- Display Queue Empty.
- Show Auto Recommendation status.
- Display recommendation loading state.
- Stop playback when no valid recommendation exists.

### 4.3 Responsive Requirements

Desktop:
- Main player and queue can be placed side by side.
- Member list visible in a secondary panel.

Mobile:
- Player at top.
- Queue below player.
- Playback controls accessible.
- Drag and drop must work with touch.
- No horizontal overflow.

YouTube player visibility and minimum size requirements take precedence over compact mobile layouts.

---

## 5. TECHNICAL ARCHITECTURE

### 5.1 Recommended Stack

Frontend:
- Next.js.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.

Backend:
- Supabase.

Database:
- PostgreSQL.

Realtime:
- Supabase Realtime Broadcast.
- Supabase Presence.

Authentication:
- Anonymous session or lightweight guest identity for MVP.

Video:
- YouTube IFrame Player API.
- YouTube Data API v3.

Hosting:
- Vercel for frontend.
- Supabase for backend.

### 5.2 Architecture Principles

**Server-authoritative state**

Server is the source of truth for:
- Queue.
- Playback state.
- Playback mode.
- Selected recommendation.
- Room membership.

Client is responsible for:
- Rendering UI.
- Rendering YouTube player.
- Executing authorized playback commands.
- Reporting actual player state.
- Displaying synchronization errors.

Do not allow independent clients to decide the next video.

### 5.3 Realtime Events

Suggested event names:

- `room.member_joined`
- `room.member_left`
- `room.presence_updated`
- `queue.song_added`
- `queue.song_removed`
- `queue.song_reordered`
- `queue.cleared`
- `queue.updated`
- `playback.play`
- `playback.pause`
- `playback.seek`
- `playback.next`
- `playback.previous`
- `playback.video_changed`
- `playback.state_updated`
- `playback.mode_changed`
- `recommendation.loading`
- `recommendation.selected`
- `recommendation.failed`
- `sync.drift_detected`
- `sync.resync_requested`

Every event should include:
- Room ID.
- Event ID.
- Sender ID.
- Server timestamp.
- Revision number.
- Payload.

### 5.4 Database Schema

**rooms**
- `id`: UUID, primary key.
- `room_code`: unique string.
- `created_by`: UUID.
- `status`: active/inactive.
- `created_at`: timestamp.
- `expires_at`: timestamp.

**room_members**
- `id`: UUID, primary key.
- `room_id`: UUID, foreign key.
- `user_id`: UUID.
- `display_name`: string.
- `is_online`: boolean.
- `joined_at`: timestamp.
- `last_seen_at`: timestamp.

**queue_items**
- `id`: UUID, primary key.
- `room_id`: UUID, foreign key.
- `video_id`: string.
- `title`: string.
- `channel_name`: string.
- `thumbnail_url`: string.
- `duration_seconds`: integer.
- `added_by`: UUID.
- `position`: integer.
- `created_at`: timestamp.

**playback_states**
- `room_id`: UUID, primary key.
- `current_video_id`: string.
- `current_queue_item_id`: UUID, nullable.
- `status`: playing/paused/ended/stopped.
- `position_seconds`: numeric.
- `scheduled_start_at`: timestamp, nullable.
- `server_updated_at`: timestamp.
- `revision`: integer.

**room_settings**
- `room_id`: UUID, primary key.
- `loop_mode`: off/all/one.
- `shuffle_enabled`: boolean.
- `auto_recommendation_enabled`: boolean.
- `queue_revision`: integer.

**playback_history**
- `id`: UUID.
- `room_id`: UUID.
- `video_id`: string.
- `played_at`: timestamp.
- `source`: queue/recommendation.

---

## 6. IMPORTANT TECHNICAL CONSTRAINTS

### 6.1 YouTube Compliance

The implementation MUST:
- Use official YouTube Embedded Player.
- Preserve standard player functionality.
- Display YouTube branding.
- Preserve advertisements.
- Display video metadata accurately.
- Respect geographical restrictions.
- Respect embedding restrictions.
- Respect video age restrictions.
- Follow YouTube API Services Policies.

The implementation MUST NOT:
- Extract audio from YouTube.
- Convert YouTube videos into MP3.
- Hide the embedded player.
- Use hidden/background playback.
- Continue playback after the app is minimized or closed.
- Block YouTube advertisements.
- Modify or cover YouTube controls.
- Scrape internal YouTube recommendation endpoints.
- Bypass autoplay restrictions.

### 6.2 Browser Autoplay Restrictions

Autoplay is not guaranteed.

Every participant must have a functional playback initialization flow.

If autoplay is blocked:
- Set local status to Playback Blocked.
- Display an actionable Play button.
- Do not falsely report the user as synchronized.
- Resume synchronization after successful interaction.

### 6.3 Unavailable Videos

Handle:
- Video removed.
- Private video.
- Embedding disabled.
- Region restricted.
- Age restricted.
- Copyright restrictions.
- Invalid URL.
- API quota exceeded.

The room should continue functioning even if one video is unavailable.

---

## 7. NON-FUNCTIONAL REQUIREMENTS

Performance:
- Realtime event delivery should be fast.
- Queue updates should appear without refresh.
- Client should reconnect automatically.
- Avoid unnecessary database writes.
- Use event deduplication.

Reliability:
- Server-authoritative state.
- Revision-based synchronization.
- Reconnection recovery.
- Idempotent playback commands.
- Handle simultaneous queue edits.

Security:
- Validate all room operations server-side.
- Sanitize display names.
- Apply rate limiting.
- Protect Supabase credentials.
- Never expose service-role keys to clients.
- Validate YouTube URLs.
- Use Row Level Security.
- Prevent unauthorized room modification where applicable.

Scalability:
- MVP target: 2–10 users per room.
- Architecture should support future expansion.
- Do not overengineer infrastructure for MVP.

---

## 8. MVP ACCEPTANCE CRITERIA

The MVP is considered successful when:

1. A user can create a room.
2. Another user can join using its link.
3. All users see the same member list.
4. Users can add YouTube links.
5. The queue is identical across devices.
6. Users can remove queue items.
7. Users can reorder queue items.
8. Changes appear without page refresh.
9. Play and Pause synchronize.
10. Seek and Skip synchronize.
11. The next queued video loads automatically when permitted.
12. Loop Off stops at the end of queue.
13. Loop All repeats the queue.
14. Loop One repeats the current video.
15. Shuffle produces the same order for all members.
16. Auto Recommendation can select a shared next video when a valid candidate is available.
17. Autoplay failure is handled gracefully.
18. Reconnecting users recover the latest state.
19. The application works on desktop and mobile browsers.
20. No YouTube policy restrictions are circumvented.

---

## 9. DEVELOPMENT ROADMAP

### Phase 1 — Foundation
- Initialize Next.js.
- Configure Supabase.
- Create database schema.
- Implement room creation.
- Implement room joining.
- Implement presence.

### Phase 2 — YouTube Integration
- Integrate YouTube IFrame Player API.
- Parse YouTube links.
- Validate video IDs.
- Retrieve metadata.
- Implement player state handling.

### Phase 3 — Collaborative Queue
- Add video.
- Remove video.
- Reorder queue.
- Clear queue.
- Realtime queue broadcast.
- Conflict resolution.

### Phase 4 — Playback Synchronization
- Play/Pause.
- Seek.
- Next/Previous.
- Server timestamps.
- Playback reconciliation.
- Reconnection handling.

### Phase 5 — Playback Modes
- Loop Off.
- Loop All.
- Loop One.
- Shuffle.
- Auto Next.

### Phase 6 — Auto Recommendation
- Recommendation candidate generation.
- Candidate validation.
- Shared recommendation selection.
- Automatic playback attempt.
- Autoplay blocked handling.

### Phase 7 — UI Polish and Testing
- Responsive design.
- Touch interactions.
- Error states.
- Network interruption tests.
- Multi-device synchronization tests.
- YouTube compliance review.

---

## 10. TESTING SCENARIOS

Test with at least two separate devices and independent network connections.

Scenario A:
- User A creates room.
- User B joins.
- User A adds three videos.
- Both devices see identical queue.

Scenario B:
- User A presses Play.
- User B should play the same video at approximately the same position.

Scenario C:
- User B reorders queue.
- User A sees the new order immediately.

Scenario D:
- User A skips.
- All users move to the same next video.

Scenario E:
- Queue ends.
- Loop Off stops playback.

Scenario F:
- Loop All is enabled.
- Queue restarts from its first item.

Scenario G:
- Shuffle is enabled.
- All users follow the same shuffled order.

Scenario H:
- Queue ends with Auto Recommendation enabled.
- Server selects one valid candidate.
- All users receive the same video ID.
- Playback starts where browser and YouTube policies permit.

Scenario I:
- User B disconnects.
- Queue changes while disconnected.
- User B reconnects.
- User B receives the latest queue and playback state.

Scenario J:
- Browser blocks autoplay.
- The application displays a Play action.
- The room does not falsely claim successful synchronization.

---

## 11. INSTRUCTIONS FOR AI DEVELOPMENT AGENT

Act as a senior full-stack engineering team.

Your responsibilities include:
- Product engineering.
- System architecture.
- Database design.
- Frontend engineering.
- Backend engineering.
- Realtime engineering.
- UI/UX implementation.
- Testing and quality assurance.

Development instructions:

1. Read the complete PRD before writing code.
2. Do not skip architectural planning.
3. Implement one development phase at a time.
4. Build functional features, not static mockups.
5. Do not use simulated synchronization as the final implementation.
6. Use actual Supabase Realtime communication.
7. Use the official YouTube IFrame Player API.
8. Follow YouTube policies and browser autoplay restrictions.
9. Do not use unofficial YouTube extraction libraries.
10. Test functionality with multiple independent browser sessions.
11. Keep code modular and maintainable.
12. Document environment variables and setup instructions.
13. Maintain a clear implementation checklist.
14. Report blockers and unresolved technical limitations honestly.
15. Do not claim a feature is complete until it passes its acceptance tests.

**Development priority: REAL-TIME FUNCTIONALITY FIRST, UI POLISH SECOND.**

The first demonstrable milestone must be two different devices joining one room and playing the same YouTube video with synchronized controls.

---

## 12. OFFICIAL TECHNICAL REFERENCES

- YouTube IFrame Player API: https://developers.google.com/youtube/iframe_api_reference
- YouTube Data API: https://developers.google.com/youtube/v3
- YouTube API Services Developer Policies: https://developers.google.com/youtube/terms/developer-policies
- YouTube API Required Minimum Functionality: https://developers.google.com/youtube/terms/required-minimum-functionality
- Supabase Realtime: https://supabase.com/docs/guides/realtime
- Supabase Presence: https://supabase.com/docs/guides/realtime/presence
- Next.js: https://nextjs.org/docs

---

**END OF PRD — JAMMING v1.0**
