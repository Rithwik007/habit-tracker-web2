import { errorMessage, moodApi, urls } from '../api';
import { useToast } from '../context/ToastContext';
import useCachedData from '../hooks/useCachedData';

const MOODS = [[1, '😫', 'Terrible'], [2, '😕', 'Bad'], [3, '😐', 'Okay'], [4, '🙂', 'Good'], [5, '🤩', 'Amazing']];
const NONE = { score: null };

export default function MoodCard({ uid, today }) {
  const { addToast } = useToast();
  const { data, setData, reload } = useCachedData(urls.mood(uid, today), () => moodApi.getByDate(uid, today), NONE);
  const save = async (score) => {
    setData(() => ({ score }));
    try {
      await moodApi.save(today, score);
    } catch (err) {
      addToast(errorMessage(err), 'error');
      reload();
    }
  };
  return (
    <section className="card mood-card" aria-label="Mood">
      <span>How was today?</span>
      <div className="mood-picker">
        {MOODS.map(([score, emoji, label]) => (
          <button key={score} type="button" className="mood-btn" aria-label={label} title={label} aria-pressed={data.score === score} onClick={() => save(score)}>{emoji}</button>
        ))}
      </div>
    </section>
  );
}
