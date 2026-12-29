---
'datocms-listen': patch
---

Set the status to `closed` when the server refuses a request

When the server answered a request for a channel with a 3xx or 4xx status, the
status stayed `connecting`. During a reconnection, the browser also logged an
unhandled promise rejection. The status is now `closed`. `onError` receives the
error, as before.
