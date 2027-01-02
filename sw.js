// Lets the app open without internet. Your expenses are not stored here: Firebase keeps its own copy.
const NAME = 'expense-manager-v1';
const PAGE = new URL('./', self.registration.scope).href;
const OWN = ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'].map((f) => new URL(f, PAGE).href);
const FIREBASE = ['app', 'auth', 'firestore'].map((n) => `https://www.gstatic.com/firebasejs/13.5.1/firebase-${n}.js`);

async function keep(cache, url) {
  const answer = await fetch(new Request(url, { cache: 'reload' }));
  if (!answer.ok) throw new Error(url);
  await cache.put(url, answer);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(NAME);
    await Promise.all([PAGE, ...OWN].map((url) => keep(cache, url)));
    await Promise.allSettled(FIREBASE.map((url) => keep(cache, url))); // saved later if this fails
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Other sites of this GitHub account share the same storage, so only our own old copies go.
    for (const key of await caches.keys()) if (key.startsWith('expense-manager-') && key !== NAME) await caches.delete(key);
    await self.clients.claim();
  })());
});

// The page: newest from the internet, or the saved copy when there is none or it is very slow.
async function page() {
  const cache = await caches.open(NAME);
  const fresh = fetch(new Request(PAGE, { cache: 'no-cache' })).then(async (answer) => {
    if (answer.ok) await cache.put(PAGE, answer.clone());
    return answer;
  });
  const saved = await cache.match(PAGE);
  if (!saved) return fresh;
  const slow = new Promise((resolve) => setTimeout(() => resolve(saved), 4000));
  return Promise.race([fresh.catch(() => saved), slow]);
}

// Files that never change under the same address: the saved copy first.
async function file(request) {
  const cache = await caches.open(NAME);
  const saved = await cache.match(request.url);
  if (saved) return saved;
  const answer = await fetch(request);
  if (answer.ok) await cache.put(request.url, answer.clone());
  return answer;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    if (url.href.split(/[?#]/)[0] === PAGE || url.href.split(/[?#]/)[0] === PAGE + 'index.html') event.respondWith(page());
  } else if (OWN.includes(url.href) || FIREBASE.includes(url.href) || url.host === 'fonts.gstatic.com' || url.host === 'fonts.googleapis.com') {
    event.respondWith(file(request));
  }
  // Everything else, such as sign-in and the database, goes straight to the internet.
});
