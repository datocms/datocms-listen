/**
 * The brands of the error classes.
 *
 * The package has a CJS and an ESM build, and a bundler can load the two. Each
 * copy of this module has its own classes. `Symbol.for()` returns the same
 * symbol in all the copies, so a brand identifies an error of any copy.
 */
const SERVER_ERROR = Symbol.for('datocms-listen:ServerError');
const REQUEST_REFUSED_ERROR = Symbol.for('datocms-listen:RequestRefusedError');
const TOO_MANY_REQUESTS_ERROR = Symbol.for(
  'datocms-listen:TooManyRequestsError',
);
const INVALID_RESPONSE_ERROR = Symbol.for(
  'datocms-listen:InvalidResponseError',
);

function stampBrand(error: Error, brand: symbol) {
  Object.defineProperty(error, brand, {
    value: true,
    enumerable: false,
    writable: false,
    configurable: false,
  });
}

/**
 * Does the check of `value instanceof invokedOn`.
 *
 * For the class that owns the brand, the brand is sufficient. For a subclass,
 * the check uses the prototype chain, because the brand does not identify the
 * subclass.
 */
function isInstance(
  value: unknown,
  brand: symbol,
  brandedClass: object,
  invokedOn: object,
): boolean {
  if (typeof value !== 'object' || value === null || !(brand in value)) {
    return false;
  }

  return (
    invokedOn === brandedClass ||
    Object.prototype.isPrototypeOf.call(
      (invokedOn as { prototype: object }).prototype,
      value,
    )
  );
}

/**
 * The response has a 5xx status. The problem is temporary: `subscribeToQuery`
 * tries again.
 */
export class ServerError extends Error {
  response: Response;

  declare readonly [SERVER_ERROR]: true;

  static [Symbol.hasInstance](value: unknown): value is ServerError {
    // biome-ignore lint/complexity/noThisInStatic: `this` is the class on the right of `instanceof`, which can be a subclass
    return isInstance(value, SERVER_ERROR, ServerError, this);
  }

  constructor(message: string, response: Response) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
    stampBrand(this, SERVER_ERROR);
    this.name = 'ServerError';
    this.response = response;
  }
}

/**
 * The response has a 3xx or 4xx status, but not 429. The server refuses the
 * request, and `subscribeToQuery` does not try again.
 */
export class RequestRefusedError extends Error {
  response: Response;

  declare readonly [REQUEST_REFUSED_ERROR]: true;

  static [Symbol.hasInstance](value: unknown): value is RequestRefusedError {
    // biome-ignore lint/complexity/noThisInStatic: `this` is the class on the right of `instanceof`, which can be a subclass
    return isInstance(value, REQUEST_REFUSED_ERROR, RequestRefusedError, this);
  }

  constructor(message: string, response: Response) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
    stampBrand(this, REQUEST_REFUSED_ERROR);
    this.name = 'RequestRefusedError';
    this.response = response;
  }
}

/**
 * The response has the status 429. The problem is temporary: `subscribeToQuery`
 * tries again.
 */
export class TooManyRequestsError extends Error {
  response: Response;

  declare readonly [TOO_MANY_REQUESTS_ERROR]: true;

  static [Symbol.hasInstance](value: unknown): value is TooManyRequestsError {
    return isInstance(
      value,
      TOO_MANY_REQUESTS_ERROR,
      TooManyRequestsError,
      // biome-ignore lint/complexity/noThisInStatic: `this` is the class on the right of `instanceof`, which can be a subclass
      this,
    );
  }

  constructor(message: string, response: Response) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
    stampBrand(this, TOO_MANY_REQUESTS_ERROR);
    this.name = 'TooManyRequestsError';
    this.response = response;
  }
}

/**
 * The response has no channel URL: it is not JSON, or its `url` is not valid.
 * `subscribeToQuery` tries again only if a channel opened before.
 */
export class InvalidResponseError extends Error {
  response: Response;

  declare readonly [INVALID_RESPONSE_ERROR]: true;

  static [Symbol.hasInstance](value: unknown): value is InvalidResponseError {
    return isInstance(
      value,
      INVALID_RESPONSE_ERROR,
      InvalidResponseError,
      // biome-ignore lint/complexity/noThisInStatic: `this` is the class on the right of `instanceof`, which can be a subclass
      this,
    );
  }

  constructor(message: string, response: Response) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
    stampBrand(this, INVALID_RESPONSE_ERROR);
    this.name = 'InvalidResponseError';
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
