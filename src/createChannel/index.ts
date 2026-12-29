import type { BuildRequestInitOptions } from '@datocms/cda-client';
import type { TypedDocumentNode } from '../TypedDocumentNode.js';
import { DEFAULT_BASE_URL, registerChannel } from '../registerChannel.js';
import {
  type ProjectIdHeaderOptions,
  type TokenHeaderOptions,
  buildRegistrationRequestInit,
} from '../registrationRequest.js';

export type CreateChannelOptions<QueryVariables = unknown> = (
  | TokenHeaderOptions
  | ProjectIdHeaderOptions
) &
  Pick<
    BuildRequestInitOptions<QueryVariables>,
    'variables' | 'requestInitOptions'
  > & {
    /** The base URL to use to perform the registration request (defaults to `https://graphql-listen.datocms.com`) */
    baseUrl?: string;
    /** A fetch function to be used instead of the default `fetch` */
    fetchFn?: typeof fetch;
  };

export type Channel = {
  /** The URL to open with an `EventSource`. It contains no API token */
  url: string;
};

/**
 * Registers a query with the Real-time Updates API, and returns the URL of the
 * channel that sends its results.
 *
 * Call it on your server to keep the API token there. Then send the URL to the
 * browser: `subscribeToQuery` calls a route of your server that does this when you
 * set its `channelCreationUrl` option. Open the URL within 15 seconds.
 *
 * It sends one request, and does not retry. When the response has no channel
 * URL, it throws a `RequestRefusedError`, a `TooManyRequestsError`, a
 * `ServerError` or an `InvalidResponseError`. Other errors, such as a network
 * failure, have no `response`.
 */
export async function createChannel<
  QueryResult = unknown,
  QueryVariables = unknown,
>(
  /** The GraphQL query to subscribe, or a TypedDocumentNode */
  query: string | TypedDocumentNode<QueryResult, QueryVariables>,
  /** The API token or the project ID, the variables and the other options of the request */
  options: CreateChannelOptions<QueryVariables>,
): Promise<Channel> {
  if (!options.token && !options.projectId) {
    throw new Error(
      'The `token` option is required. To read a public project with no token, set `projectId`.',
    );
  }

  const fetchFn =
    options.fetchFn || (typeof fetch === 'undefined' ? undefined : fetch);

  if (!fetchFn) {
    throw new Error(
      'fetch() is not available: either polyfill it globally, or provide it as fetchFn option.',
    );
  }

  const { url } = await registerChannel(
    options.baseUrl || DEFAULT_BASE_URL,
    buildRegistrationRequestInit(query, options),
    fetchFn,
  );

  return { url };
}
