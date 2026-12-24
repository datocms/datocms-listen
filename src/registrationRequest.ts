import {
  type BuildRequestHeadersOptions,
  type BuildRequestInitOptions,
  buildRequestInit,
} from '@datocms/cda-client';
import type { TypedDocumentNode } from './TypedDocumentNode.js';

type WithToken = {
  /** DatoCMS API token to use */
  token: string;
  /**
   * The ID of the DatoCMS project, sent in the `X-Site-Id` header.
   *
   * A request with a `token` does not need it.
   */
  projectId?: string;
  /** If true, return draft version of records instead of published ones */
  includeDrafts?: boolean;
  /** If true, embed metadata that enable Content Link */
  contentLink?: 'v1' | 'vercel-v1';
};

type WithProjectId = {
  /** DatoCMS API token to use. A request with a `projectId` does not need it */
  token?: string;
  /**
   * The ID of a public DatoCMS project, sent in the `X-Site-Id` header.
   *
   * Use it to read a public project without a `token`: the subscription reads
   * only the published content of that project.
   */
  projectId: string;
  /**
   * The server refuses draft records when the request has no token. To set this
   * option to true, give a `token` that is always a string.
   */
  includeDrafts?: false;
  /**
   * The server refuses Content Link when the request has no token. To set this
   * option, give a `token` that is always a string.
   */
  contentLink?: undefined;
};

/**
 * The options that say which project a subscription reads, and the options
 * that the server accepts only with a token.
 *
 * The request to the Real-time Updates API needs a `token`, a `projectId`, or
 * the two. With only a `projectId`, it reads a public project, and it cannot
 * have `includeDrafts` or `contentLink`.
 */
export type TokenOrProjectIdOptions = WithToken | WithProjectId;

type OtherHeaderOptions = Omit<
  BuildRequestHeadersOptions,
  keyof WithToken | keyof WithProjectId
>;

/** The options of the headers of a request with a token. */
export type TokenHeaderOptions = OtherHeaderOptions & WithToken;

/** The options of the headers of a request that can have no token. */
export type ProjectIdHeaderOptions = OtherHeaderOptions & WithProjectId;

/**
 * Builds the registration request to the Real-time Updates API.
 *
 * `@datocms/cda-client` 0.3 requires a token and does not know `projectId`.
 * Thus this function removes the `Authorization` header when there is no
 * token, and adds the `X-Site-Id` header. With a version of the client that
 * knows `projectId`, these two steps change nothing.
 */
export function buildRegistrationRequestInit<QueryResult, QueryVariables>(
  query: string | TypedDocumentNode<QueryResult, QueryVariables>,
  options: (TokenHeaderOptions | ProjectIdHeaderOptions) &
    Pick<
      BuildRequestInitOptions<QueryVariables>,
      'variables' | 'requestInitOptions'
    >,
): RequestInit {
  const requestInit = buildRequestInit(
    query,
    options as BuildRequestInitOptions<QueryVariables>,
  );
  const { Authorization, ...headers } = requestInit.headers as Record<
    string,
    string
  >;

  return {
    ...requestInit,
    headers: {
      ...headers,
      ...(options.token ? { Authorization } : {}),
      ...(options.projectId ? { 'X-Site-Id': options.projectId } : {}),
    },
  };
}
