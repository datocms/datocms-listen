import type { TypedDocumentNode } from '@graphql-typed-document-node/core';
import pDefer from 'p-defer';
import {
  type ChannelErrorData,
  type DistributiveOmit,
  type EventData,
  type Options,
  type TokenOrProjectIdOptions,
  subscribeToQuery,
} from '../index';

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

  describe('the headers of the registration request', () => {
    // Starts a subscription with these credentials, and gives the headers
    // of the registration request.
    const registrationHeaders = async (
      credentials: TokenOrProjectIdOptions &
        Pick<Options<any, any>, 'environment'>,
    ) => {
      const headersDefer = pDefer<Record<string, string>>();

      const fetcher = (async (_input: RequestInfo, init?: RequestInit) => {
        headersDefer.resolve(init?.headers as Record<string, string>);
        return makeFakeFetch({ serverErrors: 0 })?.(_input, init);
      }) as Options<any, any>['fetcher'];

      subscribeToQuery({
        query: '{ allBlogPosts(first: 1) { title } }',
        reconnectionPeriod: 10,
        fetcher,
        eventSourceClass: MockEventSource,
        onUpdate: () => {},
        ...credentials,
      });

      return headersDefer.promise;
    };

    it('with only a token: sends the Authorization header and no X-Site-Id', async () => {
      const headers = await registrationHeaders({ token: 'XXX' });

      expect(headers).toStrictEqual({
        Accept: 'application/json',
        Authorization: 'Bearer XXX',
      });
    });

    it('with only a project ID: sends X-Site-Id and no Authorization header', async () => {
      const headers = await registrationHeaders({ projectId: '12345' });

      expect(headers).toStrictEqual({
        Accept: 'application/json',
        'X-Site-Id': '12345',
      });
    });

    it('with a token and a project ID: sends the two headers', async () => {
      const headers = await registrationHeaders({
        token: 'XXX',
        projectId: '12345',
      });

      expect(headers).toStrictEqual({
        Accept: 'application/json',
        Authorization: 'Bearer XXX',
        'X-Site-Id': '12345',
      });
    });

    // The server refuses `includeDrafts` without a token, and the types
    // refuse it. For callers that do not use the types, the client sends it,
    // and the server gives the error.
    it('with only a project ID: sends the other options to the server', async () => {
      const headers = await registrationHeaders({
        projectId: '12345',
        includeDrafts: true,
        environment: 'foobar',
      } as unknown as TokenOrProjectIdOptions);

      expect(headers).toStrictEqual({
        Accept: 'application/json',
        'X-Site-Id': '12345',
        'X-Include-Drafts': 'true',
        'X-Environment': 'foobar',
      });
    });

    it('with no token and no project ID: rejects, and sends no request', async () => {
      const fetcher = jest.fn(makeFakeFetch({ serverErrors: 0 }));
      const onStatusChange = jest.fn();

      await expect(
        subscribeToQuery({
          query: '{ allBlogPosts(first: 1) { title } }',
          reconnectionPeriod: 10,
          fetcher,
          eventSourceClass: MockEventSource,
          onUpdate: () => {},
          onStatusChange,
          // The types refuse options with no token and no project ID.
        } as unknown as Options<unknown, unknown>),
      ).rejects.toThrow(/projectId/);

      expect(fetcher).not.toHaveBeenCalled();
      expect(onStatusChange).not.toHaveBeenCalled();
    });
  });
});

// The compiler checks these calls when it builds the package and when it runs
// the tests: a line below `@ts-expect-error` must have a type error. The
// functions are never called.
describe('the types of the options', () => {
  const maybeToken = undefined as string | undefined;
  const draftMode = false as boolean;
  const query = '{ allBlogPosts(first: 1) { title } }';
  const onUpdate = () => {};

  function _acceptedCalls() {
    subscribeToQuery({ query, onUpdate, token: 'XXX' });
    subscribeToQuery({ query, onUpdate, projectId: '12345' });
    subscribeToQuery({ query, onUpdate, token: 'XXX', projectId: '12345' });
    subscribeToQuery({
      query,
      onUpdate,
      token: maybeToken,
      projectId: '12345',
    });
  }

  function _acceptedCallsWithAToken() {
    subscribeToQuery({
      query,
      onUpdate,
      token: 'XXX',
      projectId: '12345',
      includeDrafts: draftMode,
      contentLink: 'v1',
    });
    subscribeToQuery({
      query,
      onUpdate,
      projectId: '12345',
      includeDrafts: false,
    });
  }

  // The server accepts these options only with a token.
  function _refusedCallsWithNoToken() {
    // @ts-expect-error draft records need a token
    subscribeToQuery({ query, onUpdate, projectId: '1', includeDrafts: true });
    // @ts-expect-error draft records need a token, and the option is possibly true
    subscribeToQuery({
      query,
      onUpdate,
      projectId: '1',
      includeDrafts: draftMode,
    });
    // @ts-expect-error Content Link needs a token
    subscribeToQuery({ query, onUpdate, projectId: '1', contentLink: 'v1' });
    // @ts-expect-error draft records need a token, and the token is possibly undefined
    subscribeToQuery({
      query,
      onUpdate,
      token: maybeToken,
      projectId: '1',
      includeDrafts: true,
    });
  }

  function _refusedCalls() {
    // @ts-expect-error no token and no project ID
    subscribeToQuery({ query, onUpdate });
    // @ts-expect-error no token and no project ID
    subscribeToQuery({ query, onUpdate, includeDrafts: true });
    // @ts-expect-error the token is possibly undefined, and there is no project ID
    subscribeToQuery({ query, onUpdate, token: maybeToken });
  }

  // A function that wraps `subscribeToQuery` and gives the callbacks itself,
  // as the DatoCMS packages for React, Vue, Svelte and Astro do.
  function _wrapperWithDistributiveOmit(
    options: DistributiveOmit<Options<unknown, unknown>, 'onUpdate'>,
  ) {
    return subscribeToQuery({ ...options, onUpdate });
  }

  function _wrapperWithOmit(
    options: Omit<Options<unknown, unknown>, 'onUpdate'>,
  ) {
    // @ts-expect-error `Omit` merges the union, thus the token and the project ID are optional
    return subscribeToQuery({ ...options, onUpdate });
  }

  it('compile', () => {
    expect(typeof _acceptedCalls).toBe('function');
    expect(typeof _refusedCalls).toBe('function');
    expect(typeof _acceptedCallsWithAToken).toBe('function');
    expect(typeof _refusedCallsWithNoToken).toBe('function');
    expect(typeof _wrapperWithDistributiveOmit).toBe('function');
    expect(typeof _wrapperWithOmit).toBe('function');
  });
});
