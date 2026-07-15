import type { VercelRequest, VercelResponse } from '@vercel/node';
import fs from 'fs';
import path from 'path';

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const filePath = path.join(process.cwd(), 'data', 'dummy.txt');

  let fileContent: string;
  try {
    fileContent = fs.readFileSync(filePath, 'utf-8');
  } catch (err) {
    console.error('File read failed', err);
    return res.status(500).json({ error: 'Could not read file' });
  }

  const { name } = req.body ?? {};

  return res.status(200).json({
    message: `Hello, ${name ?? 'stranger'}!`,
    fileContent,
    receivedAt: new Date().toISOString(),
  });
}