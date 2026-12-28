# Loom demo (5 minutes)

Live site: https://talentlens-beta-dusky.vercel.app · Password for every account: `TalentLens!2026`

The video covers four things, in this order:

| Part | Time | What |
|---|---|---|
| 1 | 0:00–0:35 | Who it is for and the problem |
| 2 | 0:35–1:20 | What we built |
| 3 | 1:20–4:15 | Live walkthrough of the main flow |
| 4 | 4:15–5:00 | What we would add next |

Sample files are in `docs/demo/`:

| File | Used by | For |
|---|---|---|
| `JD - Fraud and Risk Analyst - Northwind Payments.pdf` | Employer (Northwind) | Posting a new job |
| `CV - James Walker.pdf` | james@candidate.example | Applying to that job (strong fit) |
| `CV - Emily Carter.pdf` | emily@candidate.example | CV check and practice |

Northwind already has sample hiring activity on its four existing jobs: 18 applicants and 9 finished interviews with reports. You don't need to prepare a report yourself.

## Before you record (about 10 minutes)

1. **Browser:** a clean Chrome profile at 1280×800, 100% zoom, light mode, notifications off. Allow the microphone for the site.
2. **Tabs, in this order** (each sign-in in its own window or profile, so you don't sign in on camera):
   1. The [TalentLens plan](https://docs.google.com/document/d/11E7GbuDaAr8TfcbOlOBhBj8Yy_8nyhkU1y0HZ05uHn8/edit?usp=sharing) doc, scrolled to "Connectors, integrations and MCP"
   2. Northwind (employer), signed in as hiring@northwind.example
   3. James (candidate), signed in
   4. The [TalentLens applicants](https://docs.google.com/spreadsheets/d/1MGWv6wJn6uYROx2LQ8SRRlm40nV5-eNwz5Jz3hXEpBE/edit) sheet
   5. Emily (candidate), signed in
   6. Admin (admin@talentlens.example), signed in, on Clients and usage
3. **Dry run once** without recording. Reading the job description takes 20–40 s, and drafting the interview a few seconds more; pause Loom over both.

Emily starts with 100 points. The video uses 60 (CV check 10, practice 50).

## Script

Use Loom's **pause** over any wait. Keep each line short.

### Part 1 · Who it is for and the problem (0:00–0:35)

| Time | Screen | Do | Say |
|---|---|---|---|
| **0:00** | Home page (job board) | Scroll slowly | "TalentLens is for hiring managers at small and mid-sized companies who hire without a big recruiting team, and for the job seekers applying to them." |
| **0:15** | Same | Pause on a job card | "For managers, the first round is slow and inconsistent: a pile of CVs, then screening calls with different questions for each person. Good candidates are missed. And candidates rarely get to practise for a role, or hear why they didn't move on." |

### Part 2 · What we built (0:35–1:20)

| Time | Screen | Do | Say |
|---|---|---|---|
| **0:35** | Plan doc → "Connectors, integrations and MCP" | Scroll the section | "We built an Assistant that runs a fair first-round interview for every applicant. It reads the job description, designs the interview, screens CVs, interviews by voice, and writes an evidence-backed report. People make the decision." |
| **0:55** | Admin → **AI agents**, then **Clients and usage** | Show the agent list, then the cost per client | "Under the hood: six agents behind one gateway that costs every call per client and caps daily spend. n8n automates Google Drive and Sheets, and TalentLens is also an MCP server, so a manager can ask Claude or ChatGPT about their candidates." |

### Part 3 · Live walkthrough of the main flow (1:20–4:15)

| Time | Screen | Do | Say |
|---|---|---|---|
| **1:20** | Northwind → **Post a job** → upload the Fraud and Risk Analyst JD | Upload; *(pause during analysis)*; show the result | "Michael at Northwind Payments uploads a job description. The Assistant works out the field, an expert persona, the skills to test and the licences to verify." |
| **1:45** | **Design the interview** → designer | *(pause while it drafts)*; show the phases | "One click and the interview is drafted: conversation, spoken multiple-choice and a video scenario, each with a rubric. He can edit anything or redraft. Employers set skills, not fixed questions, so every candidate gets new questions at the same difficulty." |
| **2:10** | **Publish** | Publish | "Publish, and it's live on the job board." |
| **2:20** | James → Fraud and Risk Analyst → **Apply** with `CV - James Walker.pdf` | Apply | "James applies with his CV. It's screened against the job straight away." |
| **2:35** | The **sheet** tab | Wait a few seconds; the **Fraud and Risk Analyst** tab appears with James's row | "Behind the scenes, a signed event goes to n8n. n8n saves his CV to Northwind's Google Drive and logs him here with his fit score. No copy-paste." |
| **2:55** | Northwind → **Jobs** → Senior Backend Engineer tab | Show the pipeline counts, the ranked list, then the **Interviewed** table | "Here's a role that's further along. Every applicant is screened and ranked by fit. Shortlisted candidates take the interview by voice, and the Interviewed list shows each result at a glance." |
| **3:15** | **View report** on Arjun Mehta | Summary, then the **Evidence** tab, then **Transcript** | "Each section is scored against its rubric, and every score is backed by quotes from what the candidate actually said." |
| **3:40** | Report → **Share with candidate** → **Create link** | Click through | "The manager can download the report or share a candidate-safe summary, so candidates finally hear back." |
| **3:50** | Emily → Data Analyst → **Practise** → room | Let the welcome play, answer one question **by voice** | "And candidates can practise for a real job first. The Assistant is an expert in the field. It asks one question at a time and follows up on what she said, then gives her feedback before the real interview." |

### Part 4 · What we would add next (4:15–5:00)

| Time | Screen | Do | Say |
|---|---|---|---|
| **4:15** | Northwind → **Jobs** | Stay on the pipeline | "Next, we'd add: connections to the hiring systems companies already use, like Greenhouse and Workday, so results flow straight in." |
| **4:25** | Same | | "Team review, so several interviewers can score the same candidate and compare notes." |
| **4:35** | Same | | "A fairness dashboard that checks scores across groups, so employers can show their process is fair." |
| **4:45** | Same | | "And WhatsApp and SMS reminders, so candidates in any market never miss an interview." |
| **4:52** | Home page | | "TalentLens: candidates prepare better, employers hire fairly. Try it with the logins in our plan doc." |

**Optional swap for 2:55 (if Claude.ai is connected):** in Claude, ask "Who are my strongest candidates for Senior Backend Engineer?" and show the answer coming from TalentLens through the connector.

## If something goes wrong

- **The sheet row doesn't appear within 15 s:** check n8n → Executions. Carry on with the Jobs page and come back to the sheet.
- **The interview isn't drafted when the designer opens:** click **Draft the interview**.
- **The microphone doesn't pick up speech:** switch to text mode in the room; it's the same interview.
- **A step is slow:** pause Loom. Judges care about the flow, not the waiting.
