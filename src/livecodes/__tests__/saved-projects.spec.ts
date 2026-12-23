import {
  createResponder,
  isListAllowedOrigin,
  LIST_REPLY,
  LIST_REQUEST,
  readSavedItems,
  toProjects,
} from '../saved-projects';

const project = { id: 'a', title: 'Star', changed: 5, language: 'python', code: 'x = 1' };

describe('isListAllowedOrigin', () => {
  test('live build: hellowattson.ca only', () => {
    expect(isListAllowedOrigin('https://hellowattson.ca', 'live')).toBe(true);
    expect(isListAllowedOrigin('https://hellowattson.ca', undefined)).toBe(true);
    for (const origin of [
      'http://hellowattson.ca',
      'https://hellowattson.ca.evil.example',
      'https://staging.hellowattson.ca',
      'https://hellowattson-staging.saadmin4.workers.dev',
      'http://localhost:4321',
      'null',
    ]) {
      expect(isListAllowedOrigin(origin, 'live')).toBe(false);
    }
  });

  test('staging and dev builds: their own origins only', () => {
    expect(isListAllowedOrigin('https://staging.hellowattson.ca', 'staging')).toBe(true);
    expect(isListAllowedOrigin('https://hellowattson.ca', 'staging')).toBe(false);
    expect(isListAllowedOrigin('http://localhost:4321', 'staging')).toBe(false);
    expect(isListAllowedOrigin('http://localhost:4321', 'dev')).toBe(true);
    expect(isListAllowedOrigin('http://localhost.evil.example', 'dev')).toBe(false);
  });
});

describe('createResponder', () => {
  const setup = () => {
    const parent = { postMessage: jest.fn() };
    const read = jest.fn(async () => [project]);
    const respond = createResponder(parent, read, (o) => o === 'https://hellowattson.ca');
    const ask = (over = {}) =>
      respond({
        origin: 'https://hellowattson.ca',
        source: parent as any,
        data: { type: LIST_REQUEST },
        ...over,
      });
    return { parent, read, ask };
  };

  test('answers the embedding page, to its exact origin', async () => {
    const { parent, ask } = setup();
    await ask();
    expect(parent.postMessage).toHaveBeenCalledTimes(1);
    expect(parent.postMessage).toHaveBeenCalledWith(
      { type: LIST_REPLY, projects: [project] },
      'https://hellowattson.ca',
    );
  });

  test('ignores a wrong origin, another window and a wrong message, without reading', async () => {
    const { parent, read, ask } = setup();
    await ask({ origin: 'https://evil.example' });
    await ask({ source: { postMessage: jest.fn() } });
    await ask({ data: { type: 'other' } });
    await ask({ data: null });
    expect(read).not.toHaveBeenCalled();
    expect(parent.postMessage).not.toHaveBeenCalled();
  });

  test('says nothing when the store cannot be read', async () => {
    const { parent, read, ask } = setup();
    read.mockRejectedValueOnce(new Error('blocked'));
    await ask();
    expect(parent.postMessage).not.toHaveBeenCalled();
  });
});

describe('toProjects', () => {
  test('keeps the plain fields, newest first, and drops broken items', () => {
    const config = { title: 'Star', script: { language: 'python', content: 'x = 1' } };
    expect(
      toProjects([
        { id: 'old', config: {} as any },
        null,
        { config } as any,
        { id: 'none' } as any,
        { id: 'a', lastModified: 5, config: config as any },
      ]),
    ).toEqual([project, { id: 'old', title: '', changed: 0, language: '', code: '' }]);
  });
});

test('readSavedItems leaves a browser with no store without one', async () => {
  const abort = jest.fn();
  const request: any = { transaction: { abort } };
  const items = readSavedItems({ open: () => request } as any);
  request.onupgradeneeded();
  request.onerror();
  expect(await items).toEqual([]);
  expect(abort).toHaveBeenCalled();
});
