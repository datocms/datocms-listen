---
'datocms-listen': patch
---

Stop with an error when the first response has no channel URL

When the first response had no `url`, or was not JSON, the subscription tried
again forever. It now stops: `onError` receives an `InvalidResponseError`, the
status is `closed`, and the promise of `subscribeToQuery()` rejects. After a
connection opens, the subscription still tries again after such a response.
