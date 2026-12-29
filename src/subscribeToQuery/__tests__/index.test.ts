import { parse } from '@0no-co/graphql.web';
import type { TypedDocumentNode } from '@graphql-typed-document-node/core';
import pDefer from 'p-defer';
import { RequestRefusedError, ServerError } from '../../errors.js';
import {
  type ChannelErrorData,
  type DistributiveOmit,
  type EventData,
  type Options,
  subscribeToQuery,
} from '../index.js';

type FakeFetchOptions = {
  /** The number of 500 errors to generate, default: 1 **/
  serverErrors?: number;
};

const makeFakeFetch = ({ serverErrors = 1 }: FakeFetchOptions = {}) => {
  let times = 0;

  const fetcher = async () => {
    if (times < serverErrors) {
      times += 1;

      return {
        status: 500,
        statusText: 'Server error',
        headers: {
          get: () => 'application/json',
        },
        json: async () => ({ url: 'foo' }),
      };
    }

    return {
      status: 200,
      statusText: 'OK',
      headers: {
        get: () => 'application/json',
      },
      json: async () => ({ url: 'bar' }),
    };
  };

  return fetcher as any as Options<any, any>['fetcher'];
};

type CallbackFn = (param: any) => void;

type Stream = {
  listeners: Record<string, Array<CallbackFn>>;
};

let streams: Array<Stream> = [];

class MyEventSource {
  stream: Stream;

  constructor() {
    this.stream = { listeners: {} };
    streams.push(this.stream);
  }

  addEventListener(event: string, cb: CallbackFn) {
    this.stream.listeners[event] = [
      ...(this.stream.listeners[event] || []),
      cb,
    ];
  }

  close() {}
}

const MockEventSource = MyEventSource as any as Options<
  any,
  any
>['eventSourceClass'];

describe('subscribeToQuery', () => {
  beforeEach(() => {
    streams = [];
  });

  it('returns an unsubscribe function', async () => {
    const fetcher = makeFakeFetch();

    const unsubscribePromise = subscribeToQuery({
      query: '{ allBlogPosts(first: 1) { title } }',
      token: 'XXX',
      includeDrafts: true,
      environment: 'foobar',
      reconnectionPeriod: 10,
      fetcher,
      eventSourceClass: MockEventSource,
      onUpdate: (data) => {},
    });

    setTimeout(() => {
      if (streams[0].listeners.open) {
        streams[0].listeners.open.forEach((cb) => cb(true));
      }
    }, 100);

    const unsubscribe = await unsubscribePromise;

    expect(unsubscribe).toBeTruthy();
  });

  it('handles channelError fatal events', async () => {
    const fetcher = makeFakeFetch();
    const onChannelErrorDefer = pDefer<ChannelErrorData>();

    const unsubscribePromise = subscribeToQuery({
      query: '{ allBlogPosts(first: 1) { title } }',
      token: 'XXX',
      includeDrafts: true,
      environment: 'foobar',
      reconnectionPeriod: 10,
      fetcher,
      eventSourceClass: MockEventSource,
      onUpdate: (data) => {},
      onChannelError: (error) => {
        onChannelErrorDefer.resolve(error);
      },
    });

    setTimeout(() => {
      if (streams[0].listeners.open) {
        streams[0].listeners.open.forEach((cb) => cb(true));
      }
    }, 100);

    setTimeout(() => {
      if (streams[0].listeners.channelError) {
        const error = {
          data: JSON.stringify({
            fatal: true,
          }),
        };
        streams[0].listeners.channelError.forEach((cb) => cb(error));
      }
    }, 200);

    const error = await onChannelErrorDefer.promise;
    expect(error.fatal).toEqual(true);

    await (await unsubscribePromise)();
  });

  it('handles update events', async () => {
    const fetcher = makeFakeFetch();
    const onUpdateEventDefer = pDefer<boolean>();

    const unsubscribePromise = subscribeToQuery({
      query: '{ allBlogPosts(first: 1) { title } }',
      token: 'XXX',
      includeDrafts: true,
      environment: 'foobar',
      reconnectionPeriod: 10,
      fetcher,
      eventSourceClass: MockEventSource,
      onUpdate: (data) => {
        onUpdateEventDefer.resolve(data as any as boolean);
      },
    });

    setTimeout(() => {
      if (streams[0].listeners.open) {
        streams[0].listeners.open.forEach((cb) => cb(true));
      }
    }, 100);

    setTimeout(() => {
      if (streams[0].listeners.update) {
        const error = {
          data: JSON.stringify(true),
        };
        streams[0].listeners.update.forEach((cb) => cb(error));
      }
    }, 200);

    const data = await onUpdateEventDefer.promise;
    expect(data).toEqual(true);

    await (await unsubscribePromise)();
  });

  it('handles TypedDocumentNode as query', async () => {
    const fetcher = makeFakeFetch();
    const onUpdateEventDefer = pDefer<boolean>();

    // generated via
    type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };

    type HomeQueryVariables = Exact<{ [key: string]: never }>;

    type HomeQuery = {
      __typename?: 'Query';
      allArticles: Array<{
        __typename?: 'ArticleRecord';
        id: string;
        title: string;
        _createdAt: string;
        _publishedAt?: string | null;
      }>;
    };

    const HomeDocument = {
      kind: 'Document',
      definitions: [
        {
          kind: 'OperationDefinition',
          operation: 'query',
          name: { kind: 'Name', value: 'Home' },
          selectionSet: {
            kind: 'SelectionSet',
            selections: [
              {
                kind: 'Field',
                name: { kind: 'Name', value: 'allArticles' },
                selectionSet: {
                  kind: 'SelectionSet',
                  selections: [
                    { kind: 'Field', name: { kind: 'Name', value: 'id' } },
                    { kind: 'Field', name: { kind: 'Name', value: 'title' } },
                    {
                      kind: 'Field',
                      name: { kind: 'Name', value: '_createdAt' },
                    },
                    {
                      kind: 'Field',
                      name: { kind: 'Name', value: '_publishedAt' },
                    },
                  ],
                },
              },
            ],
          },
        },
      ],
    } as unknown as TypedDocumentNode<HomeQuery, HomeQueryVariables>;

    const unsubscribePromise = subscribeToQuery({
      query: HomeDocument,
      token: 'XXX',
      includeDrafts: true,
      environment: 'foobar',
      reconnectionPeriod: 10,
      fetcher,
      eventSourceClass: MockEventSource,
      onUpdate: (data) => {
        onUpdateEventDefer.resolve(data as any as boolean);
      },
    });

    setTimeout(() => {
      if (streams[0].listeners.open) {
        streams[0].listeners.open.forEach((cb) => cb(true));
      }
    }, 100);

    setTimeout(() => {
      if (streams[0].listeners.update) {
        const error = {
          data: JSON.stringify(true),
        };
        streams[0].listeners.update.forEach((cb) => cb(error));
      }
    }, 200);

    const data = await onUpdateEventDefer.promise;
    expect(data).toEqual(true);

    await (await unsubscribePromise)();
  });

  it('notifies events', async () => {
    const fetcher = makeFakeFetch();
    const onEventDefer = pDefer<EventData>();

    const unsubscribePromise = subscribeToQuery({
      query: '{ allBlogPosts(first: 1) { title } }',
      token: 'XXX',
      includeDrafts: true,
      environment: 'foobar',
      reconnectionPeriod: 10,
      fetcher,
      eventSourceClass: MockEventSource,
      onUpdate: (data) => {},
      onEvent: (event) => {
        onEventDefer.resolve(event);
      },
    });

    const event = await onEventDefer.promise;
    expect(event.channelUrl).toEqual('bar');
  });

  it('notifies errors', async () => {
    const fetcher = makeFakeFetch({ serverErrors: 0 });
    const onErrorDefer = pDefer<MessageEvent>();

    const unsubscribePromise = subscribeToQuery({
      query: '{ allBlogPosts(first: 1) { title } }',
      token: 'XXX',
      includeDrafts: true,
      environment: 'foobar',
      reconnectionPeriod: 10,
      fetcher,
      eventSourceClass: MockEventSource,
      onUpdate: (data) => {},
      onError: (error) => {
        onErrorDefer.resolve(error);
      },
    });

    setTimeout(() => {
      if (streams[0].listeners.open) {
        streams[0].listeners.open.forEach((cb) => cb(true));
      }
    }, 100);

    setTimeout(() => {
      const data = JSON.stringify({
        message: 'Not Found',
      });
      const error = new MessageEvent('FetchError', { data });
      streams[0].listeners.onerror.forEach((cb) => cb(error));
    }, 200);

    const error = await onErrorDefer.promise;
    console.log('error:', error);
    const data = JSON.parse(error.data);
    expect(data.message).toEqual('Not Found');

    await (await unsubscribePromise)();
  });

  describe('the registration request', () => {
    const query = '{ allBlogPosts(first: 1) { title } }';
    const channelCreationUrl = '/api/realtime-subscriptions';

    const makeFetcher = (contentType = 'application/json') =>
      jest.fn(
        async (_input: RequestInfo, _init?: RequestInit) =>
          new Response(JSON.stringify({ url: 'bar' }), {
            headers: { 'Content-Type': contentType },
          }),
      );

    /** Starts a subscription, and waits for the URL of the channel. */
    const register = (
      options: DistributiveOmit<Options<unknown, unknown>, 'onUpdate'>,
    ) =>
      new Promise<EventData>((resolve, reject) => {
        subscribeToQuery({
          reconnectionPeriod: 10,
          eventSourceClass: MockEventSource,
          onUpdate: () => {},
          onEvent: resolve,
          onError: (event) => reject(event.data),
          ...options,
        }).catch(reject);
      });

    it('with a token: goes to DatoCMS with the token', async () => {
      const fetcher = makeFetcher();

      await register({
        query,
        variables: { foo: 'bar' },
        token: 'XXX',
        includeDrafts: true,
        fetcher,
      });

      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(fetcher).toHaveBeenCalledWith(
        'https://graphql-listen.datocms.com',
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            Authorization: 'Bearer XXX',
            'X-Include-Drafts': 'true',
          },
          body: JSON.stringify({ query, variables: { foo: 'bar' } }),
        },
      );
    });

    it('with a token and a base URL: sends the token to the base URL', async () => {
      const fetcher = makeFetcher();
      const baseUrl = 'https://listen.example.com';

      await register({ query, token: 'XXX', baseUrl, fetcher });

      const [url, init] = fetcher.mock.calls[0];
      expect(url).toBe(baseUrl);
      expect(init?.headers).toHaveProperty('Authorization', 'Bearer XXX');
    });

    it('with a channel creation URL: sends only the query and the variables', async () => {
      const fetcher = makeFetcher();

      const event = await register({
        query,
        variables: { foo: 'bar' },
        channelCreationUrl,
        fetcher,
      });

      expect(event.channelUrl).toBe('bar');
      expect(fetcher).toHaveBeenCalledTimes(1);
      const [url, init] = fetcher.mock.calls[0];
      expect(url).toBe(channelCreationUrl);
      expect(init).toStrictEqual({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { foo: 'bar' } }),
      });
    });

    it('with a channel creation URL: sends a TypedDocumentNode as a string', async () => {
      const fetcher = makeFetcher();

      await register({
        query: parse('query Posts { allBlogPosts { title } }'),
        channelCreationUrl,
        fetcher,
      });

      const body = JSON.parse(fetcher.mock.calls[0][1]?.body as string);
      expect(body.query).toContain('query Posts');
    });

    // The types refuse the header options. For callers that do not use the
    // types, the client does not send them.
    it('with a channel creation URL: does not send the header options', async () => {
      const fetcher = makeFetcher();

      await register({
        query,
        channelCreationUrl,
        includeDrafts: true,
        environment: 'foobar',
        fetcher,
      } as unknown as Options<unknown, unknown>);

      expect(fetcher.mock.calls[0][1]?.headers).toStrictEqual({
        'Content-Type': 'application/json',
      });
    });

    it('with a channel creation URL: calls the route again after an error', async () => {
      const fetcher = jest.fn(
        makeFakeFetch({ serverErrors: 1 }) as NonNullable<
          Options<unknown, unknown>['fetcher']
        >,
      );

      await register({
        query,
        channelCreationUrl,
        fetcher,
        onError: () => {},
      });

      expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
        channelCreationUrl,
        channelCreationUrl,
      ]);
    });

    it.each([
      ['no token', {}, 'The `token` option is required'],
      [
        'a base URL and no token',
        { baseUrl: 'https://listen.example.com' },
        'The `token` option is required',
      ],
      [
        'a token and a channel creation URL',
        { token: 'XXX', channelCreationUrl },
        'exclude each other',
      ],
    ])(
      'with %s: rejects, and sends no request',
      async (_description, modeOptions, message) => {
        const fetcher = makeFetcher();
        const onError = jest.fn();
        const onStatusChange = jest.fn();

        const error = await subscribeToQuery({
          ...modeOptions,
          query,
          fetcher,
          eventSourceClass: MockEventSource,
          onUpdate: () => {},
          onError,
          onStatusChange,
          // The types refuse these options.
        } as unknown as Options<unknown, unknown>).catch((e) => e);

        expect(error.message).toMatch(message);
        expect(onError).toHaveBeenCalledTimes(1);
        expect(onError.mock.calls[0][0].data).toBe(error);
        expect(onStatusChange).not.toHaveBeenCalled();
        expect(fetcher).not.toHaveBeenCalled();
      },
    );

    it('accepts a JSON response with a charset', async () => {
      const fetcher = makeFetcher('application/json; charset=utf-8');

      const event = await register({ query, token: 'XXX', fetcher });

      expect(event.channelUrl).toBe('bar');
    });
  });
});

/** An EventSource that opens at once, and that a test can close. */
class ClosableEventSource {
  static instances: ClosableEventSource[] = [];
  /** The number of the next instances that close before they open. */
  static failures = 0;

  readyState = 0;
  listeners: Record<string, CallbackFn> = {};

  constructor() {
    ClosableEventSource.instances.push(this);

    if (ClosableEventSource.failures > 0) {
      ClosableEventSource.failures -= 1;
      this.readyState = 2;
    }

    setTimeout(() => {
      if (this.readyState === 0) {
        this.readyState = 1;
        this.listeners.open(true);
      }
    }, 0);
  }

  addEventListener(event: string, cb: CallbackFn) {
    this.listeners[event] = cb;
  }

  close() {
    this.readyState = 2;
  }
}

const channel = () =>
  new Response(JSON.stringify({ url: 'bar' }), {
    headers: { 'Content-Type': 'application/json' },
  });

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('the reconnection after the channel closes', () => {
  const query = '{ allBlogPosts(first: 1) { title } }';

  /**
   * Opens a channel, closes it, and gives the next responses to the attempts
   * that follow.
   */
  const reconnect = async (nextResponses: Array<() => Response>) => {
    ClosableEventSource.instances = [];
    const responses = [channel, ...nextResponses];
    const statuses: string[] = [];
    const errors: unknown[] = [];
    const unhandledRejections: unknown[] = [];
    const onUnhandledRejection = (error: unknown) => {
      unhandledRejections.push(error);
    };
    const fetcher = jest.fn(async () => {
      const next = responses.shift();
      if (!next) {
        throw new Error('Unexpected request');
      }
      return next();
    });

    process.on('unhandledRejection', onUnhandledRejection);

    try {
      await subscribeToQuery({
        query,
        channelCreationUrl: '/api/realtime-subscriptions',
        reconnectionPeriod: 10,
        fetcher,
        eventSourceClass: ClosableEventSource as unknown as Options<
          unknown,
          unknown
        >['eventSourceClass'],
        onUpdate: () => {},
        onStatusChange: (status) => statuses.push(status),
        onError: (event) => errors.push(event.data),
      });

      ClosableEventSource.instances[0].close();
      await wait(700);
    } finally {
      process.off('unhandledRejection', onUnhandledRejection);
    }

    return { statuses, errors, unhandledRejections, fetcher };
  };

  it('stops on a refused request, and reports it once', async () => {
    const { statuses, errors, unhandledRejections, fetcher } = await reconnect([
      () => new Response('{}', { status: 401 }),
    ]);

    expect(unhandledRejections).toEqual([]);
    expect(errors).toEqual([expect.any(RequestRefusedError)]);
    expect(statuses).toEqual([
      'connecting',
      'connected',
      'closed',
      'connecting',
      'closed',
    ]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('tries again on a server error and on a network error', async () => {
    const { statuses, errors, unhandledRejections, fetcher } = await reconnect([
      () => new Response('{}', { status: 500 }),
      () => {
        throw new TypeError('Failed to fetch');
      },
      channel,
    ]);

    expect(unhandledRejections).toEqual([]);
    expect(errors).toEqual([expect.any(ServerError), expect.any(TypeError)]);
    expect(statuses.slice(-2)).toEqual(['connecting', 'connected']);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it('stops on a refused request that follows a server error', async () => {
    const { statuses, errors, unhandledRejections, fetcher } = await reconnect([
      () => new Response('{}', { status: 500 }),
      () => new Response('{}', { status: 403 }),
    ]);

    expect(unhandledRejections).toEqual([]);
    expect(errors).toEqual([
      expect.any(ServerError),
      expect.any(RequestRefusedError),
    ]);
    expect(statuses.slice(-2)).toEqual(['connecting', 'closed']);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});

describe('the unsubscribe function', () => {
  /** The library checks every 300 ms if the channel is closed. */
  const STATUS_CHECK = 400;

  const subscribe = async (
    fetcher: () => Promise<Response>,
    reconnectionPeriod = 10,
  ) => {
    ClosableEventSource.instances = [];
    const calls: string[] = [];
    const statuses: string[] = [];

    const unsubscribe = await subscribeToQuery({
      query: '{ allBlogPosts(first: 1) { title } }',
      token: 'XXX',
      reconnectionPeriod,
      fetcher,
      eventSourceClass: ClosableEventSource as unknown as Options<
        unknown,
        unknown
      >['eventSourceClass'],
      onUpdate: () => calls.push('onUpdate'),
      onStatusChange: (status) => {
        calls.push('onStatusChange');
        statuses.push(status);
      },
      onChannelError: () => calls.push('onChannelError'),
      onError: () => calls.push('onError'),
      onEvent: () => calls.push('onEvent'),
    });

    return { unsubscribe, calls, statuses };
  };

  it('closes the first channel, and calls no callback later', async () => {
    const fetcher = jest.fn(async () => channel());
    const { unsubscribe, calls, statuses } = await subscribe(fetcher);
    const [eventSource] = ClosableEventSource.instances;

    unsubscribe();

    expect(eventSource.readyState).toBe(2);
    expect(statuses).toEqual(['connecting', 'connected', 'closed']);

    const callsBefore = [...calls];
    unsubscribe();
    eventSource.listeners.update({ data: '{}' });
    eventSource.listeners.channelError({ data: '{}' });
    eventSource.listeners.onerror({});
    await wait(STATUS_CHECK);

    expect(calls).toEqual(callsBefore);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('closes the channel that a reconnection opens', async () => {
    const fetcher = jest.fn(async () => channel());
    const { unsubscribe, calls, statuses } = await subscribe(fetcher);

    ClosableEventSource.instances[0].close();
    await wait(STATUS_CHECK);
    expect(ClosableEventSource.instances).toHaveLength(2);
    const eventSource = ClosableEventSource.instances[1];
    expect(eventSource.readyState).toBe(1);

    unsubscribe();

    expect(eventSource.readyState).toBe(2);
    expect(statuses.slice(-2)).toEqual(['connected', 'closed']);

    const callsBefore = [...calls];
    eventSource.listeners.update({ data: '{}' });
    await wait(STATUS_CHECK);

    expect(calls).toEqual(callsBefore);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('cancels a reconnection that waits', async () => {
    const fetcher = jest.fn(async () => channel());
    const { unsubscribe, calls, statuses } = await subscribe(fetcher, 200);

    ClosableEventSource.instances[0].close();
    await wait(STATUS_CHECK);
    expect(statuses).toEqual(['connecting', 'connected', 'closed']);
    expect(fetcher).toHaveBeenCalledTimes(1);

    const callsBefore = [...calls];
    unsubscribe();
    await wait(300);

    expect(calls).toEqual(callsBefore);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(ClosableEventSource.instances).toHaveLength(1);
  });

  it.each([
    ['gives a channel', () => channel()],
    ['has a server error', () => new Response('{}', { status: 500 })],
    ['is refused', () => new Response('{}', { status: 401 })],
  ])(
    'stops during a request for a new channel that %s',
    async (_description, response) => {
      const pending = pDefer<Response>();
      const fetcher = jest
        .fn<Promise<Response>, []>(() => pending.promise)
        .mockImplementationOnce(async () => channel());
      const { unsubscribe, calls, statuses } = await subscribe(fetcher);

      ClosableEventSource.instances[0].close();
      await wait(STATUS_CHECK);
      expect(fetcher).toHaveBeenCalledTimes(2);

      unsubscribe();
      expect(statuses.slice(-2)).toEqual(['connecting', 'closed']);

      const callsBefore = [...calls];
      pending.resolve(response());
      await wait(100);

      expect(calls).toEqual(callsBefore);
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(
        ClosableEventSource.instances.filter((e) => e.readyState !== 2),
      ).toEqual([]);
    },
  );

  it('stops when a callback calls it', async () => {
    const fetcher = jest.fn(async () => channel());
    let unsubscribe = () => {};
    const statuses: string[] = [];
    ClosableEventSource.instances = [];

    unsubscribe = await subscribeToQuery({
      query: '{ allBlogPosts(first: 1) { title } }',
      token: 'XXX',
      reconnectionPeriod: 10,
      fetcher,
      eventSourceClass: ClosableEventSource as unknown as Options<
        unknown,
        unknown
      >['eventSourceClass'],
      onUpdate: () => {},
      onStatusChange: (status) => {
        statuses.push(status);
        if (status === 'closed') {
          unsubscribe();
        }
      },
    });

    ClosableEventSource.instances[0].close();
    await wait(STATUS_CHECK);

    expect(statuses).toEqual(['connecting', 'connected', 'closed']);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe('a channel that closes before it opens', () => {
  /** Starts a subscription whose first channels close before they open. */
  const subscribe = (failures: number, responses: Array<() => Response>) => {
    ClosableEventSource.instances = [];
    ClosableEventSource.failures = failures;
    const statuses: string[] = [];
    const errors: unknown[] = [];
    const settled = jest.fn();
    const fetcher = jest.fn(async () => {
      const next = responses.shift();
      if (!next) {
        throw new Error('Unexpected request');
      }
      return next();
    });

    const promise = subscribeToQuery({
      query: '{ allBlogPosts(first: 1) { title } }',
      token: 'XXX',
      reconnectionPeriod: 10,
      fetcher,
      eventSourceClass: ClosableEventSource as unknown as Options<
        unknown,
        unknown
      >['eventSourceClass'],
      onUpdate: () => {},
      onStatusChange: (status) => statuses.push(status),
      onError: (event) => errors.push(event.data),
    });
    promise.then(
      (unsubscribe) => settled('resolved', unsubscribe),
      (error) => settled('rejected', error),
    );

    return { settled, statuses, errors, fetcher };
  };

  const serverError = () => new Response('{}', { status: 500 });
  const refused = () => new Response('{}', { status: 401 });

  it.each([
    ['the second channel opens', 1, [channel, channel]],
    ['the third channel opens', 2, [channel, channel, channel]],
    ['a channel opens after a 500', 1, [channel, serverError, channel]],
  ])('resolves when %s', async (_description, failures, responses) => {
    const { settled, statuses, fetcher } = subscribe(failures, [...responses]);

    await wait(200);
    expect(settled).not.toHaveBeenCalled();

    await wait(700);
    expect(settled).toHaveBeenCalledTimes(1);
    const [outcome, unsubscribe] = settled.mock.calls[0];
    expect(outcome).toBe('resolved');
    const { instances } = ClosableEventSource;
    const last = instances[instances.length - 1];
    expect(last.readyState).toBe(1);

    unsubscribe();
    expect(last.readyState).toBe(2);
    expect(statuses.slice(-2)).toEqual(['connected', 'closed']);

    await wait(400);
    expect(fetcher).toHaveBeenCalledTimes(responses.length);
  });

  // Jest fails a test that has an unhandled rejection.
  it.each([
    ['the second request', 1, [channel, refused], 1],
    ['the third request', 2, [channel, channel, refused], 1],
    ['the request after a 500', 1, [channel, serverError, refused], 2],
  ])(
    'rejects once when the server refuses %s',
    async (_description, failures, responses, errorCount) => {
      const { settled, errors, fetcher } = subscribe(failures, [...responses]);

      await wait(900);

      expect(settled).toHaveBeenCalledTimes(1);
      expect(settled).toHaveBeenCalledWith(
        'rejected',
        expect.any(RequestRefusedError),
      );
      expect(errors).toHaveLength(errorCount);
      expect(errors[errorCount - 1]).toBe(settled.mock.calls[0][1]);
      expect(fetcher).toHaveBeenCalledTimes(responses.length);
    },
  );

  it('stays pending while the server has errors', async () => {
    const { settled, fetcher } = subscribe(0, [
      serverError,
      serverError,
      serverError,
      channel,
    ]);

    await wait(35);
    expect(fetcher.mock.calls.length).toBeGreaterThan(1);
    expect(settled).not.toHaveBeenCalled();

    await wait(200);
    expect(settled).toHaveBeenCalledWith('resolved', expect.any(Function));
    settled.mock.calls[0][1]();
  });
});

// The compiler checks these calls when it builds the package and when it runs
// the tests: a line below `@ts-expect-error` must have a type error. The
// functions are never called.
describe('the types of the options', () => {
  const maybeToken = undefined as string | undefined;
  const query = '{ allBlogPosts(first: 1) { title } }';
  const baseUrl = 'https://listen.example.com';
  const channelCreationUrl = '/api/realtime-subscriptions';
  const onUpdate = () => {};

  function _acceptedCalls() {
    subscribeToQuery({ query, onUpdate, token: 'XXX' });
    subscribeToQuery({
      query,
      onUpdate,
      token: 'XXX',
      baseUrl,
      includeDrafts: true,
      contentLink: 'v1',
    });
    subscribeToQuery({ query, onUpdate, channelCreationUrl });
  }

  function _refusedCalls() {
    // @ts-expect-error no token and no channel creation URL
    subscribeToQuery({ query, onUpdate });
    // @ts-expect-error the token is possibly undefined
    subscribeToQuery({ query, onUpdate, token: maybeToken });
    // @ts-expect-error a base URL needs a token
    subscribeToQuery({ query, onUpdate, baseUrl });
    // @ts-expect-error a token and a channel creation URL
    subscribeToQuery({ query, onUpdate, token: 'XXX', channelCreationUrl });
    // @ts-expect-error a base URL and a channel creation URL
    subscribeToQuery({ query, onUpdate, baseUrl, channelCreationUrl });
  }

  // The route sets these options.
  function _refusedHeaderOptions() {
    const options = { query, onUpdate, channelCreationUrl };

    // @ts-expect-error the route sets this option
    subscribeToQuery({ ...options, includeDrafts: true });
    // @ts-expect-error the route sets this option
    subscribeToQuery({ ...options, excludeInvalid: true });
    // @ts-expect-error the route sets this option
    subscribeToQuery({ ...options, environment: 'foobar' });
    // @ts-expect-error the route sets this option
    subscribeToQuery({ ...options, contentLink: 'v1' });
    // @ts-expect-error the route sets this option
    subscribeToQuery({ ...options, baseEditingUrl: 'https://example.com' });
    // @ts-expect-error the route sets this option
    subscribeToQuery({ ...options, returnCacheTags: true });
    // @ts-expect-error the route sets this option
    subscribeToQuery({ ...options, referer: 'https://example.com' });
  }

  // A function that wraps `subscribeToQuery` and gives the callbacks itself.
  function _wrapperWithDistributiveOmit(
    options: DistributiveOmit<Options<unknown, unknown>, 'onUpdate'>,
  ) {
    return subscribeToQuery({ ...options, onUpdate });
  }

  function _wrapperWithOmit(
    options: Omit<Options<unknown, unknown>, 'onUpdate'>,
  ) {
    // @ts-expect-error `Omit` merges the union, thus the token and the channel creation URL are optional
    return subscribeToQuery({ ...options, onUpdate });
  }

  it('compile', () => {
    expect(typeof _acceptedCalls).toBe('function');
    expect(typeof _refusedCalls).toBe('function');
    expect(typeof _refusedHeaderOptions).toBe('function');
    expect(typeof _wrapperWithDistributiveOmit).toBe('function');
    expect(typeof _wrapperWithOmit).toBe('function');
  });
});
