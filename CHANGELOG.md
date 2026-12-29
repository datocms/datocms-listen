# datocms-listen

## 1.1.0

### Minor Changes

- 2756b15: Keep the API token on your server, with `createChannel()` and `channelCreationUrl`
  
  A route of your server calls the new `createChannel()` function with the API
  token. In the browser, `subscribeToQuery()` takes the new `channelCreationUrl`
  option, set to that route, in place of the `token`. See
  [Keep the API token on your server](https://github.com/datocms/datocms-listen#keep-the-api-token-on-your-server).
  
  Subscriptions that use a `token` work as before.
  
  If you wrap `subscribeToQuery()` and build your options type with
  `Omit<Options, ...>`, use the new `DistributiveOmit` type in its place. An
  `interface` can no longer extend `Options`: use a type, such as
  `type MyOptions = Options<Result, Variables> & { ... }`.
- 2756b15: Clearer names for two error classes
  
  `Response400Error` is now `RequestRefusedError`, and `Response500Error` is
  `ServerError`. The old names still work, and are deprecated.
- 91a05bf: Load the ES module build in Node.js
  
  An `import` of `datocms-listen` in Node.js now loads the ES module build, with no
  change to your code. If you import a file inside the package, write its full
  path with the extension, such as `datocms-listen/dist/cjs/index.js`.
  
  The package now contains ES2017 code, in place of ES5.
- c927c6e: Try again after a 429
  
  When the server answered a request for a channel with the status 429 (too many
  requests), the subscription stopped for good. It now tries again after a wait,
  as after a 5xx status, and respects the `Retry-After` header.
  
  The error is the new `TooManyRequestsError`. If you check a 429 with
  `Response400Error`, use the new class.

### Patch Changes

- c927c6e: Report a failed connection to `onError`
  
  When the browser could not keep the connection to a channel, `onError` did not
  run. It now receives the error in `error.data`, and the subscription connects
  again, as before.
- 671b332: Settle the promise of `subscribeToQuery()` when the first connection does not open
  
  When the first connection closed before it opened, the promise stayed pending,
  and the caller never received the `unsubscribe` function. It now resolves when
  a later attempt connects, and rejects when the server refuses a later attempt.
- c927c6e: Stop with an error when the first response has no channel URL
  
  When the first response had no `url`, or was not JSON, the subscription tried
  again forever. It now stops: `onError` receives an `InvalidResponseError`, the
  status is `closed`, and the promise of `subscribeToQuery()` rejects. After a
  connection opens, the subscription still tries again after such a response.
- c927c6e: Reconnect quickly also after many reconnections
  
  The wait before a reconnection became longer each time, up to 20 seconds, also
  when the subscription worked in the meantime. It now starts again from
  `reconnectionPeriod` when a connection opens.
- 2756b15: Set the status to `closed` when the server refuses a request
  
  When the server answered a request for a channel with a 3xx or 4xx status, the
  status stayed `connecting`. During a reconnection, the browser also logged an
  unhandled promise rejection. The status is now `closed`. `onError` receives the
  error, as before.
- 91a05bf: Make `instanceof` reliable for the error classes
  
  When a bundle contained two copies of the package, `error instanceof
  RequestRefusedError` could be `false` for an error of that class. It is now
  always `true`, and each error has its own `name` in place of `Error`.
- 2756b15: Accept a `Content-Type` with parameters, such as `application/json; charset=utf-8`, in the response that gives the channel URL
- 671b332: Stop the subscription with `unsubscribe()` also after a reconnection
  
  The function that `subscribeToQuery()` returns closed only the first
  connection: after a reconnection, the updates continued. It now always stops
  the subscription, and no callback runs after the call.

## 1.0.4

### Patch Changes

- 5436397: Require `@datocms/cda-client` 0.3.1, which keeps the API token out of its errors
  
  The dependency was pinned to `^0.2.5`, a range that cannot reach the release
  where `ApiError` stopped carrying the API token in clear text. This package
  never puts a token in an error of its own — it only borrows `buildRequestHeaders`
  from the client — but the old copy stayed in the dependency tree of everyone
  installing it, ours included.

## [0.1.0] - 2020-11-04

### Added

- First release!
