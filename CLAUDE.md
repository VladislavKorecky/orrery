@README.md

# Documentation convention
- This file holds agent instructions only. Project information belongs in README.md (imported above) or docs/, never here.
- README.md is loaded into every session, so keep it a lean high-level overview. Details go in a topic file under docs/.
- docs/ files are not loaded automatically. Check the index in README.md and read what the task needs. When adding, removing, or renaming a doc, update the index that lists it.
- Docs describe the present. Git is the history: no change logs or "moved on…" prose; superseded docs are deleted, not archived.

# Workflow
- An older, archived version of Orrery exists. Never look at it: not its folder, repository, git history, or deployment. This version is designed from scratch.
- Tickets are GitHub Issues in this repository. Settle a ticket's open questions before building it, and record the answers in docs/.
