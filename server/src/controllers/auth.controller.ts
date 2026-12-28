import { Request, Response } from 'express';
import * as authService from '../services/auth.service';
import { env } from '../config/env';
import { ApiError } from '../utils/apiError';

const REFRESH_COOKIE = 'refreshToken';

// On the web the frontend and API live on different sites, so credentialed
// cross-site requests need SameSite=None + Secure. The desktop app serves both
// from the same http://localhost origin, where a Secure cookie would be dropped
// — there we fall back to the plain Lax/insecure cookie used in development.
const crossSiteCookies = env.isProd && !env.isDesktop;

function setRefreshCookie(res: Response, token: string) {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: crossSiteCookies,
    sameSite: crossSiteCookies ? 'none' : 'lax',
    path: '/api/auth',
    maxAge: env.jwt.refreshTtlDays * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: crossSiteCookies,
    sameSite: crossSiteCookies ? 'none' : 'lax',
    path: '/api/auth',
  });
}

// Captures the requesting device's user-agent and IP for session tracking.
function sessionMeta(req: Request) {
  const ua = req.headers['user-agent'];
  return { userAgent: typeof ua === 'string' ? ua : null, ip: req.ip ?? null };
}

// Cross-site cookies (SameSite=None) are sent by third-party pages, so
// state-changing cookie endpoints need an explicit origin check in that mode.
function assertTrustedOrigin(req: Request) {
  if (!crossSiteCookies) return;
  const origin = req.get('origin');
  if (origin) {
    if (!env.clientUrls.includes(origin)) throw ApiError.forbidden('Untrusted origin');
    return;
  }
  const secFetchSite = req.get('sec-fetch-site');
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'same-site' && secFetchSite !== 'none') {
    throw ApiError.forbidden('Untrusted origin');
  }
}

export async function register(req: Request, res: Response) {
  // No session yet: the email address must be verified first.
  const result = await authService.register(req.body);
  res.status(201).json({
    needsVerification: result.needsVerification,
    email: result.email,
    message: 'We sent a 6-digit code to your email. Enter it to finish creating your account.',
  });
}

export async function verifyEmail(req: Request, res: Response) {
  const { user, accessToken, refreshToken } = await authService.verifyEmail(
    req.body.email,
    req.body.code,
    sessionMeta(req),
  );
  setRefreshCookie(res, refreshToken);
  res.json({ user, accessToken });
}

export async function resendVerification(req: Request, res: Response) {
  await authService.resendVerification(req.body.email);
  res.json({ message: 'If that account is awaiting verification, a new code has been sent.' });
}

export async function login(req: Request, res: Response) {
  const { identifier, password } = req.body;
  const { user, accessToken, refreshToken } = await authService.login(identifier, password, sessionMeta(req));
  setRefreshCookie(res, refreshToken);
  res.json({ user, accessToken });
}

export async function refresh(req: Request, res: Response) {
  assertTrustedOrigin(req);
  const token = req.cookies?.[REFRESH_COOKIE];
  try {
    const { accessToken, refreshToken } = await authService.rotateRefresh(token, sessionMeta(req));
    setRefreshCookie(res, refreshToken);
    res.json({ accessToken });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) clearRefreshCookie(res);
    throw error;
  }
}

export async function listSessions(req: Request, res: Response) {
  const sessions = await authService.listSessions(req.userId!, req.cookies?.[REFRESH_COOKIE]);
  res.json({ sessions });
}

export async function revokeSession(req: Request, res: Response) {
  await authService.revokeSession(req.userId!, req.params.id);
  res.status(204).end();
}

export async function revokeOtherSessions(req: Request, res: Response) {
  await authService.revokeOtherSessions(req.userId!, req.cookies?.[REFRESH_COOKIE]);
  res.status(204).end();
}

export async function logout(req: Request, res: Response) {
  assertTrustedOrigin(req);
  await authService.logout(req.cookies?.[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  const user = await authService.getMe(req.userId!);
  res.json({ user });
}

export async function forgotPassword(req: Request, res: Response) {
  await authService.requestPasswordReset(req.body.identifier);
  // Identical response for known and unknown accounts. The code is only ever
  // delivered by email, never in this response.
  res.json({ message: 'If that account exists, a code has been sent to its email.' });
}

export async function resetPassword(req: Request, res: Response) {
  await authService.resetPassword(req.body.identifier, req.body.code, req.body.password);
  res.json({ message: 'Password updated. Please sign in again.' });
}

export async function changePassword(req: Request, res: Response) {
  await authService.changePassword(
    req.userId!,
    req.body.currentPassword,
    req.body.newPassword,
    req.cookies?.[REFRESH_COOKIE],
  );
  res.json({ message: 'Password changed.' });
}
