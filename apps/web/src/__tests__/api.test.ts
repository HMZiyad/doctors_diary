import { afterEach, describe, expect, it } from 'vitest';
import { getApiBaseUrl } from '../lib/api';

describe('web api base url helper', () => {
  const originalApiUrl = process.env.API_URL;

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.API_URL;
    } else {
      process.env.API_URL = originalApiUrl;
    }
  });

  it('defaults to internal docker api url on server when API_URL is unset', () => {
    delete process.env.API_URL;
    expect(getApiBaseUrl()).toBe('http://api:4000');
  });

  it('uses API_URL when configured', () => {
    process.env.API_URL = 'http://custom-api:4000';
    expect(getApiBaseUrl()).toBe('http://custom-api:4000');
  });
});
