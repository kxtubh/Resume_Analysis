// api/hello.ts
import type { VercelRequest, VercelResponse } from '@vercel/node';

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { name } = req.body ?? {};

  return res.status(200).json({
    message: `Hello, ${name ?? 'stranger'}!`,
    receivedAt: new Date().toISOString(),
  });
}