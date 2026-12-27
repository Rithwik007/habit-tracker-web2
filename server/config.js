import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const list = (value) => (value || '').split(',').map(s => s.trim()).filter(Boolean);

export const config = {
  port: process.env.PORT || 5000,
  mongoUri: process.env.MONGODB_URI,
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || 'habit-tracker-7c785',
  adminEmail: process.env.ADMIN_EMAIL || 'rithwikracharla@gmail.com',
  aiEncryptionKey: process.env.AI_ENCRYPTION_KEY || '',
  cronSecret: process.env.CRON_SECRET || '',
  vapidPublicKey: process.env.VITE_VAPID_PUBLIC_KEY || '',
  vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || '',
  allowedOrigins: [
    'https://habit-tracker-web2.vercel.app',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    ...list(process.env.ALLOWED_ORIGINS)
  ]
};
