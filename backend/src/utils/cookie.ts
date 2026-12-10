import { Response, CookieOptions } from 'express';
import { env } from '../config/env';

export const REFRESH_TOKEN_COOKIE_NAME = 'devflow_refresh_token';

export function resolveCookieSameSite(): 'lax' | 'strict' | 'none' {
  if (env.COOKIE_SAME_SITE) {
    return env.COOKIE_SAME_SITE;
  }
  return env.NODE_ENV === 'production' ? 'none' : 'lax';
}

export function getRefreshTokenCookieOptions(): CookieOptions {
  const sameSite = resolveCookieSameSite();
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
  };
}

export function setRefreshTokenCookie(res: Response, token: string): void {
  res.cookie(REFRESH_TOKEN_COOKIE_NAME, token, getRefreshTokenCookieOptions());
}

export function clearRefreshTokenCookie(res: Response): void {
  res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, {
    ...getRefreshTokenCookieOptions(),
    maxAge: 0,
  });
}
