---
'datocms-listen': patch
---

Reconnect quickly also after many reconnections

The wait before a reconnection became longer each time, up to 20 seconds, also
when the subscription worked in the meantime. It now starts again from
`reconnectionPeriod` when a connection opens.
