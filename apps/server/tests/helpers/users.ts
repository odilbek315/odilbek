import request from 'supertest';
import type { Express } from 'express';

export async function signup(app: Express, email: string, name = 'User') {
  const res = await request(app).post('/api/auth/register').send({ email, password: 'password123', name });
  return { token: res.body.data.accessToken as string, id: res.body.data.user.id as string, email };
}
export const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
