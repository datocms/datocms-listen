---
"datocms-listen": minor
---

Subscribe to a public project with no API token, with the `projectId` option

Give a `projectId` and no `token` to receive the published content of a public
project. Every other use needs a `token`, as before: TypeScript refuses
a call with no `token` and no `projectId`.

`includeDrafts` and `contentLink` need a `token`: the server refuses them
without one, and TypeScript does too.

If your code wraps `subscribeToQuery` with `Omit<Options<...>, ...>` and
TypeScript reports an error after this update, use the new `DistributiveOmit`
type in place of `Omit`.
