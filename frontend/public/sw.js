// Installable, online only. Never persist customer responses in a service worker.
self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate")
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response("Connect to the internet and reload Nova Udhari.", {
            headers: { "Content-Type": "text/plain" },
          }),
      ),
    );
});
