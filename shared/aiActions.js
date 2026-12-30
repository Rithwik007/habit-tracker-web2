import { addDays, describeRule } from './habitLogic.js';

/**
 * Things the assistant can do, as plain data:
 *   { type: 'checkin', habitId, date, entry }   entry: { value } | { status: 'skipped' } | null
 *   { type: 'create', fields }                  fields include _id
 *   { type: 'update', habitId, changes }
 *   { type: 'pause' | 'resume', habitId }
 *   { type: 'todo', task, was }                 both whole to-dos; was: null = new, task: null = take it back
 * Nothing deletes a habit.
 */
export function describeAction(action, nameOf, today) {
  if (action.type === 'todo') return describeTodo(action, today);
  const name = `“${action.type === 'create' ? action.fields.name : nameOf(action.habitId)}”`;
  switch (action.type) {
    case 'checkin': {
      const when = action.date === today ? '' : ` for ${action.date}`;
      if (!action.entry) return `Clear ${name}${when}`;
      if (action.entry.status === 'skipped') return `Skip ${name}${when}`;
      return `Log ${name}${action.entry.value > 1 ? ` (${action.entry.value})` : ''}${when}`;
    }
    case 'create': {
      const { fields: f } = action;
      return `Add ${name}: ${describeRule(f.frequency)}${f.valueTarget ? `, ${f.valueTarget} ${f.valueUnit || ''}`.trimEnd() : ''}${f.reminderEnabled ? `, reminder at ${f.reminderTime}` : ''}`;
    }
    case 'pause': return `Pause ${name}`;
    case 'resume': return `Resume ${name}`;
    default: {
      const { changes: c } = action;
      const parts = [
        c.name && `rename to “${c.name}”`,
        c.frequency && describeRule(c.frequency),
        c.tracksValue !== undefined && (c.valueTarget ? `target ${c.valueTarget} ${c.valueUnit || ''}`.trimEnd() : 'no target'),
        c.reminderEnabled === false ? 'reminder off' : c.reminderTime && `reminder at ${c.reminderTime}`
      ].filter(Boolean);
      return `Change ${name}: ${parts.join(', ')}`;
    }
  }
}

function describeTodo({ task, was }, today) {
  const day = task.date === today ? 'today' : task.date === addDays(today, 1) ? 'tomorrow' : task.date;
  if (!was) return `Add “${task.text}” to ${day}`;
  const parts = [
    task.text !== was.text && `reword to “${task.text}”`,
    task.date !== was.date && `move to ${day}`,
    task.completed !== was.completed && (task.completed ? 'done' : 'not done yet')
  ].filter(Boolean);
  return `To-do “${was.text}”: ${parts.join(', ') || 'no change'}`;
}

/** What would put things back. `habit` is the state before the action. */
export function inverseAction(action, habit) {
  switch (action.type) {
    case 'todo': return { type: 'todo', task: action.was, was: action.task };
    case 'checkin': {
      const before = (habit.completions || []).find(c => c.date === action.date);
      return { ...action, entry: before ? (before.status === 'skipped' ? { status: 'skipped' } : { value: before.value ?? 1 }) : null };
    }
    case 'create': return { type: 'pause', habitId: action.fields._id };
    case 'pause': return { type: 'resume', habitId: action.habitId };
    case 'resume': return { type: 'pause', habitId: action.habitId };
    default: return { ...action, changes: Object.fromEntries(Object.keys(action.changes).map(k => [k, habit[k]])) };
  }
}
