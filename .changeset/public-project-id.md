---
"datocms-listen": minor
---

Subscribe to a public project with no API token, with the `projectId` option

Give a `projectId`, and no `token` or `channelCreationUrl`, to receive the
published content of a public project. `includeDrafts` and `contentLink` still
need a `token`. `createChannel()` accepts `projectId` too. See
[Read a public project with no token](https://github.com/datocms/datocms-listen#read-a-public-project-with-no-token).

An `interface` can no longer extend `CreateChannelOptions`: use a type in its
place, such as `type MyOptions = CreateChannelOptions & { ... }`.
