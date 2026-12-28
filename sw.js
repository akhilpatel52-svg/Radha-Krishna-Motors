/* Radha Krishna Motors — service worker
   Navigation (index.html): network-first so updates reach users fast,
   cache fallback when offline.
   Other same-origin GETs: cache-first, refreshed in background. */
var CACHE = "rkm-v5";
var SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
      .catch(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k === CACHE ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return; // fonts etc.: straight to network

  if (req.mode === "navigate") {
    // Page itself: always try network first (fresh version), cache only as offline fallback.
    e.respondWith(
      fetch(req.url, {cache: "no-store", credentials: "same-origin"}).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put("./index.html", copy); });
        return res;
      }).catch(function () {
        return caches.match("./index.html").then(function (hit) {
          return hit || caches.match("./");
        });
      })
    );
    return;
  }

  // Icons / manifest / other same-origin files: cache first, update in background.
  e.respondWith(
    caches.match(req).then(function (hit) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || network;
    })
  );
});

/* Push notifications (ready for web-push/FCM payloads) */
self.addEventListener("push", function (e) {
  var title = "Radha Krishna Motors", body = "Navo order / customer request";
  try {
    var d = e.data ? e.data.json() : {};
    title = d.title || (d.notification && d.notification.title) || title;
    body = d.body || d.message || (d.notification && d.notification.body) || body;
  } catch (err) { try { body = e.data.text() || body; } catch (e2) {} }
  e.waitUntil(self.registration.showNotification(title, {body: body, icon: "icon-192.png"}));
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  e.waitUntil(clients.matchAll({type: "window", includeUncontrolled: true}).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if ("focus" in list[i]) return list[i].focus();
    }
    return clients.openWindow("./?admin=1");
  }));
});
