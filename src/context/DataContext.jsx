import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { errorMessage, habitApi, newId, profileApi, urls } from '../api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import useToday from '../hooks/useMidnightRefresh';
import useCachedData from '../hooks/useCachedData';
import { changeRule, endPause, localDay, statusForValue } from '../../shared/habitLogic';

const DataContext = createContext(null);
const EMPTY = [];
const deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Habits and profiles for a signed-in user. Every page reads from here. */
export function DataProvider({ children }) {
  const { user, profile } = useAuth();
  if (!user || !profile) return <DataContext.Provider value={null}>{children}</DataContext.Provider>;
  return <SignedInData key={user.uid} uid={user.uid} profile={profile}>{children}</SignedInData>;
}

function SignedInData({ uid, profile, children }) {
  const { addToast } = useToast();
  const today = useToday();
  const habitData = useCachedData(urls.habits(uid), () => habitApi.getAll(uid), EMPTY);
  const profileData = useCachedData(urls.profiles(), () => profileApi.getAll(), EMPTY);
  const { data: allHabits, setData: setHabits, reload: refreshHabits } = habitData;
  const { data: profiles, reload: refreshProfiles } = profileData;

  // Coming back to the app: pick up check-ins made on another device
  const hiddenAt = useRef(null);
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now();
      else if (hiddenAt.current && Date.now() - hiddenAt.current > 60_000) refreshHabits();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [refreshHabits]);

  const ctx = useMemo(
    () => ({ today, tz: deviceTimezone, profileHistory: profile.profileHistory || EMPTY, profiles }),
    [today, profile.profileHistory, profiles]
  );
  const activeProfileId = profile.activeProfileId;
  const [habits, archivedHabits] = useMemo(() => {
    const mine = allHabits.filter(h => String(h.profileId) === String(activeProfileId));
    return [mine.filter(h => !h.archivedAt), mine.filter(h => h.archivedAt)];
  }, [allHabits, activeProfileId]);

  /** Shows a change at once, saves it, and reloads the truth if the server refuses it. */
  const apply = useCallback(async (update, request) => {
    setHabits(update);
    try {
      await request();
      return true;
    } catch (err) {
      addToast(errorMessage(err, 'That could not be saved'), 'error');
      refreshHabits();
      return false;
    }
  }, [setHabits, addToast, refreshHabits]);

  const actions = useMemo(() => {
    const edit = (id, fn) => (list) => list.map(h => (h._id === id ? fn(h) : h));
    return {
      /** entry: { status, value } or null to clear the day */
      checkIn(habit, date, entry) {
        const saved = entry && {
          date,
          value: entry.status === 'skipped' ? null : entry.value ?? 1,
          status: entry.status === 'skipped' ? 'skipped' : statusForValue(habit, entry.value ?? 1)
        };
        return apply(
          edit(habit._id, h => ({ ...h, completions: [...(h.completions || []).filter(c => c.date !== date), ...(saved ? [saved] : [])] })),
          () => habitApi.checkIn(habit._id, date, saved && { value: saved.value, status: saved.status })
        );
      },
      createHabit(fields) {
        const habit = { _id: newId(), ...fields };
        const local = { frequency: { type: 'daily' }, ...habit, profileId: activeProfileId, completions: [], createdAt: new Date().toISOString() };
        return apply(list => [...list.filter(h => h._id !== habit._id), local], () => habitApi.create(habit));
      },
      updateHabit(id, changes) {
        return apply(edit(id, h => ({
          ...h, ...changes,
          ...(changes.frequency ? { ruleHistory: changeRule(h, changes.frequency, today, localDay(h.createdAt, deviceTimezone)) } : {})
        })), () => habitApi.update(id, changes));
      },
      setArchived(id, archived) {
        return apply(edit(id, h => ({
          ...h, archivedAt: archived ? h.archivedAt || new Date().toISOString() : null, ...(archived ? {} : { pauses: endPause(h, today, deviceTimezone) })
        })), () => habitApi.update(id, { archived }));
      },
      deleteHabit(id) {
        return apply(list => list.filter(h => h._id !== id), () => habitApi.delete(id));
      },
      reorderHabits(ids) {
        const rank = new Map(ids.map((id, i) => [id, i]));
        return apply(
          list => [...list].sort((a, b) => (rank.get(a._id) ?? Infinity) - (rank.get(b._id) ?? Infinity) || 0),
          () => habitApi.reorder(ids)
        );
      }
    };
  }, [apply, activeProfileId, today]);

  const value = {
    ...actions, ctx, today, allHabits, habits, archivedHabits, profiles,
    habitsLoading: habitData.loading, habitsFailed: habitData.failed && allHabits.length === 0,
    activeProfile: profiles.find(p => String(p._id) === String(activeProfileId)) || null,
    refreshHabits, refreshProfiles
  };
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export const useData = () => useContext(DataContext);
