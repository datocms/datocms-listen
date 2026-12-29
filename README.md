<!--datocms-autoinclude-header start-->

<a href="https://www.datocms.com/"><picture><source media="(prefers-color-scheme: dark)" srcset="https://www.datocms.com/brand/datocms-wordmark-white.svg"><img src="https://www.datocms.com/brand/datocms-wordmark-dark.svg" height="24" alt="DatoCMS"></picture></a>

[Visit the DatoCMS homepage](https://www.datocms.com) or see [What is DatoCMS?](#what-is-datocms)

---

<!--datocms-autoinclude-header end-->

# datocms-listen

![MIT](https://img.shields.io/npm/l/datocms-listen?style=for-the-badge) ![MIT](https://img.shields.io/npm/v/datocms-listen?style=for-the-badge) [![Build Status](https://img.shields.io/travis/datocms/datocms-listen?style=for-the-badge)](https://travis-ci.org/datocms/datocms-listen)

A lightweight, TypeScript-ready package that offers utilities to work with DatoCMS [Real-time Updates API](https://www.datocms.com/docs/real-time-updates-api) inside a browser.

## Installation

```
npm install datocms-listen
```

## Example

Import `subscribeToQuery` from `datocms-listen` and use it inside your components like this. `channelCreationUrl` is a [route of your site](#keep-the-api-token-on-your-server) that has the API token:

```js
import { subscribeToQuery } from "datocms-listen";

const unsubscribe = await subscribeToQuery({
  query: `
    query BlogPosts($first: IntType!) {
      allBlogPosts(first: $first) {
        title
        nonExistingField
      }
    }
  `,
  variables: { first: 10 },
  channelCreationUrl: "/api/realtime-subscriptions",
  onUpdate: (update) => {
    // response is the GraphQL response
    console.log(update.response.data);
  },
  onStatusChange: (status) => {
    // status can be "connected", "connecting" or "closed"
    console.log(status);
  },
  onChannelError: (error) => {
    // error will be something like:
    // {
    //   code: "INVALID_QUERY",
    //   message: "The query returned an erroneous response. Please consult the response details to understand the cause.",
    //   response: {
    //     errors: [
    //       {
    //         fields: ["query", "allBlogPosts", "nonExistingField"],
    //         locations: [{ column: 67, line: 1 }],
    //         message: "Field 'nonExistingField' doesn't exist on type 'BlogPostRecord'",
    //       },
    //     ],
    //   },
    // }
    console.error(error);
  },
  onError: (error) => {
    // error is a MessageEvent, the actual error is in error.data
    console.log(error.data);
  },
  onEvent: (event) => {
    // event will be
    // {
    //   status: "connecting|connected|closed",
    //   channelUrl: "...",
    //   message: "MESSAGE",
    //   response: Response
    // }
  },
});
```

## Initialization options

| prop               | type                                                                                       | required                                          | description                                                                                      | default                              |
| ------------------ | ------------------------------------------------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------ |
| query              | string \| [`TypedDocumentNode`](https://github.com/dotansimha/graphql-typed-document-node) | :white_check_mark:                                | The GraphQL query to subscribe                                                                   |                                      |
| channelCreationUrl | string                                                                                     | unless `token` or `projectId` is set              | The URL of the [route of your site](#keep-the-api-token-on-your-server) that creates the channel |                                      |
| token              | string                                                                                     | unless `channelCreationUrl` or `projectId` is set | DatoCMS API token to use, in place of `channelCreationUrl` (see below)                           |                                      |
| projectId          | string                                                                                     | unless `channelCreationUrl` or `token` is set     | ID of a [public project](#read-a-public-project-with-no-token), to read it with no `token`       |                                      |
| onUpdate           | function                                                                                   | :white_check_mark:                                | Callback function to receive query update events                                                 |                                      |
| onChannelError     | function                                                                                   | :x:                                               | Callback function to receive channelError events                                                 |                                      |
| onStatusChange     | function                                                                                   | :x:                                               | Callback function to receive status change events                                                |                                      |
| onError            | function                                                                                   | :x:                                               | Callback function to receive error events                                                        |                                      |
| onEvent            | function                                                                                   | :x:                                               | Callback function to receive other events                                                        |                                      |
| variables          | Object                                                                                     | :x:                                               | GraphQL variables for the query                                                                  |                                      |
| includeDrafts      | boolean                                                                                    | :x:                                               | If true, draft records will be returned                                                          |                                      |
| excludeInvalid     | boolean                                                                                    | :x:                                               | If true, invalid records will be filtered out                                                    |                                      |
| environment        | string                                                                                     | :x:                                               | The name of the DatoCMS environment where to perform the query (defaults to primary environment) |                                      |
| contentLink        | `'v1'`, `'vercel-v1'` or `undefined`                                                       | :x:                                               | If true, embed metadata that enable Content Link                                                 |                                      |
| baseEditingUrl     | string                                                                                     | :x:                                               | The base URL of the DatoCMS project                                                              |                                      |
| returnCacheTags    | boolean                                                                                    | :x:                                               | If true, receive the Cache Tags associated with the query                                        |                                      |
| reconnectionPeriod | number                                                                                     | :x:                                               | In case of network errors, the period (in ms) to wait to reconnect                               | 1000                                 |
| fetcher            | a [fetch-like function](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API)        | :x:                                               | The fetch function to use to perform the registration query                                      | window.fetch                         |
| eventSourceClass   | an [EventSource-like](https://developer.mozilla.org/en-US/docs/Web/API/EventSource) class  | :x:                                               | The EventSource class to use to open up the SSE connection                                       | window.EventSource                   |
| baseUrl            | string                                                                                     | :x:                                               | The base URL to use to perform the query                                                         | `https://graphql-listen.datocms.com` |

`token` is for code that runs on a server, for tests and for client-only apps: with no server, an app cannot keep a token secret.

## Events

### `onUpdate(update: UpdateData<QueryResult>)`

This function will be called every time the channel sends an updated query result. The `updateData` argument has the following properties:

| prop     | type   | description                  |
| -------- | ------ | ---------------------------- |
| response | Object | The GraphQL updated response |

### `onStatusChange(status: ConnectionStatus)`

The `status` argument represents the state of the server-sent events connection. It can be one of the following:

- `connecting`: the subscription channel is trying to connect
- `connected`: the channel is open, we're receiving live updates
- `closed`: the channel is closed, until the next attempt to connect or, after a fatal error (i.e. an invalid query), permanently

### `onChannelError(errorData: ChannelErrorData)`

The `errorData` argument has the following properties:

| prop     | type    | description                                                        |
| -------- | ------- | ------------------------------------------------------------------ |
| code     | string  | The code of the error (i.e. `INVALID_QUERY`)                       |
| message  | string  | A human-friendly message explaining the error                      |
| fatal    | boolean | If true, the channel has been closed and will not reconnect        |
| response | Object  | The raw response returned by the endpoint, if available (optional) |

### `onError(error: MessageEvent)`

This function is called when connection errors occur (network errors, SSE errors).

The `error` argument is a standard [MessageEvent](https://developer.mozilla.org/en-US/docs/Web/API/MessageEvent). The actual error object is available in `error.data`.

### `onEvent(event: EventData)`

This function is called when other events occur.

The `event` argument has the following properties:

| prop       | type     | description                                     |
| ---------- | -------- | ----------------------------------------------- |
| status     | string   | The current connection status (see above)       |
| channelUrl | string   | The current channel URL                         |
| message    | string   | A human-friendly message explaining the event   |
| response   | Response | The HTTP response from the registration request |

## Return value

The function returns a `Promise<() => void>`. You can call the function to gracefully close the SSE channel.

## Keep the API token on your server

On a website, the API token stays on the server, for visitors and for editors in Draft Mode. The browser asks a route of your site for a channel, and the route calls `createChannel()` with the token. The browser then opens the URL of the channel, which contains no token.

For example, a route that uses the standard `Request` and `Response`:

```js
// The handler of /api/realtime-subscriptions
import {
  createChannel,
  RequestRefusedError,
  TooManyRequestsError,
} from "datocms-listen";
import { isDraftModeSession } from "./draft-mode";

export async function POST(request) {
  const body = await request.json().catch(() => null);

  if (typeof body?.query !== "string") {
    return new Response("Invalid request body", { status: 400 });
  }

  // The same check that your pages use, and never a value from the body
  const includeDrafts = await isDraftModeSession(request);

  try {
    const { url } = await createChannel(body.query, {
      variables: body.variables,
      token: process.env.DATOCMS_READONLY_API_TOKEN,
      includeDrafts,
    });

    return Response.json({ url });
  } catch (error) {
    if (
      error instanceof RequestRefusedError ||
      error instanceof TooManyRequestsError
    ) {
      // The browser tries again after a 429, and stops after another 4xx status
      const retryAfter = error.response.headers.get("Retry-After");

      return new Response(null, {
        status: error.response.status,
        headers: retryAfter ? { "Retry-After": retryAfter } : {},
      });
    }

    throw error;
  }
}
```

In the browser, set `channelCreationUrl` to this route:

```js
import { subscribeToQuery } from "datocms-listen";

const unsubscribe = await subscribeToQuery({
  channelCreationUrl: "/api/realtime-subscriptions",
  query: `{ allBlogPosts { title } }`,
  onUpdate: (update) => {
    console.log(update.response.data);
  },
});
```

Some points to know about the route:

- **The route sets the options.** The browser sends only the query and its variables. Give `createChannel()` the same options that your pages use, such as `environment`, `excludeInvalid` and `contentLink`. Make the same access checks too, such as a login: without them, the route gives the content to everyone.
- **Make a new channel for each request.** The browser must open the URL within 15 seconds, and it calls the route again each time it reconnects. Do not cache the response.
- **On another origin**, the CORS policy of the route must allow the `Content-Type` request header, and expose the `Retry-After` response header.

### `createChannel(query, options)`

It returns a `Promise<{ url: string }>`. The `query` argument is a string or a [`TypedDocumentNode`](https://github.com/dotansimha/graphql-typed-document-node).

It accepts the `token` (required, except with the `projectId` of a public project), `projectId`, `variables`, `includeDrafts`, `excludeInvalid`, `environment`, `contentLink`, `baseEditingUrl` and `baseUrl` options of `subscribeToQuery()`, and these options:

| prop               | type                                                                                | required | description                                                                                                             | default |
| ------------------ | ----------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------- | ------- |
| fetchFn            | a [fetch-like function](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API) | :x:      | The fetch function to use to perform the registration request                                                           | fetch   |
| requestInitOptions | `Partial<RequestInit>`                                                              | :x:      | Additional options for the fetch function, such as `signal` or `cache`. They cannot change the method, headers and body |         |

When the response does not give a channel URL, it rejects with one of these errors, which have the HTTP response in the `response` property:

- `RequestRefusedError`: the status is 3xx or 4xx, but not 429. For example, 401 when the token is missing
- `TooManyRequestsError`: the status is 429
- `ServerError`: the status is 5xx
- `InvalidResponseError`: the response is not JSON, or has no `url`

Other errors, such as a network failure, have no `response` property.

A token or a query that is not valid does not refuse the request: the channel opens, and `subscribeToQuery()` receives the error in `onChannelError`.

## Read a public project with no token

Anyone can read the published content of a public project. Give the ID of the project, and no `token`:

```js
const unsubscribe = await subscribeToQuery({
  projectId: "12345",
  query: `{ allBlogPosts { title } }`,
  onUpdate: (update) => {
    console.log(update.response.data);
  },
});
```

`includeDrafts` and `contentLink` need a `token`.

## Releasing (maintainers)

Every user-visible change needs a changeset: run `npx changeset` from the repo
root in the same PR, pick the bump level (`patch` is for bug fixes only, new API
surface is `minor`) and commit the file it writes under `.changeset/`. That is
where the changelog entry comes from, and it is where the bump level is decided
— not on release day. See [`.changeset/README.md`](.changeset/README.md).

To release, from an up-to-date, clean `main`, run `npm run release`. It
builds and tests, applies the pending changesets — bumping the version and
writing `CHANGELOG.md` — publishes to npm, and only then tags `vX.Y.Z`, pushes,
and creates a GitHub release whose notes come straight from that changelog
entry. An interrupted release is resumed by re-running it, never undone. Use
`npm run release:next` for a prerelease under the `next` dist-tag.

The script is
[`@datocms/release-toolchain`](https://github.com/datocms/release-toolchain),
shared with every other DatoCMS repository and pinned here by tag.

<!--datocms-autoinclude-footer start-->

---

# What is DatoCMS?

<a href="https://www.datocms.com/"><picture><source media="(prefers-color-scheme: dark)" srcset="https://www.datocms.com/brand/datocms-wordmark-white.svg"><img src="https://www.datocms.com/brand/datocms-wordmark-dark.svg" height="24" alt="DatoCMS"></picture></a>

[DatoCMS](https://www.datocms.com/) is a headless CMS for the modern web. Trusted by 25,000+ businesses, agencies, and individuals, it gives your team one place to manage content and ship it to any website, app, or device via API.

**New here?** [Get started](https://dashboard.datocms.com/signup) and read the [documentation](https://www.datocms.com/docs). Stuck? Ask the [community](https://community.datocms.com/). To see what’s new, read the [product updates](https://www.datocms.com/product-updates).

**Building with AI:** [agent skills](https://www.datocms.com/docs/agent-skills) turn coding assistants (Claude Code, Cursor) into expert DatoCMS developers, with full read and write access through the CLI. No local terminal? Use the [MCP server](https://www.datocms.com/docs/mcp-server).

**Talking to DatoCMS from code:**

- [Content Delivery API](https://www.datocms.com/docs/content-delivery-api) (CDA): the fast, read-only GraphQL API that your website or app uses to fetch published content.
- [Content Management API](https://www.datocms.com/docs/content-management-api) (CMA): the REST API that creates and updates content, models, and project settings, for scripts, migrations, and integrations.
- [CLI](https://www.datocms.com/docs/cli): the terminal tool for schema migrations, and for imports from Contentful and WordPress.

**Framework guides:** recipes that go from start to end for fetching content, rendering Structured Text, optimizing images and video, handling SEO, and setting up live preview with visual editing in [Next.js](https://www.datocms.com/docs/next-js), [Nuxt](https://www.datocms.com/docs/nuxt), [Svelte](https://www.datocms.com/docs/svelte), and [Astro](https://www.datocms.com/docs/astro).

**Want a head start?** Browse our [starter projects](https://www.datocms.com/starters): sites that are ready to deploy, for the popular frameworks.

<!--datocms-autoinclude-footer end-->
