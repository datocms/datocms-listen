import { print } from '@0no-co/graphql.web';
import {
  type BuildRequestHeadersOptions,
  buildRequestInit,
} from '@datocms/cda-client';
import type { TypedDocumentNode } from '../TypedDocumentNode';
import { RequestRefusedError } from '../errors';
import { DEFAULT_BASE_URL, registerChannel } from '../registerChannel';

export type UpdateData<QueryResult> = {
  /** The raw GraphQL response */
  response: {
    /** GraphQL response `data` property */
    data: QueryResult;
  };
};

export type ChannelErrorData = {
  /** The code of the error (ie. `INVALID_QUERY`) */
  code: string;
  /** An human friendly message explaining the error */
  message: string;
  /** If the error is not fatal (ie. the query is invalid), the query will be retried after some time */
  fatal: boolean;
  /** The raw error response, if available */
  response?: any;
};

export type ConnectionStatus = 'connecting' | 'connected' | 'closed';

export type EventData = {
  /** The current status of the connection **/
  status: ConnectionStatus;
  /** The current channelUrl **/
  channelUrl: string;
  /** An event description **/
  message: string;
  /** Complete HTTP response */
  response: Response;
};

/**
 * Removes keys from each member of a union type.
 *
 * The `Omit` of TypeScript merges the members of a union into one object type,
 * and the result does not require a `token` or a `channelCreationUrl`. Use this
 * type to make the options of a function that wraps `subscribeToQuery`.
 */
export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

/**
 * The options of a subscription that sends the API token to the Real-time
 * Updates API.
 */
export type TokenOptions = BuildRequestHeadersOptions & {
  /** The base URL to use to perform the query (defaults to `https://graphql-listen.datocms.com`) */
  baseUrl?: string;
  channelCreationUrl?: never;
};

/**
 * The options of a subscription that asks a route of your server for a channel.
 *
 * The route has the API token and sets the options of the request. Thus this
 * type refuses them.
 */
export type ChannelCreationUrlOptions = {
  /**
   * The URL of a route of your server that calls `createChannel()` and returns
   * its result as JSON. In a browser, it can be a relative URL.
   */
  channelCreationUrl: string;
  baseUrl?: never;
} & { [Key in keyof BuildRequestHeadersOptions]?: never };

export type Options<QueryResult, QueryVariables> = (
  | TokenOptions
  | ChannelCreationUrlOptions
) & {
  /** The GraphQL query to subscribe, or a TypedDocumentNode */
  query: string | TypedDocumentNode<QueryResult, QueryVariables>;
  /** GraphQL variables for the query */
  variables?: QueryVariables;
  /** In case of network errors, the period to wait to reconnect */
  reconnectionPeriod?: number;
  /** The fetch function to use to perform the registration query */
  fetcher?: (input: RequestInfo, init?: RequestInit) => Promise<Response>;
  /** The EventSource class to use to open up the SSE connection */
  eventSourceClass?: {
    new (
      url: string,
      eventSourceInitDict?: EventSourceInit | undefined,
    ): EventSource;
    prototype: EventSource;
    readonly CLOSED: number;
    readonly CONNECTING: number;
    readonly OPEN: number;
  };
  /** Callback function to call on status change */
  onStatusChange?: (status: ConnectionStatus) => void;
  /** Callback function to call on query result updates */
  onUpdate: (updateData: UpdateData<QueryResult>) => void;
  /** Callback function to call on channel errors */
  onChannelError?: (errorData: ChannelErrorData) => void;
  /** Callback function to call on other errors */
  onError?: (errorData: MessageEvent) => void;
  /** Callback function to call on events during the connection lifecycle */
  onEvent?: (eventData: EventData) => void;
};

export type UnsubscribeFn = () => void;

class MessageEventMock<T> {
  type: string;
  data: T;

  constructor(type: string, options: { data: T }) {
    this.type = type;
    this.data = options?.data;
  }
}

const MessageEventClass: typeof MessageEvent =
  typeof MessageEvent !== 'undefined'
    ? MessageEvent
    : (MessageEventMock as any);

/**
 * Builds the request to a route of your server.
 *
 * The request needs the `Content-Type` header: without it, a browser sends
 * `text/plain`, and some server frameworks refuse the request or do not parse
 * its body.
 */
function buildChannelCreationRequestInit<QueryResult, QueryVariables>(
  query: string | TypedDocumentNode<QueryResult, QueryVariables>,
  variables: QueryVariables | undefined,
): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: typeof query === 'string' ? query : print(query),
      variables,
    }),
  };
}

/** Returns the error of options that do not select exactly one mode. */
function validateMode(
  token: string | undefined,
  channelCreationUrl: string | undefined,
): Error | undefined {
  if (token && channelCreationUrl) {
    return new Error(
      'The `token` and `channelCreationUrl` options exclude each other. To keep the token on your server, give only `channelCreationUrl`.',
    );
  }

  if (!token && !channelCreationUrl) {
    return new Error(
      'The `token` option is required. To keep the token on your server, set the `channelCreationUrl` option to a route of your server that calls `createChannel()`.',
    );
  }

  return undefined;
}

export async function subscribeToQuery<
  QueryResult = unknown,
  QueryVariables = unknown,
>(options: Options<QueryResult, QueryVariables>): Promise<UnsubscribeFn> {
  const {
    query,
    variables,
    fetcher: customFetcher,
    eventSourceClass: customEventSourceClass,
    onStatusChange,
    onUpdate,
    onChannelError,
    onError,
    onEvent,
    reconnectionPeriod: customReconnectionPeriod,
    baseUrl: customBaseUrl,
    channelCreationUrl,
    ...headerOptions
  } = options;

  const fetcher = customFetcher || window.fetch;
  const EventSourceClass = customEventSourceClass || window.EventSource;
  const reconnectionPeriod = Math.min(customReconnectionPeriod || 1000, 20000);
  const baseUrl = customBaseUrl || DEFAULT_BASE_URL;

  const notifyError = (error: unknown) => {
    if (onError) {
      onError(new MessageEventClass('FetchError', { data: error }));
    }
  };

  // The types refuse these options. This check is for callers that do not use
  // the types. It comes before the registration request, because a new attempt
  // cannot correct this error.
  const modeError = validateMode(headerOptions.token, channelCreationUrl);

  if (modeError) {
    notifyError(modeError);
    throw modeError;
  }

  const waitAndReconnect = async () => {
    await new Promise((resolve) => setTimeout(resolve, reconnectionPeriod));
    return subscribeToQuery({
      ...options,
      reconnectionPeriod:
        reconnectionPeriod * 2.0 * (1.0 + (Math.random() * 0.2 - 0.1)),
    });
  };

  let channelUrl: string;

  if (onStatusChange) {
    onStatusChange('connecting');
  }

  try {
    const registration = channelCreationUrl
      ? await registerChannel(
          channelCreationUrl,
          buildChannelCreationRequestInit(query, variables),
          fetcher,
        )
      : await registerChannel(
          baseUrl,
          buildRequestInit(query, {
            ...(headerOptions as BuildRequestHeadersOptions),
            variables,
          }),
          fetcher,
        );

    channelUrl = registration.url;
    if (onEvent) {
      onEvent({
        status: 'connecting',
        channelUrl,
        message: 'Received channel URL',
        response: registration.response,
      });
    }
  } catch (e) {
    notifyError(e);

    if (e instanceof RequestRefusedError) {
      throw e;
    }

    if (onStatusChange) {
      onStatusChange('closed');
    }

    return waitAndReconnect();
  }

  return new Promise((resolve) => {
    const eventSource = new EventSourceClass(channelUrl);
    let stopReconnecting = false;

    const unsubscribe = () => {
      if (eventSource.readyState !== 2) {
        stopReconnecting = true;
        eventSource.close();
      }
    };

    eventSource.addEventListener('open', () => {
      if (onStatusChange) {
        onStatusChange('connected');
      }
      resolve(unsubscribe);
    });

    const statusCheck = setInterval(() => {
      if (eventSource.readyState === 2) {
        clearInterval(statusCheck);

        if (onStatusChange) {
          onStatusChange('closed');
        }

        if (!stopReconnecting) {
          // The caller has the `unsubscribe` function, and cannot catch an
          // error of this promise. The attempt that fails gives a refused
          // request to `onError`.
          waitAndReconnect().catch((error) => {
            if (!(error instanceof RequestRefusedError)) {
              throw error;
            }

            if (onStatusChange) {
              onStatusChange('closed');
            }
          });
        }
      }
    }, 300);

    eventSource.addEventListener('update', (event) => {
      const updateData = JSON.parse(
        (event as any).data,
      ) as UpdateData<QueryResult>;
      onUpdate(updateData);
    });

    eventSource.addEventListener('channelError', (event) => {
      const errorData = JSON.parse((event as any).data) as ChannelErrorData;

      if (errorData.fatal) {
        stopReconnecting = true;
      }

      if (onChannelError) {
        onChannelError(errorData);
      }

      eventSource.close();
    });

    eventSource.addEventListener('onerror', (event) => {
      const messageEvent = event as MessageEvent;
      if (onError) {
        onError(messageEvent);
      }

      eventSource.close();
    });
  });
}
