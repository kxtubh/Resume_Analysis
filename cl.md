# Résumé Analysis Module — Technical Spec

## What this feature does

When a candidate applies, they can optionally upload a résumé to speed up filling out their profile. This module reads that résumé's text and turns it into structured data — their roles, employers, skills, cuisines, and stations — that gets saved to their profile automatically instead of them typing it all in by hand.

It also checks that data against what the candidate claims elsewhere, and flags anything that looks inconsistent (e.g. someone claims "5 years experience" but their listed jobs only add up to 2 years) so the AI interview can ask about it later.

**One important naming rule**: the product never calls this a "CV" or "résumé" to the candidate — everywhere a candidate might see text, call it their "profile" or "professional profile." Internally in the code, calling files/functions `resumeAnalysis` etc. is completely fine.

**Uploading a résumé is optional.** Most candidates will build their profile by filling in a guided form (someone else is building that part). This module only handles the case where they choose to upload a résumé to save time.

---

## What's already handled — don't rebuild these

- **No OCR needed.** The frontend already extracts plain text from the uploaded résumé (PDF/image) before it ever reaches this module. You always receive plain text, never a file.
- **The AI/LLM connection already exists.** There's already a working Gemini API key and account set up for this project. Reuse it — don't set up a new AI provider or new credentials.
- **Follow the existing code patterns** in the codebase rather than inventing new ones:
  - Use `zod` for validating input (there are existing examples in `helpers.ts`).
  - Use the existing error-handling style (`CustomError` classes in `classes.ts`) instead of plain `throw new Error(...)`.
  - Name and structure your files the way existing action files are structured (e.g. `f2fActions.ts`) — same pattern, new file.

---

## The one endpoint you're building

Everything below lives inside a single API endpoint. Don't split it into multiple endpoints — the frontend calls one thing and gets one result back.

```
POST /api/candidates/:candidateId/resume-analysis

Request body:
{
  "resumeText": string,   // plain text, already extracted by the frontend
  "targetRole": string    // the role the candidate is applying for
}

Response body:
{
  "extracted": ExtractedResume,      // raw extraction, see below
  "normalized": NormalizedResume,    // mapped onto the standard role/skill list
  "flags": InconsistencyFlag[],      // anything that looks off, for the interview to probe
  "meta": { "modelUsed": string, "tokensUsed": number, "latencyMs": number }
}
```

Save this same JSON to the candidate's résumé record in the database — the API response and what you store should be identical, not two different formats.

---

## Step 0: Build the role & skill list first

Before writing any extraction logic, you need a fixed list of roles and their expected skills to work against — otherwise "normalize the data" has nothing to normalize *to*.

The roles are already decided (don't change these):

- **Kitchen**: Commis III → Commis II → Commis I → DCDP → CDP → Sous Chef → Chef de Cuisine
- **Service**: Steward → Senior Steward → Captain → Restaurant Manager
- **Bar**: Bartender

What's *not* decided yet: what skills, cuisines, and stations belong to each of those roles. That's your first deliverable — a simple JSON or TypeScript file mapping each role to its expected skills (e.g., what does "knife skills" mean for a Commis I vs. a CDP?). Get this reviewed and approved before building the rest, since everything downstream depends on it being right.

---

## Step 1: Extract structured data from the résumé text

Send the résumé text to the AI model and ask it to return structured JSON (use the model's built-in JSON/structured-output mode — don't try to parse free-text responses with regex, it breaks easily).

Target shape:

```ts
interface ExtractedResume {
  roles: { title: string; employer: string; durationMonths: number | null; raw: string }[];
  skills: string[];
  cuisines: string[];
  stations: string[];        // e.g. "grill", "pastry", "pass"
  totalExperienceMonths: number | null;
  confidence: "high" | "medium" | "low";
}
```

Before calling this done: test it against 15–20 real or realistic résumés with messy formatting, missing dates, or non-English text mixed in — not just a couple of clean examples.

---

## Step 2: Normalize the extracted data

Take the free-text skills/cuisines/stations from Step 1 and map each one onto the fixed list from Step 0. Simplest way to do this: another AI call — give it the extracted list plus the fixed list, and ask it to match each item or return "no match." Don't build a separate similarity-search system for this — it's unnecessary complexity for now.

Keep both the raw extraction *and* the normalized version in your final output — you'll want the raw version for debugging when normalization gets something wrong.

---

## Step 3: Flag inconsistencies

Build this after Steps 1 and 2 are solid, not before. This part doesn't need AI — it's just checks you can compute directly:

- Does claimed total experience roughly match the sum of individual job durations?
- Does a claimed skill (e.g. "Pastry Chef") have any supporting job history?
- Are there gaps or overlaps in dates that don't make sense?

Output:
```ts
flags: { type: string; detail: string; severity: "low" | "medium" | "high" }[]
```

Important: these flags are just information for later (the AI interview will use them to ask better questions) — this step should never reject or block a candidate.

---

## Things to keep in mind while building

- **Cost**: AI calls cost money per request — don't default to the most expensive model setting for what's a fairly mechanical extraction task. Log how many tokens each request uses so cost is visible early, not discovered later.
- **Fairness**: make sure messy formatting or non-standard spelling (which can correlate with a candidate's background/region) doesn't quietly produce worse results for some candidates than others. Worth specifically testing for in your 15–20 résumé test set.
- **Speed**: this runs while the candidate is actively signing up, so it needs to feel fast. Measure the actual end-to-end time and keep an eye on it.

---

## Not part of this task

- Uploading/storing files or OCR — already done by the frontend.
- The guided profile-builder form (a different, bigger feature someone else owns).
- The AI interview and the final scoring system — separate features that will *use* your output, but you're not building them.
- Assessments, tests, or role simulations — these don't exist in the product yet, don't design around them.
- Choosing a different AI provider or setting up new credentials.

---

## Suggested order of work

1. Build and get approval on the role/skill list (Step 0) — do this first, in a quick review with your manager.
2. Build extraction (Step 1), test against 15–20 real résumés.
3. Build normalization (Step 2).
4. Build inconsistency flagging (Step 3).
5. Wire it all together into the one endpoint above, save results to the database, confirm it works end-to-end.

Show your work at the end of each step rather than doing all five and showing up with one big pull request at the end.
