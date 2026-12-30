import { useCallback } from 'react';
import { useData } from '../context/DataContext';

/** Carries out an approved suggestion through the same code as tapping it in the app. */
export default function useRunAction() {
  const { allHabits, checkIn, createHabit, updateHabit, setArchived, saveTask, deleteTask } = useData();
  return useCallback((action) => {
    if (action.type === 'todo') return action.task ? saveTask(action.task) : deleteTask(action.was._id);
    if (action.type === 'create') return createHabit(action.fields);
    const habit = allHabits.find(h => h._id === action.habitId);
    if (!habit) return Promise.resolve(false);
    if (action.type === 'checkin') return checkIn(habit, action.date, action.entry);
    if (action.type === 'update') return updateHabit(habit._id, action.changes);
    return setArchived(habit._id, action.type === 'pause');
  }, [allHabits, checkIn, createHabit, updateHabit, setArchived, saveTask, deleteTask]);
}
