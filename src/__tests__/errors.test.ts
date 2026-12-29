import {
  RequestRefusedError,
  Response400Error,
  Response500Error,
  ServerError,
  createChannel,
} from '../index';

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
