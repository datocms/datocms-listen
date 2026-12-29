---
'datocms-listen': patch
---

Make `instanceof` reliable for the error classes

When a bundle contained two copies of the package, `error instanceof
RequestRefusedError` could be `false` for an error of that class. It is now
always `true`, and each error has its own `name` in place of `Error`.
