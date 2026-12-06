import { describe, it, expect } from 'vitest';
import { createAccessToken, createRefreshToken, verifyToken } from '../../src/utils/jwt.ts';

describe('JWT utils', () => {
  it('access token містить sub і type access', () => {
    const token = createAccessToken(42);

    const { data, error } = verifyToken(token, 'access');

    expect(error).toBeNull();
    expect(data?.sub).toBe('42');
    expect(data?.type).toBe('access');
  });

  it('два refresh-токени для одного користувача різні (jti)', () => {
    const first = createRefreshToken(42);
    const second = createRefreshToken(42);

    expect(first).not.toBe(second);
  });

  it('refresh token не проходить перевірку як access', () => {
    const refreshToken = createRefreshToken(42);

    const { data, error } = verifyToken(refreshToken, 'access');

    expect(data).toBeNull();
    expect(error?.message).toBe('Invalid token type');
  });

  it('зламаний токен повертає помилку', () => {
    const { data, error } = verifyToken('invalid_token_here', 'access');

    expect(data).toBeNull();
    expect(error).toBeInstanceOf(Error);
  });
});
