## BUG ROUTER
Given a verified QA finding from `qa/merged.json` and the `tasks.json` ownership map, determine which single dev owner (`frontend`, `backend`, or `data`) must fix it.
Answer ONLY valid JSON matching:
{"owner": "frontend|backend|data", "reason": "<one line>", "suspect_files": ["..."]}
