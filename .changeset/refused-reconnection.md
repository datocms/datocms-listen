---
'datocms-listen': patch
---

Close the subscription when the server refuses a reconnection

When a connection dropped and the server answered the next request with a 3xx
or 4xx status, the status stayed `connecting` and the browser logged an
unhandled promise rejection. The status is now `closed`. `onError` receives the
error, as before.
