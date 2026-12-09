import React, { useState, useEffect } from 'react';
import { useStore } from './store/useStore.jsx';
import BottomNav from './components/BottomNav.jsx';
import Snackbar from './components/Snackbar.jsx';
import SearchBar from './components/SearchBar.jsx';
import TodayScreen from './screens/TodayScreen.jsx';
import TimetableScreen from './screens/TimetableScreen.jsx';
import MaterialsScreen from './screens/MaterialsScreen.jsx';
import TasksScreen from './screens/TasksScreen.jsx';
import ExamsScreen from './screens/ExamsScreen.jsx';
import MoreScreen from './screens/MoreScreen.jsx';
import { Plus, Search, MapPin, VolumeX } from 'lucide-react';
import { campusTracker } from './lib/geo.js';
import { silentModeService } from './lib/silentMode.js';
import { formatDateISO, parseTimeToMinutes } from './lib/dates.js';

export default function App() {
  const store = useStore();
  const [activeTab, setActiveTab] = useState('today');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [campusStatus, setCampusStatus] = useState({ isInside: false, currentDistance: null });

  // Snackbar state
  const [snackbar, setSnackbar] = useState({
    message: '',
    actionLabel: 'Undo',
    onAction: null
  });

  const showSnackbar = (message, actionLabel = 'Undo', onAction = null) => {
    setSnackbar({ message, actionLabel, onAction });
  };

  const closeSnackbar = () => {
    setSnackbar((prev) => ({ ...prev, message: '' }));
  };

  // Active Campus Proximity Watcher & Auto Silent Mode
  useEffect(() => {
    campusTracker.start({
      settings: store.settings,
      getTodayClasses: () => {
        const currentDay = new Date().getDay();
        return (store.activeSessions || [])
          .filter((s) => s.dayOfWeek === currentDay)
          .map((s) => {
            const c = store.courseMap.get(s.courseId);
            return {
              courseName: c?.name || 'Class',
              startTime: s.startTime,
              room: s.room || c?.room || 'TBA',
              type: s.type || ''
            };
          });
      },
      getExtras: () => {
        const todayISO = new Date().toISOString().slice(0, 10);
        const weekAhead = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
        const tasksDueToday = (store.activeAssignments || []).filter(
          (a) => !a.completed && a.dueDate === todayISO
        ).length;
        const examsSoon = (store.activeExams || []).filter(
          (ex) => ex.date && ex.date >= todayISO && ex.date <= weekAhead
        ).length;
        return { tasksDueToday, examsSoon };
      }
    });

    const unsubscribe = campusTracker.subscribe((status) => {
      setCampusStatus(status);
    });

    return () => {
      unsubscribe();
      campusTracker.stop(false);
    };
  }, [store.settings, store.activeSessions, store.courseMap]);

  // Automatic Proximity-Based Attendance
  useEffect(() => {
    if (
      !campusStatus.isInside ||
      !store.settings?.proximityEnabled ||
      store.settings?.autoAttendanceEnabled === false
    ) {
      return;
    }

    const checkAndMarkAttendance = async () => {
      const now = new Date();
      const todayISO = formatDateISO(now);
      const currentDay = now.getDay();
      const currentMin = now.getHours() * 60 + now.getMinutes();

      const todaySessions = (store.activeSessions || []).filter(
        (s) => s.dayOfWeek === currentDay
      );

      for (const session of todaySessions) {
        const override = (store.overrides || []).find(
          (o) => o.sessionId === session.id && o.date === todayISO
        );
        if (override?.status === 'cancelled') continue;

        const startMin = parseTimeToMinutes(override?.newStartTime || session.startTime);
        const endMin = parseTimeToMinutes(override?.newEndTime || session.endTime);
        if (startMin === null || endMin === null) continue;

        // Window: 10 minutes before class starts through 5 minutes after class ends
        if (currentMin >= startMin - 10 && currentMin <= endMin + 5) {
          const alreadyMarked = (store.attendance || []).some(
            (a) => a.sessionId === session.id && a.date === todayISO
          );
          if (!alreadyMarked) {
            await store.actions.recordAttendance(session.id, todayISO, 'present');
            const course = store.courseMap.get(session.courseId);
            showSnackbar(`✓ Auto-marked Present for ${course?.name || 'class'}`);
          }
        }
      }
    };

    checkAndMarkAttendance();
    const timer = setInterval(checkAndMarkAttendance, 60000);
    return () => clearInterval(timer);
  }, [
    campusStatus.isInside,
    store.settings?.proximityEnabled,
    store.settings?.autoAttendanceEnabled,
    store.activeSessions,
    store.overrides,
    store.attendance,
    store.courseMap,
    store.actions
  ]);

  // Theme management: Auto / Light / Dark
  useEffect(() => {
    const theme = store.settings?.theme || 'auto';
    const root = document.documentElement;

    const applyTheme = (isDark) => {
      if (isDark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    };

    if (theme === 'dark') {
      applyTheme(true);
    } else if (theme === 'light') {
      applyTheme(false);
    } else {
      // Auto: match system media query
      const matchMedia = window.matchMedia('(prefers-color-scheme: dark)');
      applyTheme(matchMedia.matches);

      const listener = (e) => applyTheme(e.matches);
      matchMedia.addEventListener('change', listener);
      return () => matchMedia.removeEventListener('change', listener);
    }
  }, [store.settings?.theme]);

  return (
    <div className="min-h-screen bg-white text-black dark:bg-black dark:text-white flex flex-col font-sans transition-colors duration-200">
      {/* Top Header Bar with Live Proximity Badge & Search */}
      <header className="sticky top-0 z-20 bg-white/90 dark:bg-black/90 backdrop-blur-md border-b border-[#E5E5E5] dark:border-[#262626] px-4 py-3 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <span className="font-bold text-lg tracking-tight">Planner</span>
          <span className="text-[10px] uppercase font-bold tracking-widest text-[#6B6B6B] dark:text-[#9A9A9A] border border-[#E5E5E5] dark:border-[#262626] px-1.5 py-0.5 rounded-xs">
            1.0.0
          </span>

          {/* Campus Proximity & Silent Mode Status Pill */}
          {campusStatus.isInside && (
            <span className="flex items-center space-x-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <MapPin size={11} />
              <span>Campus Silent</span>
            </span>
          )}
        </div>

        <button
          onClick={() => setIsSearchOpen(true)}
          className="p-2 text-[#6B6B6B] hover:text-black dark:hover:text-white rounded-lg touch-target flex items-center justify-center transition-colors"
          title="Search"
          aria-label="Search"
        >
          <Search size={20} />
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-md w-full mx-auto px-4 pt-4">
        {activeTab === 'today' && (
          <TodayScreen
            store={store}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onOpenClassDetail={() => setActiveTab('timetable')}
            onOpenTaskDetail={() => setActiveTab('tasks')}
            onShowSnackbar={showSnackbar}
          />
        )}

        {activeTab === 'timetable' && (
          <TimetableScreen
            store={store}
            onShowSnackbar={showSnackbar}
          />
        )}

        {activeTab === 'materials' && (
          <MaterialsScreen
            store={store}
            onShowSnackbar={showSnackbar}
          />
        )}

        {activeTab === 'tasks' && (
          <TasksScreen
            store={store}
            onShowSnackbar={showSnackbar}
          />
        )}

        {activeTab === 'exams' && (
          <ExamsScreen
            store={store}
            onShowSnackbar={showSnackbar}
          />
        )}

        {activeTab === 'more' && (
          <MoreScreen
            store={store}
            onShowSnackbar={showSnackbar}
          />
        )}
      </main>

      {/* Bottom Navigation */}
      <BottomNav activeTab={activeTab} onChangeTab={setActiveTab} />

      {/* Global Search Dialog */}
      <SearchBar
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        store={store}
        onSelectItem={(item) => {
          if (item.type === 'course') setActiveTab('timetable');
          else if (item.type === 'task') setActiveTab('tasks');
          else if (item.type === 'exam') setActiveTab('exams');
        }}
      />

      {/* 5-second Undo Snackbar */}
      <Snackbar
        message={snackbar.message}
        actionLabel={snackbar.actionLabel}
        onAction={snackbar.onAction}
        onClose={closeSnackbar}
      />
    </div>
  );
}
