self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch {}
  const options = {
    body: payload.body || "You have an incoming Khatter call.",
    tag: payload.tag || "khatter-call",
    renotify: true,
    icon: "/fate-and-found/logo.svg",
    badge: "/fate-and-found/logo.svg",
    data: payload.data || {},
    actions: [
      { action: "accept", title: "Accept" },
      { action: "decline", title: "Decline" }
    ]
  };
  event.waitUntil(self.registration.showNotification(payload.title || "Khatter call", options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = new URL(data.url || "/fate-and-found/admin/", self.location.origin);
  if (event.action === "decline" && data.callId) {
    target.searchParams.set("declineCall", data.callId);
  } else if (data.callId) {
    target.searchParams.set("acceptCall", data.callId);
  }
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("navigate" in client) {
        await client.navigate(target.href);
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  })());
});
