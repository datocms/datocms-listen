---
'datocms-listen': patch
---

Settle the promise of `subscribeToQuery()` when the first connection does not open

When the first connection closed before it opened, the promise stayed pending,
and the caller never received the `unsubscribe` function. It now resolves when
a later attempt connects, and rejects when the server refuses a later attempt.
