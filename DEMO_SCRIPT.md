# Loom demo (5 minutes)

Live site: https://talentlens-beta-dusky.vercel.app · Password for every account: `TalentLens!2026`

Sample files are in `docs/demo/`:

| File | Used by | For |
|---|---|---|
| `JD - Fraud and Risk Analyst - Northwind Payments.pdf` | Employer (Northwind) | Posting a new job |
| `CV - Kwame Mensah.pdf` | kwame@candidate.example | Applying to that job (strong fit) |
| `CV - Ama Owusu.pdf` | ama@candidate.example | CV check and practice |

## Before you record (about 20 minutes)

1. **Browser:** a clean Chrome profile at 1280×800, 100% zoom, light mode, notifications off. Allow the microphone for the site.
2. **Tabs, in this order** (each sign-in in its own window or profile, so you don't sign out and in on camera):
   1. Ama (candidate), signed in
   2. Northwind (employer), signed in as hiring@northwind.example
   3. Kwame (candidate), signed in
   4. The [TalentLens applicants](https://docs.google.com/spreadsheets/d/1MGWv6wJn6uYROx2LQ8SRRlm40nV5-eNwz5Jz3hXEpBE/edit) sheet
   5. Admin (admin@talentlens.example), signed in
3. **Make a finished report** so there's something to show in the report scene:
   1. As Northwind: Candidates → Ama Owusu (Data Analyst) → **Shortlist**.
   2. As Ama: My account → Applications → **Start interview**. Answer every question in text mode with real, specific answers (2–3 sentences each).
   3. Wait for the report. It shows under Northwind → Candidates → Ama, and the sheet row gets the interview score.
4. **Upload Ama's CV** under My account → CVs (`CV - Ama Owusu.pdf`), so it's ready for the CV check.
5. **Dry run once** without recording. The job analysis takes 20–40 s; you'll pause Loom over it.

Ama starts with 100 points. The video uses 60 (CV check 10, practice 50).

## Script

Use Loom's **pause** over any wait (job analysis, report generation). Keep each line short.

| Time | Screen | Do | Say |
|---|---|---|---|
| **0:00** | Home page (logged out, or Ama's tab) | Scroll the job board, filter Sector → Healthcare, then clear | "Hiring starts with a pile of CVs and a slow, uneven first round. Candidates rarely get to practise, or hear why they didn't move on. TalentLens fixes both sides." |
| **0:20** | Ama → Customer Success Lead → **Check my fit** | Pick her CV, run the check | "Ama is a data analyst. Before applying, she checks her fit. The Assistant scores her CV against this job and shows the gaps and the exact edits to make." |
| **0:45** | Ama → Data Analyst → **Practise** → device check → room | Start practice, let the welcome play, answer 2 questions **by voice** | "Now she practises for the real job. The Assistant is an expert in the field. It welcomes her, asks one short question at a time, listens without interrupting, and follows up on what she actually said." |
| **1:35** | *(pause Loom; finish the practice off camera; resume)* Practice feedback | Scroll the feedback | "She gets feedback per section: what went well and what to work on." |
| **1:55** | Northwind → **Post a job** → upload the Fraud and Risk Analyst JD | Upload; *(pause during analysis)*; show the result | "Now the employer. Kofi uploads a job description. The Analyst agent works out the field, an expert persona, the skills to test and the licences to verify." |
| **2:25** | Interview designer → **Publish** | Show the phases, then publish | "It designs a phased interview: conversation, spoken multiple-choice and a video scenario. Employers set skills, not fixed questions, so every candidate gets new questions on the same rubric." |
| **2:50** | Kwame → Fraud and Risk Analyst → **Apply** with `CV - Kwame Mensah.pdf` | Apply | "Kwame applies. His CV is screened against the job straight away." |
| **3:05** | The **sheet** tab | Wait a few seconds; the new **Fraud and Risk Analyst** tab appears with Kwame's row (fit score, band, CV link) | "Behind the scenes, TalentLens sends a signed event to n8n. n8n saves the CV to the employer's Google Drive and logs the applicant here, tagged by fit. No copy-paste." |
| **3:25** | Northwind → Candidates | Show Kwame ranked with his fit score; open Ama's **report** | "Every applicant is screened and ranked. Ama has done her live interview, and here's her report: a score per section, each backed by quotes from her answers." |
| **3:55** | Report → **Download PDF** → **Share with candidate** → **Create link** | Click through | "The employer can download it, or share a candidate-safe summary, so candidates finally hear back. People make the decision; the Assistant does the legwork." |
| **4:15** | Admin → **Clients and usage** → **AI agents** | Show cost per client, then the agents list | "Six agents run behind one gateway: Analyst, Interviewer, Evaluator, Reporter, Scenario writer and Job writer. Every call is costed per client, with a daily spend cap." |
| **4:40** | Toggle dark mode; narrow the window to phone width | | "It's mobile-first, works in dark mode, and installs like an app." |
| **4:50** | Home page | | "TalentLens: candidates prepare better, employers hire fairly. Try it with the logins in our plan doc." |

**Optional swap for 4:15 (if Claude.ai is connected):** in Claude, ask "Who are my strongest candidates for Fraud and Risk Analyst?" and show the answer coming from TalentLens through the connector.

## If something goes wrong

- **The sheet row doesn't appear within 15 s:** check n8n → Executions. Keep recording the employer scene and come back to the sheet.
- **The microphone doesn't pick up speech:** switch to text mode in the room; it's the same interview.
- **A step is slow:** pause Loom. Judges care about the flow, not the waiting.
