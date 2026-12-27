import { useState } from 'react';
import { errorMessage } from '../api';
import { useToast } from '../context/ToastContext';

/** Runs one AI request at a time and reports problems. Resolves to null if it failed. */
export default function useAsk() {
  const { addToast } = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (request) => {
    setBusy(true);
    try {
      return (await request()).data;
    } catch (err) {
      addToast(errorMessage(err, 'The AI could not answer. Please try again.'), 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };
  return [busy, run];
}
