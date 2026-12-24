import { print } from '@0no-co/graphql.web';
import type { TypedDocumentNode } from '../TypedDocumentNode.js';
import {
  InvalidResponseError,
  RequestRefusedError,
  TooManyRequestsError,
} from '../errors.js';
import { DEFAULT_BASE_URL, registerChannel } from '../registerChannel.js';
import {
  type ProjectIdHeaderOptions,
  type TokenHeaderOptions,
  buildRegistrationRequestInit,
} from '../registrationRequest.js';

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
 * and the result does not require a `channelCreationUrl`, a `token` or a
 * `projectId`. Use this type to make the options of a function that wraps
 * `subscribeToQuery`.
 */
export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

type DirectRequestOptions = {
  /** The base URL to use to perform the query (defaults to `https://graphql-listen.datocms.com`) */
  baseUrl?: string;
  channelCreationUrl?: never;
};

/**
 * The options of a subscription that sends the API token to the Real-time
 * Updates API.
 */
export type TokenOptions = TokenHeaderOptions & DirectRequestOptions;

/**
 * The options of a subscription that reads the published content of a public
 * project, with no API token.
 */
export type ProjectIdOptions = ProjectIdHeaderOptions & DirectRequestOptions;

/**
 * The options of a subscription that asks a route of your server for a channel.
 *
 * The route chooses the project and sets the options of the request. Thus this
 * type refuses them.
 */
export type ChannelCreationUrlOptions = {
  /**
   * The URL of a route of your server that calls `createChannel()` and returns
   * its result as JSON. In a browser, it can be a relative URL.
   */
  channelCreationUrl: string;
  baseUrl?: never;
} & { [Key in keyof TokenHeaderOptions]?: never };

export type Options<QueryResult, QueryVariables> = (
  | TokenOptions
  | ProjectIdOptions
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

/**
 * Returns the error of options that do not say how to get a channel: from a
 * route of your server, or from DatoCMS with a token or a project ID.
 */
function validateMode(
  token: string | undefined,
  projectId: string | undefined,
  channelCreationUrl: string | undefined,
): Error | undefined {
  if (channelCreationUrl && (token || projectId)) {
    return new Error(
      'The `channelCreationUrl` option excludes `token` and `projectId`: the route of your server chooses the project. Give only `channelCreationUrl`.',
    );
  }

  if (!channelCreationUrl && !token && !projectId) {
    return new Error(
      'One of the `channelCreationUrl`, `token` and `projectId` options is required. To keep the token on your server, set `channelCreationUrl` to a route of your server that calls `createChannel()`. To read a public project with no token, set `projectId`.',
    );
  }

  return undefined;
}

/** The longest wait between two attempts, without a `Retry-After` header. */
const MAX_RECONNECTION_PERIOD = 20_000;

/** The longest wait that a `Retry-After` header can request. */
const MAX_RETRY_AFTER = 60_000;

/**
 * Tells if the subscription stops after the error.
 *
 * Before a channel opens, a response with no channel URL is a mistake in the
 * route or in its URL. After that, the route is known to work, and such a
 * response is temporary: for example, the error page of a CDN.
 */
function isFinal(error: unknown, subscription: Subscription): boolean {
  return (
    error instanceof RequestRefusedError ||
    (error instanceof InvalidResponseError && !subscription.opened)
  );
}

/**
 * Returns the milliseconds that the server asks to wait, or 0.
 *
 * It reads only a `Retry-After` header in seconds, and not one with a date.
 */
function retryAfter(error: unknown): number {
  if (!(error instanceof TooManyRequestsError)) {
    return 0;
  }

  const seconds = Number(error.response.headers.get('Retry-After'));

  return seconds > 0 ? Math.min(seconds * 1000, MAX_RETRY_AFTER) : 0;
}

/** The state that all the attempts of one subscription share. */
type Subscription = {
  /** False after the caller stops the subscription */
  active: boolean;
  /** True after a channel of any attempt opens */
  opened: boolean;
  /** Closes the open channel, or cancels the reconnection that waits */
  release: () => void;
  /** The wait before the next attempt, in milliseconds */
  nextPeriod: number;
};

export async function subscribeToQuery<
  QueryResult = unknown,
  QueryVariables = unknown,
>(options: Options<QueryResult, QueryVariables>): Promise<UnsubscribeFn> {
  const { onStatusChange, onUpdate, onChannelError, onError, onEvent } =
    options;
  const initialPeriod = Math.min(
    options.reconnectionPeriod || 1000,
    MAX_RECONNECTION_PERIOD,
  );
  const subscription: Subscription = {
    active: true,
    opened: false,
    release: () => {},
    nextPeriod: initialPeriod,
  };
  let status: ConnectionStatus | undefined;

  const whileActive =
    <T>(callback: ((data: T) => void) | undefined) =>
    (data: T) => {
      if (subscription.active && callback) {
        callback(data);
      }
    };

  await connect(
    {
      ...options,
      onStatusChange: whileActive((newStatus: ConnectionStatus) => {
        status = newStatus;
        if (newStatus === 'connected') {
          subscription.opened = true;
          subscription.nextPeriod = initialPeriod;
        }
        if (onStatusChange) {
          onStatusChange(newStatus);
        }
      }),
      onUpdate: whileActive(onUpdate),
      onChannelError: whileActive(onChannelError),
      onError: whileActive(onError),
      onEvent: whileActive(onEvent),
    },
    subscription,
  );

  return () => {
    if (!subscription.active) {
      return;
    }

    subscription.active = false;
    subscription.release();

    if (status !== 'closed' && onStatusChange) {
      onStatusChange('closed');
    }
  };
}

/**
 * Asks for a channel and opens it.
 *
 * It makes a new attempt when the request fails or when the channel closes,
 * until the subscription stops. The promise resolves when a channel of any
 * attempt opens. It rejects when an attempt has a final error before that.
 */
async function connect<QueryResult, QueryVariables>(
  options: Options<QueryResult, QueryVariables>,
  subscription: Subscription,
): Promise<void> {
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
    reconnectionPeriod: _reconnectionPeriod,
    baseUrl: customBaseUrl,
    channelCreationUrl,
    ...headerOptions
  } = options;

  const fetcher = customFetcher || window.fetch;
  const EventSourceClass = customEventSourceClass || window.EventSource;
  const periodBeforeOpen = subscription.nextPeriod;
  const baseUrl = customBaseUrl || DEFAULT_BASE_URL;

  const notifyError = (error: unknown) => {
    if (onError) {
      onError(new MessageEventClass('FetchError', { data: error }));
    }
  };

  // The types refuse these options. This check is for callers that do not use
  // the types. It comes before the registration request, because a new attempt
  // cannot correct this error.
  const modeError = validateMode(
    headerOptions.token,
    headerOptions.projectId,
    channelCreationUrl,
  );

  if (modeError) {
    notifyError(modeError);
    throw modeError;
  }

  const waitAndReconnect = async (minimumWait = 0) => {
    // A callback can stop the subscription before the wait starts.
    if (!subscription.active) {
      return;
    }

    const period = subscription.nextPeriod;
    subscription.nextPeriod = Math.min(
      period * 2.0 * (1.0 + (Math.random() * 0.2 - 0.1)),
      MAX_RECONNECTION_PERIOD,
    );

    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, Math.max(period, minimumWait));
      subscription.release = () => {
        clearTimeout(timer);
        resolve();
      };
    });

    if (!subscription.active) {
      return;
    }

    return connect(options, subscription);
  };

  let channelUrl: string;

  if (onStatusChange) {
    onStatusChange('connecting');
  }

  // The callback can stop the subscription.
  if (!subscription.active) {
    return;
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
          buildRegistrationRequestInit(query, {
            ...(headerOptions as TokenHeaderOptions | ProjectIdHeaderOptions),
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
    if (!subscription.active) {
      return;
    }

    notifyError(e);

    if (onStatusChange) {
      onStatusChange('closed');
    }

    if (isFinal(e, subscription)) {
      throw e;
    }

    return waitAndReconnect(retryAfter(e));
  }

  if (!subscription.active) {
    return;
  }

  return new Promise((resolve, reject) => {
    const eventSource = new EventSourceClass(channelUrl);
    let opened = false;
    let stopReconnecting = false;

    eventSource.addEventListener('open', () => {
      opened = true;
      if (onStatusChange) {
        onStatusChange('connected');
      }
      resolve();
    });

    const statusCheck = setInterval(() => {
      if (eventSource.readyState === 2) {
        clearInterval(statusCheck);

        if (onStatusChange) {
          onStatusChange('closed');
        }

        if (!stopReconnecting) {
          waitAndReconnect().then(resolve, (error) => {
            // The promise is pending until a channel opens. Thus the caller
            // can catch this error.
            if (!opened) {
              reject(error);
              return;
            }

            // The promise is resolved, and the caller cannot catch an error of
            // a later attempt. The attempt that fails gives a final error to
            // `onError`.
            if (!isFinal(error, subscription)) {
              throw error;
            }
          });
        }
      }
    }, 300);

    subscription.release = () => {
      clearInterval(statusCheck);
      eventSource.close();
    };

    eventSource.addEventListener('update', (event) => {
      const updateData = JSON.parse(
        (event as any).data,
      ) as UpdateData<QueryResult>;
      onUpdate(updateData);
    });

    eventSource.addEventListener('channelError', (event) => {
      const errorData = JSON.parse((event as any).data) as ChannelErrorData;

      // The error can occur each time that the channel opens. Thus the wait
      // continues to increase, as if the channel did not open.
      subscription.nextPeriod = periodBeforeOpen;

      if (errorData.fatal) {
        stopReconnecting = true;
      }

      if (onChannelError) {
        onChannelError(errorData);
      }

      eventSource.close();
    });

    // The browser also sends this event when it connects again by itself. Then
    // `readyState` is not 2, and the channel continues.
    eventSource.addEventListener('error', () => {
      if (eventSource.readyState === 2) {
        notifyError(new Error('The connection to the channel failed'));
      }
    });
  });
}
