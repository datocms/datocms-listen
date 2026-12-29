import {
  InvalidResponseError,
  RequestRefusedError,
  ServerError,
} from './errors.js';

export const DEFAULT_BASE_URL = 'https://graphql-listen.datocms.com';

function isJson(response: Response): boolean {
  const contentType = response.headers.get('Content-Type') || '';
  const mediaType = contentType.split(';')[0].trim().toLowerCase();

  return mediaType === 'application/json';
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

  const registration = await response.json();

  return { url: registration.url, response };
}
