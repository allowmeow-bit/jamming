'use client';

const USER_ID_KEY = 'jamming_user_id';
const DISPLAY_NAME_KEY = 'jamming_display_name';

export function getOrCreateGuestUserId(): string {
  if (typeof window === 'undefined') {
    return '';
  }

  let userId = window.localStorage.getItem(USER_ID_KEY);
  if (!userId) {
    userId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            const v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
          });
    window.localStorage.setItem(USER_ID_KEY, userId);
  }
  return userId;
}

export function getSavedDisplayName(): string {
  if (typeof window === 'undefined') {
    return '';
  }
  return window.localStorage.getItem(DISPLAY_NAME_KEY) ?? '';
}

export function saveDisplayName(name: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem(DISPLAY_NAME_KEY, name.trim());
}
