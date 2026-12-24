import type { Request, Response } from 'express';

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}
export const ok = (res: Response, data: unknown, status = 200) => res.status(status).json({ data });

export function param(req: Request, name = 'id'): string {
  const v = req.params[name];
  if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/i.test(v)) throw new HttpError(404, 'NOT_FOUND', 'Not found');
  return v;
}
