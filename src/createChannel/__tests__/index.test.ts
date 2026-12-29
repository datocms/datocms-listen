import { parse } from '@0no-co/graphql.web';
import {
  InvalidResponseError,
  RequestRefusedError,
  ServerError,
  TooManyRequestsError,
  type TypedDocumentNode,
  createChannel,
} from '../../index.js';

const query = '{ allBlogPosts(first: 1) { title } }';
const channelUrl = 'https://graphql-listen.datocms.com/channels/foo';

const jsonResponse = (
  body: unknown = { url: channelUrl },
  contentType = 'application/json',
) =>
  new Response(JSON.stringify(body), {
    headers: { 'Content-Type': contentType },
  });

const makeFetch = (response: Response = jsonResponse()) =>
  jest.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => response);

describe('createChannel', () => {
  // A server has no `window`. The other tests of this file rely on it.
  it('runs in an environment with no `window`', () => {
    expect(typeof window).toBe('undefined');
  });

  it('registers the query, and returns only the URL of the channel', async () => {
    const fetchFn = makeFetch(jsonResponse({ url: channelUrl, other: 'foo' }));

    const channel = await createChannel(query, {
      token: 'XXX',
      variables: { first: 10 },
      fetchFn,
    });

    expect(channel).toStrictEqual({ url: channelUrl });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith('https://graphql-listen.datocms.com', {
      method: 'POST',
      headers: { Accept: 'application/json', Authorization: 'Bearer XXX' },
      body: JSON.stringify({ query, variables: { first: 10 } }),
    });
  });

  it('sends the header options', async () => {
    const fetchFn = makeFetch();

    await createChannel(query, {
      token: 'XXX',
      includeDrafts: true,
      excludeInvalid: true,
      environment: 'foobar',
      contentLink: 'v1',
      baseEditingUrl: 'https://foobar.admin.datocms.com',
      returnCacheTags: true,
      referer: 'https://www.example.com',
      fetchFn,
    });

    expect(fetchFn.mock.calls[0][1]?.headers).toStrictEqual({
      Accept: 'application/json',
      Authorization: 'Bearer XXX',
      'X-Include-Drafts': 'true',
      'X-Exclude-Invalid': 'true',
      'X-Environment': 'foobar',
      'X-Visual-Editing': 'v1',
      'X-Base-Editing-Url': 'https://foobar.admin.datocms.com',
      'X-Cache-Tags': 'true',
      Referer: 'https://www.example.com',
    });
  });

  it('accepts a TypedDocumentNode', async () => {
    const fetchFn = makeFetch();
    const document = parse(
      'query Posts($first: IntType) { allBlogPosts(first: $first) { title } }',
    ) as TypedDocumentNode<unknown, { first: number }>;

    await createChannel(document, {
      token: 'XXX',
      variables: { first: 10 },
      fetchFn,
    });

    const body = JSON.parse(fetchFn.mock.calls[0][1]?.body as string);
    expect(body.query).toContain('query Posts($first: IntType)');
    expect(body.variables).toEqual({ first: 10 });
  });

  it('uses `baseUrl` and `requestInitOptions`', async () => {
    const fetchFn = makeFetch();
    const { signal } = new AbortController();

    await createChannel(query, {
      token: 'XXX',
      baseUrl: 'https://listen.example.com',
      requestInitOptions: { cache: 'no-store', signal, method: 'GET' },
      fetchFn,
    });

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://listen.example.com');
    expect(init).toMatchObject({ cache: 'no-store', method: 'POST' });
    expect(init?.signal).toBe(signal);
  });

  describe('with no `fetchFn`', () => {
    const originalFetch = globalThis.fetch;

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    it('uses the global fetch', async () => {
      const fetchFn = makeFetch();
      globalThis.fetch = fetchFn;

      await createChannel(query, { token: 'XXX' });

      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('rejects if there is no global fetch', async () => {
      globalThis.fetch = undefined as unknown as typeof fetch;

      await expect(createChannel(query, { token: 'XXX' })).rejects.toThrow(
        'fetch() is not available',
      );
    });
  });

  it('with only a project ID: sends X-Site-Id and no Authorization header', async () => {
    const fetchFn = makeFetch();

    await createChannel(query, { projectId: '12345', fetchFn });

    expect(fetchFn.mock.calls[0][1]?.headers).toStrictEqual({
      Accept: 'application/json',
      'X-Site-Id': '12345',
    });
  });

  it('with a token and a project ID: sends the two headers', async () => {
    const fetchFn = makeFetch();

    await createChannel(query, {
      token: 'XXX',
      projectId: '12345',
      includeDrafts: true,
      fetchFn,
    });

    expect(fetchFn.mock.calls[0][1]?.headers).toStrictEqual({
      Accept: 'application/json',
      Authorization: 'Bearer XXX',
      'X-Site-Id': '12345',
      'X-Include-Drafts': 'true',
    });
  });

  // The compiler checks this call. The function is never called.
  it('refuses draft records with no token, in the types', () => {
    function _refusedCall() {
      // @ts-expect-error draft records need a token
      createChannel(query, { projectId: '12345', includeDrafts: true });
    }

    expect(typeof _refusedCall).toBe('function');
  });

  it('rejects with no token and no project ID, and sends no request', async () => {
    const fetchFn = makeFetch();

    await expect(
      // @ts-expect-error a token or a project ID is required
      createChannel(query, { fetchFn }),
    ).rejects.toThrow('The `token` option is required');

    expect(fetchFn).not.toHaveBeenCalled();
  });

  it.each([
    [401, RequestRefusedError],
    [429, TooManyRequestsError],
    [500, ServerError],
  ])('rejects on status %d, with no retry', async (status, errorClass) => {
    const response = new Response('{}', { status });
    const fetchFn = makeFetch(response);

    const error = await createChannel(query, { token: 'XXX', fetchFn }).catch(
      (e) => e,
    );

    expect(error).toBeInstanceOf(errorClass);
    expect(error.response).toBe(response);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it.each([
    { error: 'unauthorized' },
    { url: '' },
    { url: 42 },
    { url: null },
    null,
    [],
  ])('refuses the body %j', async (body) => {
    const fetchFn = makeFetch(jsonResponse(body));

    await expect(
      createChannel(query, { token: 'XXX', fetchFn }),
    ).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it('refuses a body that does not parse', async () => {
    const response = new Response('{"url":', {
      headers: { 'Content-Type': 'application/json' },
    });

    const error = await createChannel(query, {
      token: 'XXX',
      fetchFn: makeFetch(response),
    }).catch((e) => e);

    expect(error).toBeInstanceOf(InvalidResponseError);
    expect(error.response).toBe(response);
  });

  it.each([
    'application/json',
    'application/json; charset=utf-8',
    'Application/JSON;charset=utf-8',
  ])('accepts the content type %s', async (contentType) => {
    const fetchFn = makeFetch(jsonResponse(undefined, contentType));

    await expect(
      createChannel(query, { token: 'XXX', fetchFn }),
    ).resolves.toEqual({ url: channelUrl });
  });

  it.each(['text/html', 'application/jsonp', 'text/plain; application/json'])(
    'refuses the content type %s',
    async (contentType) => {
      const fetchFn = makeFetch(jsonResponse(undefined, contentType));

      await expect(
        createChannel(query, { token: 'XXX', fetchFn }),
      ).rejects.toBeInstanceOf(InvalidResponseError);
    },
  );
});
