import {
  InvalidResponseError,
  RequestRefusedError,
  Response400Error,
  Response500Error,
  ServerError,
  TooManyRequestsError,
  createChannel,
} from '../index.js';

const errorClasses = {
  RequestRefusedError,
  TooManyRequestsError,
  ServerError,
  InvalidResponseError,
};

describe.each(
  Object.entries(errorClasses) as Array<
    [keyof typeof errorClasses, typeof RequestRefusedError]
  >,
)('%s', (name, errorClass) => {
  const response = new Response('{}');
  const buildError = () => new errorClass('Request failed', response);

  it('has a correct prototype chain and name', () => {
    const error = buildError();

    expect(error).toBeInstanceOf(errorClass);
    expect(error).toBeInstanceOf(Error);
    expect(Object.getPrototypeOf(error)).toBe(errorClass.prototype);
    expect(error.constructor.name).toBe(name);
    expect(error.name).toBe(name);
    expect(String(error)).toBe(`${name}: Request failed`);
    expect(error.response).toBe(response);
  });

  it('hides the brand from the enumerable properties', () => {
    const error = buildError();
    const brand = Symbol.for(`datocms-listen:${name}`);

    expect(brand in error).toBe(true);
    expect(Object.prototype.propertyIsEnumerable.call(error, brand)).toBe(
      false,
    );
  });

  // The package has a CJS and an ESM build, and a bundler can load the two.
  it('recognizes an instance from a separate copy of the module', () => {
    let copy: typeof errorClasses | undefined;
    jest.isolateModules(() => {
      copy = require('../errors.js');
    });
    const otherClass = (copy as typeof errorClasses)[name];

    expect(otherClass).not.toBe(errorClass);
    expect(new otherClass('', response)).toBeInstanceOf(errorClass);
    expect(buildError()).toBeInstanceOf(otherClass);
  });

  it('does not recognize the other error classes', () => {
    for (const [otherName, otherClass] of Object.entries(errorClasses)) {
      if (otherName !== name) {
        expect(new otherClass('', response)).not.toBeInstanceOf(errorClass);
      }
    }
  });

  it('does not recognize unrelated values', () => {
    for (const value of [new Error('foo'), {}, null, undefined, name]) {
      expect(value instanceof (errorClass as any)).toBe(false);
    }

    const impostor = Object.assign(new Error('foo'), { name, response });
    expect(impostor).not.toBeInstanceOf(errorClass);
  });

  it('keeps the check of a subclass exact', () => {
    class Subclass extends errorClass {}

    const child = new Subclass('', response);

    expect(child).toBeInstanceOf(Subclass);
    expect(child).toBeInstanceOf(errorClass);
    expect(buildError()).not.toBeInstanceOf(Subclass);
  });
});

describe('the deprecated names of the error classes', () => {
  it('are the same classes as the new names', () => {
    expect(Response400Error).toBe(RequestRefusedError);
    expect(Response500Error).toBe(ServerError);
  });

  it.each([
    [401, RequestRefusedError, Response400Error],
    [500, ServerError, Response500Error],
  ])(
    'match the error of a response with status %d',
    async (status, errorClass, deprecatedClass) => {
      const error = await createChannel('{ allBlogPosts { title } }', {
        token: 'XXX',
        fetchFn: async () => new Response('{}', { status }),
      }).catch((e) => e);

      expect(error).toBeInstanceOf(errorClass);
      expect(error).toBeInstanceOf(deprecatedClass);
      expect(error.constructor.name).toBe(errorClass.name);
    },
  );

  it('are also types', () => {
    const response = new Response('{}');
    const refused: Response400Error = new RequestRefusedError('', response);
    const failed: Response500Error = new ServerError('', response);

    expect(refused.response).toBe(response);
    expect(failed.response).toBe(response);
  });
});
