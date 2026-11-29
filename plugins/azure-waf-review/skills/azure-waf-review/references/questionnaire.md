# Questionnaire

`waf.mjs questionnaire --run <id>` writes `questionnaire.json` for every check whose chain ends at the questionnaire (the practice-only recommendations, and a check the collector could not read). Each item has an id (`Q-RE-Q-001`), the pillar, the WAF ids, the question in pt-BR and English and the allowed answers `yes`, `partial`, `no`, `unknown`, `not-applicable`, with an optional note.

The user answers in `questionnaire.answers.json`: `{"answers":[{"id":"Q-RE-Q-001","answer":"partial","note":"..."}]}`, or tells you in the conversation and you transcribe it with the answerer's role and the date. **You never infer an answer** and never fill one from the tenant data. An answer becomes a `statement` evidence capped at `reported` (Medium at most). An item without an answer is `not-verified:unanswered` and stays in `coverage.md` and in the report's decisions with its question text, so the client can answer later. After new answers, run `coverage` again.
