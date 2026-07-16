import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';

const requestSchema = z.object({
  resumeText: z.string().min(1),
  targetRole: z.string().min(1),
});

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;

const extractedResumeSchema = {
  type: 'object',
  properties: {
    roles: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          employer: { type: 'string' },
          durationMonths: { type: 'number', nullable: true },
          raw: { type: 'string' },
        },
        required: ['title', 'employer', 'durationMonths', 'raw'],
      },
    },
    skills: { type: 'array', items: { type: 'string' } },
    cuisines: { type: 'array', items: { type: 'string' } },
    stations: { type: 'array', items: { type: 'string' } },
    totalExperienceMonths: { type: 'number', nullable: true },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
  },
  required: ['roles', 'skills', 'cuisines', 'stations', 'totalExperienceMonths', 'confidence'],
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const start = Date.now();

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!GEMINI_API_KEY) {
    return res.status(500).json({ error: 'Missing GEMINI_API_KEY' });
  }

  const parsed = requestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid request body', details: parsed.error.flatten() });
  }
  const { resumeText, targetRole } = parsed.data;

  const prompt = `Extract structured resume data from the text below. Return ONLY data matching the schema. If a field is unclear, use null or empty array, don't guess.

Target role candidate applied for: ${targetRole}

Resume text:
"""
${resumeText}
"""`;

  try {
    const geminiRes = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: extractedResumeSchema,
        },
      }),
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      console.error('Gemini API error', errText);
      return res.status(502).json({ error: 'AI extraction failed' });
    }

    const geminiData = await geminiRes.json();
    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      return res.status(502).json({ error: 'Empty AI response' });
    }

    const extracted = JSON.parse(rawText);

    const usage = geminiData?.usageMetadata;
    const tokensUsed = usage?.totalTokenCount ?? 0;

    return res.status(200).json({
      extracted,
      meta: {
        modelUsed: 'gemini-2.0-flash',
        tokensUsed,
        latencyMs: Date.now() - start,
      },
    });
  } catch (err) {
    console.error('resume-analysis failed', err);
    return res.status(500).json({ error: 'Internal error' });
  }
}