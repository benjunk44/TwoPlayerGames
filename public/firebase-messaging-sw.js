/* Service worker for "your turn" push notifications (Firebase Cloud Messaging).
 * The app registers this file with its Firebase config in the query string, because a
 * service worker can't read the app's build-time environment variables. */
importScripts('https://www.gstatic.com/firebasejs/12.16.0/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/12.16.0/firebase-messaging-compat.js')

const params = new URL(self.location.href).searchParams
firebase.initializeApp({
  apiKey: params.get('apiKey'),
  projectId: params.get('projectId'),
  messagingSenderId: params.get('messagingSenderId'),
  appId: params.get('appId'),
})
// Notifications sent with a `notification` payload are displayed automatically while the app
// is in the background; tapping one opens the game via `webpush.fcmOptions.link`.
firebase.messaging()

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
