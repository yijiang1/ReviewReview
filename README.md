# ReviewReview

**Trace scientific ideas to early sources, and assess reviewer suitability.**

## Idea Origins MVP

The default **Trace an Idea** tab accepts a specific scientific claim, your meaning of origin (term, statement, demonstration, or formalization), and optional field or scope boundaries. Add an API key in Settings, then run the trace. The existing reviewer evaluation remains available in its own tab.

Each trace makes three provider calls: a web-assisted origin search, a second web-assisted search for earlier predecessors and competing claims, then a structured synthesis. Results include a chronological timeline, AI evidence paraphrases, citation links, reported date context, research gaps, and JSON export. Inputs are limited to 3,000 characters for the claim and 500 for boundaries. Reports stay in memory until reload; export JSON to retain a copy.

This MVP finds **research leads**, not proven priority. Citation IDs are checked against provider-returned metadata; the app does not independently retrieve and verify full texts, publication dates, passages, or citation chains. Search traversal is performed by the selected model, not a deterministic bibliography crawler. Unknown dates remain undated, unsupported leads are labeled, and absolute first-occurrence claims are not established. Existing provider/model availability must be checked with your account; model access or search errors are shown in the form.

Validation: mocked pipeline and data-validation tests cover origin tracing; no paid live-provider research was used during implementation.


## The Mission

Scientific peer review is the foundation of academic integrity. It ensures that published research is rigorously evaluated, fact-checked, and challenged by unbiased experts before it enters the global scientific record. 

However, the peer review system is currently under immense strain. Journal editors are overwhelmed with submissions, and finding suitable reviewers who are both deeply knowledgeable about the specific topic and completely free of conflicts of interest (COI) is a massive, time-consuming challenge. 

Too often, subtle conflicts of interest slip through the cracks—hidden co-authorships, past advisor-advisee relationships, or undocumented institutional overlap. Furthermore, reviewers are sometimes selected based on reputation rather than their recent, concrete publication history in the paper's specific sub-field.

**ReviewReview** was built to bring unprecedented transparency and efficiency to this process. 

By combining the reasoning capabilities of large language models with real-time web search and open bibliometric data (via OpenAlex), ReviewReview acts as an expert academic genealogy investigator. 

In seconds, it can:
1. **Assess Expertise:** By pulling an editor-confirmed reviewer's recent publication record directly from OpenAlex and mapping their abstract concepts against the submitted paper.
2. **Investigate Potential Conflicts:** By researching the academic tree—checking for shared PhD advisors, postdoc supervisors, co-authorships, and institutional overlap between the reviewer and every author on the paper.
3. **Ensure Integrity:** By providing a clear, structured score and recommendation to the journal editor, empowering them to make confident, unbiased decisions.

Our goal is to protect the integrity of the scientific process by ensuring that every paper is reviewed by the right person, for the right reasons.

---

## How to use locally

ReviewReview runs locally in your browser. API keys are persisted in browser localStorage and sent directly to the selected provider, without a ReviewReview backend. localStorage is not encrypted storage. Manuscript excerpts are sent to your selected AI provider for analysis; researcher names and public academic context are used for web research.

1. Clone the repository
2. Install dependencies: `npm install`
3. Run the application: `npm run dev`
4. Open the local link in your browser.
5. In the settings panel, enter an API key for Anthropic, OpenAI, or Google Gemini.
6. Upload a paper PDF or paste text, then enter the candidate reviewer's full name and optionally their affiliation. You can supply the complete author list (one per line) instead of relying on extraction.
7. Click **Find and confirm researchers**. Check the manuscript title and complete author list, inspect profile links, and explicitly select an OpenAlex profile or **Identity unresolved** for each person. Use **Edit paper or author list** to correct omissions or names. No profile is selected automatically.
8. Check whether the reviewer is a manuscript author, confirm the roster, and continue. A shared confirmed OpenAlex ID or editor-confirmed authorship stops the evaluation with a self-review rejection.
9. Review linked evidence, per-author investigation coverage, AI confidence, and limitations before using the recommendation. **Save as PDF** opens the browser print dialog; the report includes source URLs.

## Evidence and scoring

The report retains citation metadata from Anthropic, OpenAI, and Gemini, along with publications retrieved for the editor-confirmed reviewer. Each relationship and expertise finding references the retrieved source registry; invented source IDs are removed and flagged. **Source linked** means a source was cited, not that the claim has been independently verified. AI confidence describes the model's interpretation.

Scores are validated as finite numbers from 0 to 10 or `null` when unknown. The app derives verdicts and recommendations in code. A validated conflict score of 7 or higher forces **Not Recommended** with an overall score at most 3. An unresolved identity, uncertain manuscript authorship, incomplete author investigation, missing citations, or unknown score prevents an endorsement and produces **Needs Verification**. Unknown scores display as a dash, not zero. Expertise is assessed through relevant publications and methods, without comparing citation counts, h-index, prestige, or career stage against the authors.

PDF extraction covers the first 20 pages; AI manuscript input is limited to 60,000 characters. Check the complete roster, and add missing authors manually. Truncated AI output and malformed reports produce explicit errors. OpenAlex lookup failures are shown during confirmation, and publication/search failures are included as report limitations.

## Development checks

- `npm test` runs regression tests with mocked provider and OpenAlex responses; it does not make paid AI calls.
- `npm run lint` checks JavaScript and React code.
- `npm run build` creates the production bundle.

Live provider/model availability and account permissions still need checking with your own keys. Automated tests establish application behavior, not the factual accuracy of AI research.

Citation handling follows the [official OpenAI web search documentation](https://developers.openai.com/api/docs/guides/tools-web-search), [Anthropic web search documentation](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool), and [Gemini grounding documentation](https://ai.google.dev/gemini-api/docs/generate-content/google-search).

## GitHub Pages hosting

Website: https://yijiang1.github.io/ReviewReview/

The workflow in `.github/workflows/pages.yml` runs tests, lint, and the production build on each push to `main`, then publishes `dist` to GitHub Pages. The repository Pages source must be **GitHub Actions**. The workflow can also be run manually from Actions.

`npm run build:pages` builds with the `/ReviewReview/` URL base. The logo uses Vite’s base URL so navigation stays inside the hosted project. Local development still uses `npm run dev` at `/`.

Hosting is static: each visitor supplies their own provider key in Settings. No shared API key is included in the build or deployment workflow. Live provider access and research accuracy still require separate validation.
