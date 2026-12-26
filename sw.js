const CACHE_NAME = 'land-admin-v14';

// अफलाइनमा अनिवार्य चाहिने फाइलहरू (Install हुँदा नै सेभ हुने)
const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './all.min.css',
    './tailwind.min.js',
    './lucide.min.js',
    './Mukta-Regular.woff2',
    './Mukta-Bold.woff2',
    './manifest.json',

    // Tools, Calculators & Valuation JSON
    './malpot calculator/index.html',
    './kutabali calculator/index.html',
    './ropani adder/index.html',
    './ropani divider/index.html',
    './registration/index.html',
    './registration/land_valuation_final.json',
    './registration/local_level_old_new/index.html',
    './registration/valuation_report/index.html',
    './tool/index.html',
    './tool/rajaswo_calculator.html',
    './tool/advance_rajaswo_calculator.html',

    // Tippani & Rajaswo Portals
    './tippani/index.html',
    './tippani/namsari_tippani/index.html',
    './tippani/namsari suchana aades/index.html',
    './tippani/adalat Dakhila Kharej/index.html',
    './tippani/seba dakhila kharej/index.html',
    './tippani/jagga darta sifaris/index.html',
    './tippani/sansodhan_tippani/index.html',
    './tippani/sansodhan/index.html',
    './rajaswo/index.html'
];

// अफलाइन-अनिवार्य क्याल्कुलेटर, रजिष्ट्रेशन, JSON र स्थिर एसेट चिन्ने
function isOfflineFirstAsset(pathname) {
    const p = decodeURIComponent(pathname).toLowerCase();
    const offlineDirs = [
        '/malpot calculator/',
        '/kutabali calculator/',
        '/ropani adder/',
        '/ropani divider/',
        '/registration/',
        '/tool/'
    ];
    if (offlineDirs.some(d => p.includes(d))) return true;
    return /\.(json|woff2?|ttf|png|jpg|jpeg|svg|ico)$/i.test(p) ||
           p.endsWith('/all.min.css') ||
           p.endsWith('/tailwind.min.js') ||
           p.endsWith('/lucide.min.js');
}

// Install: एउटा फाइल नभए पनि बाँकी सबै सुरक्षित Cache गर्ने
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            Promise.allSettled(
                ASSETS_TO_CACHE.map(url => cache.add(url).catch(() => {}))
            )
        )
    );
});

// Activate: पुराना क्यास हटाउने
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))
        )
    );
    self.clients.claim();
});

// Hybrid Fetch: Calculators/JSON = Offline-Ready (Cache + Background Update), Portals = Network-First
self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    const url = new URL(event.request.url);
    if (url.origin !== self.location.origin) return; // Firebase/CDN अनुरोध नछुने

    // १. Calculators, Registration, JSON, Fonts (अफलाइन-अनिवार्य)
    if (isOfflineFirstAsset(url.pathname)) {
        event.respondWith(
            caches.open(CACHE_NAME).then(async (cache) => {
                const cached = await cache.match(event.request, { ignoreSearch: true });
                const networkPromise = fetch(event.request).then((res) => {
                    if (res && res.status === 200) cache.put(event.request, res.clone());
                    return res;
                }).catch(() => null);

                if (cached) {
                    event.waitUntil(networkPromise);
                    return cached;
                }
                const netRes = await networkPromise;
                return netRes || Response.error();
            })
        );
        return;
    }

    // २. Tippani, Rajaswo, Reuse, Main HTML (सधैँ ताजा कोड पाउने Network-First)
    event.respondWith(
        fetch(event.request).then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
                const copy = networkResponse.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
            }
            return networkResponse;
        }).catch(() =>
            caches.match(event.request, { ignoreSearch: true })
        )
    );
});

// Update बटन वा मेसेजबाट तुरुन्त नयाँ SW सक्रिय गर्ने
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});