/**
 * The response has a 5xx status. The problem is temporary: `subscribeToQuery`
 * tries again.
 */
export class ServerError extends Error {
  response: Response;

  constructor(message: string, response: Response) {
    super(message);
    Object.setPrototypeOf(this, ServerError.prototype);
    this.response = response;
  }
}

/**
 * The response has a 3xx or 4xx status. The server refuses the request, and
 * `subscribeToQuery` does not try again.
 */
export class RequestRefusedError extends Error {
  response: Response;

  constructor(message: string, response: Response) {
    super(message);
    Object.setPrototypeOf(this, RequestRefusedError.prototype);
    this.response = response;
  }
}

/** The response is not JSON. */
export class InvalidResponseError extends Error {
  response: Response;

  constructor(message: string, response: Response) {
    super(message);
    Object.setPrototypeOf(this, InvalidResponseError.prototype);
    this.response = response;
  }
}

/** @deprecated Use `RequestRefusedError`. */
export const Response400Error = RequestRefusedError;
/** @deprecated Use `RequestRefusedError`. */
export type Response400Error = RequestRefusedError;

/** @deprecated Use `ServerError`. */
export const Response500Error = ServerError;
/** @deprecated Use `ServerError`. */
export type Response500Error = ServerError;
