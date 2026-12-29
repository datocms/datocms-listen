---
'datocms-listen': minor
---

Try again after a 429

When the server answered a request for a channel with the status 429 (too many
requests), the subscription stopped for good. It now tries again after a wait,
as after a 5xx status, and respects the `Retry-After` header.

The error is the new `TooManyRequestsError`. If you check a 429 with
`Response400Error`, use the new class.
