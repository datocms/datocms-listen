---
'datocms-listen': patch
---

Stop the subscription with `unsubscribe()` also after a reconnection

The function that `subscribeToQuery()` returns closed only the first
connection: after a reconnection, the updates continued. It now always stops
the subscription, and no callback runs after the call.
