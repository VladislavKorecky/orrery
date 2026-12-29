# Architecture

The technology stack is not chosen. This document holds the constraints that the choice has to meet.

## Shape

- An installable web app that runs in phone and desktop browsers.
- A server that stores the rocks, so that every device shows the same sky.
- One user.

Offline use is not required, since back-dating covers evenings without a connection. Unsaved rocks and edits are still kept on the device until the server confirms them.

## Data

The stored truth is the list of rocks and their properties, as listed in [Product](product.md#the-rock). The sky is a view computed from it, which keeps the layout replaceable without migrating data.

- Each rock also has a permanent ID, created on the device when it is added, and a version that changes with every edit. Two add requests are the same when they carry the same ID.
- Drawings are stored as strokes plus a fill setting, not as images. They stay sharp at any zoom and can be restyled later.
- Generated shapes are stored in the same form as drawn ones, so they do not change when the generator does.
- The slot is stored with the rock, because it cannot be derived from the date. The server allocates it atomically.
- The date is a calendar date. The device works it out from its own clock and the 04:00 boundary, because the server's time zone may differ.
- Dates and slots are both unique, and repeating the same add request has no further effect. A different add for a taken date, or an edit based on an outdated version, is reported as a conflict and never overwrites silently.
- Undoing a new rock frees its date and slot, but the server remembers its ID as undone, so a delayed retry of the original add cannot bring it back. Undo is refused if the rock has been edited or another rock has been added in the meantime, so slots never have holes.

The rocks cannot be recreated if lost, so backup and a tested restore are part of the first release.

## Hosting

The server runs on a home NAS whose Docker interface only accepts a pasted Compose file:

- There is no shell, no build context and no way to upload additional files.
- Images must be available for `linux/amd64`.
- Setup and migrations run at container start and must be safe to repeat.
- Secrets are filled in when the Compose file is pasted. The committed copy contains only empty placeholders.
- TLS is terminated by an existing reverse proxy in front of the container.
- Irreplaceable data lives in a bind mount. Backups are consistent snapshots or exports, never copies of live database files, and restoring must work without a shell.

This repository is private, so the NAS needs either credentials to fetch the code or a prebuilt image from a registry it can access.

## Security

Notes are personal. The app requires a login, and nothing on the server is readable without it. Unsaved work kept on a device is shown only after login, and logging out warns before discarding it. Notes, secrets and database files never enter this repository.

## Open questions

- Which rendering approach, frontend, backend and database?
- How does the single user log in, and how long does a session last?
- How does the code reach the NAS?
- Where do backups go, and how often?
