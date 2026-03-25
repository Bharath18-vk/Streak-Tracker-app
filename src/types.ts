export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  xp: number;
  level: number;
  badges: string[];
  timezone: string;
  createdAt: any;
}

export interface Streak {
  id: string;
  userId: string;
  title: string;
  category: string;
  frequency: 'daily' | 'weekly';
  startDate: string;
  currentStreak: number;
  longestStreak: number;
  lastCompleted: string | null;
  completedDates: string[];
  freezeCount: number;
  reminderTime: string | null;
}

export type Category = 'Health' | 'Learning' | 'Productivity' | 'Mindfulness' | 'Other';

export interface FirestoreErrorInfo {
  error: string;
  operationType: string;
  path: string | null;
  authInfo: any;
}
