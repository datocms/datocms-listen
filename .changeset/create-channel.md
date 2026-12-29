---
'datocms-listen': minor
---

Keep the API token on your server, with `createChannel()` and `channelCreationUrl`

A route of your server calls the new `createChannel()` function with the API
token. In the browser, `subscribeToQuery()` takes the new `channelCreationUrl`
option, set to that route, in place of the `token`. See
[Keep the API token on your server](https://github.com/datocms/datocms-listen#keep-the-api-token-on-your-server).

Subscriptions that use a `token` work as before.

If you wrap `subscribeToQuery()` and build your options type with
`Omit<Options, ...>`, use the new `DistributiveOmit` type in its place. An
`interface` can no longer extend `Options`: use a type, such as
`type MyOptions = Options<Result, Variables> & { ... }`.
