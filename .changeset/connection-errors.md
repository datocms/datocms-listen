---
'datocms-listen': patch
---

Report a failed connection to `onError`

When the browser could not keep the connection to a channel, `onError` did not
run. It now receives the error in `error.data`, and the subscription connects
again, as before.
