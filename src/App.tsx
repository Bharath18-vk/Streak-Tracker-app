import React, { useState, useEffect, useMemo } from 'react';
import { 
  auth, db, googleProvider, signInWithPopup, signOut, 
  collection, doc, setDoc, getDoc, onSnapshot, query, where, updateDoc, deleteDoc, serverTimestamp,
  OperationType, handleFirestoreError
} from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { 
  Plus, LogOut, Flame, Trophy, Calendar, BarChart2, 
  CheckCircle2, XCircle, Settings, Trash2, Shield, 
  Zap, Award, TrendingUp, ChevronRight, List, AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format, startOfDay, subDays, isSameDay, parseISO, eachDayOfInterval, startOfMonth, endOfMonth, isWithinInterval } from 'date-fns';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  AreaChart, Area 
} from 'recharts';
import { UserProfile, Streak, Category } from './types';
import { cn } from './lib/utils';

// --- Components ---

const ErrorBoundary = ({ children }: { children: React.ReactNode }) => {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleError = (e: ErrorEvent) => {
      try {
        const parsed = JSON.parse(e.message);
        setError(`Firestore Error: ${parsed.operationType} on ${parsed.path} failed.`);
      } catch {
        setError(e.message);
      }
    };
    window.addEventListener('error', handleError);
    return () => window.removeEventListener('error', handleError);
  }, []);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-rose-50 p-6">
        <div className="bg-white p-8 rounded-3xl shadow-xl max-w-md w-full text-center">
          <AlertCircle className="w-16 h-16 text-rose-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Something went wrong</h2>
          <p className="text-slate-600 mb-6">{error}</p>
          <Button onClick={() => window.location.reload()} className="w-full">Reload App</Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

const Button = ({ children, className, variant = 'primary', ...props }: any) => {
  const variants: any = {
    primary: 'bg-blue-600 text-white hover:bg-blue-700',
    secondary: 'bg-slate-100 text-slate-700 hover:bg-slate-200',
    ghost: 'bg-transparent text-slate-500 hover:bg-slate-100',
    danger: 'bg-red-50 text-red-600 hover:bg-red-100',
    success: 'bg-emerald-500 text-white hover:bg-emerald-600',
  };
  return (
    <button 
      className={cn(
        'px-4 py-2 rounded-xl font-medium transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};

const Card = ({ children, className }: any) => (
  <div className={cn('bg-white rounded-2xl border border-slate-100 p-6 shadow-sm', className)}>
    {children}
  </div>
);

const Badge = ({ children, className, variant = 'blue' }: any) => {
  const variants: any = {
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    slate: 'bg-slate-100 text-slate-600',
  };
  return (
    <span className={cn('px-2 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider', variants[variant], className)}>
      {children}
    </span>
  );
};

// --- Main App ---

function StreaklyApp() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [streaks, setStreaks] = useState<Streak[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [newStreak, setNewStreak] = useState({ title: '', category: 'Productivity' as Category, frequency: 'daily' as const });

  // Auth Listener
  useEffect(() => {
    let unsubStreaks: (() => void) | null = null;
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (unsubStreaks) {
        unsubStreaks();
        unsubStreaks = null;
      }
      setUser(u);
      if (u) {
        // Sync Profile
        const userRef = doc(db, 'users', u.uid);
        try {
          const userSnap = await getDoc(userRef);
          if (!userSnap.exists()) {
            const newProfile: UserProfile = {
              uid: u.uid,
              displayName: u.displayName || 'Anonymous',
              photoURL: u.photoURL || '',
              xp: 0,
              level: 1,
              badges: [],
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              createdAt: serverTimestamp(),
            };
            await setDoc(userRef, newProfile);
            setProfile(newProfile);
          } else {
            setProfile(userSnap.data() as UserProfile);
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${u.uid}`);
        }

        // Streaks Listener
        const path = 'streaks';
        const q = query(collection(db, path), where('userId', '==', u.uid));
        unsubStreaks = onSnapshot(q, (snapshot) => {
          const s = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Streak));
          setStreaks(s);
          setLoading(false);
        }, (error) => {
          handleFirestoreError(error, OperationType.LIST, path);
        });
      } else {
        setProfile(null);
        setStreaks([]);
        setLoading(false);
      }
    });
    return () => {
      unsubscribe();
      if (unsubStreaks) unsubStreaks();
    };
  }, []);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Login failed', err);
    }
  };

  const handleLogout = () => signOut(auth);

  const addStreak = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newStreak.title) return;

    const streakId = Math.random().toString(36).substring(7);
    const path = `streaks/${streakId}`;
    const streak: Streak = {
      id: streakId,
      userId: user.uid,
      title: newStreak.title,
      category: newStreak.category,
      frequency: newStreak.frequency,
      startDate: new Date().toISOString(),
      currentStreak: 0,
      longestStreak: 0,
      lastCompleted: null,
      completedDates: [],
      freezeCount: 3,
      reminderTime: '09:00',
    };

    try {
      await setDoc(doc(db, 'streaks', streakId), streak);
      setIsAdding(false);
      setNewStreak({ title: '', category: 'Productivity', frequency: 'daily' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const toggleComplete = async (streak: Streak) => {
    const today = format(new Date(), 'yyyy-MM-dd');
    const isCompletedToday = streak.completedDates.includes(today);
    
    let newCompletedDates = [...streak.completedDates];
    let newCurrentStreak = streak.currentStreak;
    let newLongestStreak = streak.longestStreak;
    let xpGain = 0;

    if (isCompletedToday) {
      // Undo
      newCompletedDates = newCompletedDates.filter(d => d !== today);
      newCurrentStreak = Math.max(0, newCurrentStreak - 1);
    } else {
      // Complete
      newCompletedDates.push(today);
      newCurrentStreak += 1;
      if (newCurrentStreak > newLongestStreak) newLongestStreak = newCurrentStreak;
      xpGain = 10;
    }

    const path = `streaks/${streak.id}`;
    try {
      await updateDoc(doc(db, 'streaks', streak.id), {
        completedDates: newCompletedDates,
        currentStreak: newCurrentStreak,
        longestStreak: newLongestStreak,
        lastCompleted: isCompletedToday ? (newCompletedDates[newCompletedDates.length - 1] || null) : today
      });

      if (xpGain > 0 && profile) {
        const newXp = profile.xp + xpGain;
        const newLevel = Math.floor(newXp / 100) + 1;
        await updateDoc(doc(db, 'users', user!.uid), {
          xp: newXp,
          level: newLevel
        });
        setProfile(prev => prev ? { ...prev, xp: newXp, level: newLevel } : null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const useFreeze = async (streak: Streak) => {
    if (streak.freezeCount <= 0) return;
    const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');
    
    const path = `streaks/${streak.id}`;
    try {
      await updateDoc(doc(db, 'streaks', streak.id), {
        freezeCount: streak.freezeCount - 1,
        completedDates: [...streak.completedDates, yesterday],
        lastCompleted: yesterday
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const deleteStreak = async (id: string) => {
    if (confirm('Are you sure you want to delete this streak?')) {
      const path = `streaks/${id}`;
      try {
        await deleteDoc(doc(db, 'streaks', id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    }
  };

  // --- Stats Calculation ---
  const stats = useMemo(() => {
    const totalCompleted = streaks.reduce((acc, s) => acc + s.completedDates.length, 0);
    const activeStreaks = streaks.length;
    const avgStreak = activeStreaks ? streaks.reduce((acc, s) => acc + s.currentStreak, 0) / activeStreaks : 0;
    
    // Chart data (last 7 days)
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const date = format(subDays(new Date(), 6 - i), 'yyyy-MM-dd');
      const count = streaks.filter(s => s.completedDates.includes(date)).length;
      return { date: format(subDays(new Date(), 6 - i), 'EEE'), count };
    });

    return { totalCompleted, activeStreaks, avgStreak, last7Days };
  }, [streaks]);

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-500 font-medium">Igniting your streaks...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50 overflow-hidden relative">
        {/* Background blobs */}
        <div className="absolute top-0 left-0 w-96 h-96 bg-blue-100 rounded-full blur-3xl opacity-50 -translate-x-1/2 -translate-y-1/2" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-emerald-100 rounded-full blur-3xl opacity-50 translate-x-1/2 translate-y-1/2" />
        
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full text-center z-10"
        >
          <div className="w-20 h-20 bg-blue-600 rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-xl shadow-blue-200">
            <Flame className="text-white w-10 h-10" />
          </div>
          <h1 className="text-5xl font-bold tracking-tight text-slate-900 mb-4">Streakly</h1>
          <p className="text-lg text-slate-600 mb-10 leading-relaxed">
            The ultimate companion for building habits that stick. Track, visualize, and conquer your goals.
          </p>
          <Button onClick={handleLogin} className="w-full py-4 text-lg shadow-lg shadow-blue-200">
            <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" />
            Continue with Google
          </Button>
          <p className="mt-8 text-sm text-slate-400">
            By continuing, you agree to build amazing habits.
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-100">
              <Flame className="text-white w-6 h-6" />
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900">Streakly</span>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="hidden md:flex flex-col items-end">
              <span className="text-sm font-bold text-slate-900">{profile?.displayName}</span>
              <span className="text-xs text-slate-500">Level {profile?.level} • {profile?.xp} XP</span>
            </div>
            <div className="w-10 h-10 rounded-full bg-slate-200 overflow-hidden border-2 border-white shadow-sm">
              <img src={profile?.photoURL} alt="Profile" />
            </div>
            <Button variant="ghost" onClick={handleLogout} className="p-2">
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10">
        {/* Hero Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
          <Card className="flex items-center gap-4 border-l-4 border-l-blue-600">
            <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center">
              <TrendingUp className="text-blue-600 w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500 font-medium">Active Streaks</p>
              <p className="text-2xl font-bold text-slate-900">{stats.activeStreaks}</p>
            </div>
          </Card>
          <Card className="flex items-center gap-4 border-l-4 border-l-emerald-500">
            <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center">
              <CheckCircle2 className="text-emerald-500 w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500 font-medium">Total Completions</p>
              <p className="text-2xl font-bold text-slate-900">{stats.totalCompleted}</p>
            </div>
          </Card>
          <Card className="flex items-center gap-4 border-l-4 border-l-amber-500">
            <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center">
              <Award className="text-amber-500 w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500 font-medium">Avg. Streak</p>
              <p className="text-2xl font-bold text-slate-900">{stats.avgStreak.toFixed(1)} days</p>
            </div>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-8">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                <List className="w-6 h-6 text-blue-600" />
                My Streaks
              </h2>
              <Button onClick={() => setIsAdding(true)}>
                <Plus className="w-5 h-5" />
                New Habit
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <AnimatePresence mode="popLayout">
                {streaks.length === 0 ? (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-slate-200"
                  >
                    <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Zap className="text-slate-300 w-8 h-8" />
                    </div>
                    <p className="text-slate-500 font-medium">No streaks yet. Start your first habit!</p>
                  </motion.div>
                ) : (
                  streaks.map((streak) => {
                    const today = format(new Date(), 'yyyy-MM-dd');
                    const isCompletedToday = streak.completedDates.includes(today);
                    return (
                      <motion.div
                        key={streak.id}
                        layout
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                      >
                        <Card className="flex items-center justify-between group hover:border-blue-200 transition-colors">
                          <div className="flex items-center gap-4">
                            <button 
                              onClick={() => toggleComplete(streak)}
                              className={cn(
                                "w-12 h-12 rounded-2xl flex items-center justify-center transition-all",
                                isCompletedToday 
                                  ? "bg-emerald-500 text-white shadow-lg shadow-emerald-100" 
                                  : "bg-slate-100 text-slate-400 hover:bg-slate-200"
                              )}
                            >
                              <CheckCircle2 className="w-6 h-6" />
                            </button>
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <h3 className="font-bold text-slate-900">{streak.title}</h3>
                                <Badge variant={streak.category === 'Health' ? 'emerald' : streak.category === 'Learning' ? 'blue' : 'amber'}>
                                  {streak.category}
                                </Badge>
                                {!isCompletedToday && (
                                  <span className="flex items-center gap-1 text-[10px] font-bold text-rose-500 animate-pulse">
                                    <XCircle className="w-3 h-3" />
                                    AT RISK
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 text-sm text-slate-500">
                                <span className="flex items-center gap-1">
                                  <Flame className="w-4 h-4 text-orange-500" />
                                  {streak.currentStreak} day streak
                                </span>
                                <span className="flex items-center gap-1">
                                  <Shield className="w-4 h-4 text-blue-400" />
                                  {streak.freezeCount} freezes
                                </span>
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-2">
                            {!isCompletedToday && streak.freezeCount > 0 && (
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => useFreeze(streak)}
                                className="text-[10px] h-8 px-2 border border-blue-100 hover:bg-blue-50 text-blue-600"
                              >
                                <Shield className="w-3 h-3" />
                                FREEZE
                              </Button>
                            )}
                            <Button variant="ghost" onClick={() => deleteStreak(streak.id)} className="opacity-0 group-hover:opacity-100 transition-opacity p-2 text-slate-400 hover:text-red-500">
                              <Trash2 className="w-5 h-5" />
                            </Button>
                            <ChevronRight className="w-5 h-5 text-slate-300" />
                          </div>
                        </Card>
                      </motion.div>
                    );
                  })
                )}
              </AnimatePresence>
            </div>

            {/* Analytics Section */}
            <div className="space-y-6">
              <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                <BarChart2 className="w-6 h-6 text-blue-600" />
                Performance
              </h2>
              <Card className="p-0 overflow-hidden">
                <div className="h-80 w-full p-6" style={{ minHeight: '320px' }}>
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                    <AreaChart data={stats.last7Days}>
                      <defs>
                        <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1}/>
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                      <YAxis hide />
                      <Tooltip 
                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
                        cursor={{ stroke: '#3b82f6', strokeWidth: 2 }}
                      />
                      <Area type="monotone" dataKey="count" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorCount)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-8">
            <Card className="bg-gradient-to-br from-blue-600 to-blue-700 text-white border-none shadow-xl shadow-blue-200">
              <div className="flex items-center justify-between mb-6">
                <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center">
                  <Shield className="text-white w-6 h-6" />
                </div>
                <Badge className="bg-white/20 text-white border-none">Level {profile?.level}</Badge>
              </div>
              <h3 className="text-xl font-bold mb-1">Consistency Score</h3>
              <p className="text-blue-100 text-sm mb-6">You're doing better than 85% of users this week!</p>
              
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-bold uppercase tracking-wider">
                  <span>Progress to Level {profile ? profile.level + 1 : 2}</span>
                  <span>{profile ? profile.xp % 100 : 0}%</span>
                </div>
                <div className="h-2 bg-white/20 rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${profile ? profile.xp % 100 : 0}%` }}
                    className="h-full bg-white" 
                  />
                </div>
              </div>
            </Card>

            <div className="space-y-4">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-blue-600" />
                Activity Heatmap
              </h3>
              <Card className="p-4">
                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: 28 }).map((_, i) => {
                    const date = format(subDays(new Date(), 27 - i), 'yyyy-MM-dd');
                    const hasActivity = streaks.some(s => s.completedDates.includes(date));
                    return (
                      <div 
                        key={i}
                        className={cn(
                          "aspect-square rounded-sm transition-colors",
                          hasActivity ? "bg-blue-500" : "bg-slate-100"
                        )}
                        title={date}
                      />
                    );
                  })}
                </div>
                <div className="flex justify-between mt-3 text-[10px] text-slate-400 font-bold uppercase tracking-tighter">
                  <span>4 weeks ago</span>
                  <span>Today</span>
                </div>
              </Card>
            </div>

            <Card className="bg-emerald-50 border-emerald-100">
              <h3 className="font-bold text-emerald-900 mb-2 flex items-center gap-2">
                <Zap className="w-4 h-4" />
                AI Coach Tip
              </h3>
              <p className="text-sm text-emerald-700 leading-relaxed">
                "You tend to complete your 'Learning' streaks in the morning. Try scheduling your 'Productivity' tasks right after for a momentum boost!"
              </p>
            </Card>
          </div>
        </div>
      </main>

      {/* Add Streak Modal */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAdding(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-3xl p-8 w-full max-w-md relative z-10 shadow-2xl"
            >
              <h2 className="text-2xl font-bold text-slate-900 mb-6">New Habit</h2>
              <form onSubmit={addStreak} className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">What's the goal?</label>
                  <input 
                    autoFocus
                    type="text" 
                    placeholder="e.g. Read for 30 mins"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all outline-none"
                    value={newStreak.title}
                    onChange={e => setNewStreak({ ...newStreak, title: e.target.value })}
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Category</label>
                    <select 
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                      value={newStreak.category}
                      onChange={e => setNewStreak({ ...newStreak, category: e.target.value as Category })}
                    >
                      <option>Health</option>
                      <option>Learning</option>
                      <option>Productivity</option>
                      <option>Mindfulness</option>
                      <option>Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Frequency</label>
                    <select 
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none"
                      value={newStreak.frequency}
                      onChange={e => setNewStreak({ ...newStreak, frequency: e.target.value as any })}
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                    </select>
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <Button type="button" variant="secondary" className="flex-1" onClick={() => setIsAdding(false)}>Cancel</Button>
                  <Button type="submit" className="flex-1">Create Streak</Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StreaklyApp />
    </ErrorBoundary>
  );
}
