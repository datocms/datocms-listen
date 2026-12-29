import {
  InvalidResponseError,
  RequestRefusedError,
  ServerError,
  TooManyRequestsError,
} from './errors.js';

export const DEFAULT_BASE_URL = 'https://graphql-listen.datocms.com';

function isJson(response: Response): boolean {
  const contentType = response.headers.get('Content-Type') || '';
  const mediaType = contentType.split(';')[0].trim().toLowerCase();

  return mediaType === 'application/json';
}

/**
 * Parses the JSON body.
 *
 * A `SyntaxError` means that the body is not JSON. The other errors come from
 * the network, for example when the connection drops, and stay as they are. The
 * check uses the name, because the error can come from a different realm.
 */
async function parseBody(response: Response): Promise<any> {
  try {
    return await response.json();
  } catch (error) {
    if ((error as Error | undefined)?.name === 'SyntaxError') {
      throw new InvalidResponseError(
        'Invalid response: the body is not valid JSON',
        response,
      );
    }

    throw error;
  }
}

/**
 * Sends one registration request, and returns the URL of the channel together
 * with the HTTP response.
 */
export async function registerChannel(
  url: string,
  requestInit: RequestInit,
  fetchFn: (input: RequestInfo, init?: RequestInit) => Promise<Response>,
): Promise<{ url: string; response: Response }> {
  const response = await fetchFn(url, requestInit);

  if (response.status === 429) {
    throw new TooManyRequestsError(
      `Invalid status code: ${response.status} ${response.statusText}`,
      response,
    );
  }

  if (response.status >= 300 && response.status < 500) {
    throw new RequestRefusedError(
      `Invalid status code: ${response.status} ${response.statusText}`,
      response,
    );
  }

  if (response.status >= 500) {
    throw new ServerError(
      `Invalid status code: ${response.status} ${response.statusText}`,
      response,
    );
  }

  if (!isJson(response)) {
    throw new InvalidResponseError(
      `Invalid content type: ${response.headers.get('Content-Type')}`,
      response,
    );
  }

  const channelUrl = (await parseBody(response))?.url;

  if (typeof channelUrl !== 'string' || channelUrl === '') {
    throw new InvalidResponseError(
      'Invalid response: `url` must be a non-empty string',
      response,
    );
  }

  return { url: channelUrl, response };
}
