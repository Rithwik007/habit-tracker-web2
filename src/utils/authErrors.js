const MESSAGES = {
  'auth/invalid-credential': 'That email and password do not match.',
  'auth/wrong-password': 'That email and password do not match.',
  'auth/user-not-found': 'That email and password do not match.',
  'auth/email-already-in-use': 'That email already has an account. Sign in or reset your password.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes.',
  'auth/network-request-failed': 'No connection. Please try again.',
  'auth/popup-closed-by-user': 'Sign-in was cancelled.',
  'auth/popup-blocked': 'Your browser blocked the sign-in window.',
  'auth/invalid-email': 'That does not look like an email address.',
  'auth/weak-password': 'Please choose a stronger password.'
};

/** Readable text for Firebase errors, which are otherwise codes. */
export const authErrorMessage = (error) => MESSAGES[error?.code] || (error?.code ? 'Something went wrong. Please try again.' : error?.message);
