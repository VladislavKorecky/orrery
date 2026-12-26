# Architecture

The technology stack is not chosen. This document holds the constraints that the choice has to meet.

## Shape

- An installable web app that runs in phone and desktop browsers.
- A server that stores the rocks, so that every device shows the same sky.
- One user.

Offline use is not required. Back-dating covers evenings without a connection.

## Data

The stored truth is the list of rocks and their properties, as listed in [Product](product.md#the-rock). The sky is a view computed from it, which keeps the layout replaceable without migrating data.

- Drawings are stored as strokes plus a fill setting, not as images. They stay sharp at any zoom and can be restyled later.
- Generated shapes are stored in the same form as drawn ones, so they do not change when the generator does.
- The slot is stored with the rock, because it cannot be derived from the date.
- The date is a calendar date, assigned using the 04:00 boundary.

The rocks cannot be recreated if lost, so backup and a tested restore are part of the first release.

## Hosting

The server runs on a home NAS whose Docker interface only accepts a pasted Compose file:

- There is no shell, no build context and no way to upload additional files.
- Images must be available for `linux/amd64`.
- Setup and migrations run at container start and must be safe to repeat.
- TLS is terminated by an existing reverse proxy in front of the container.
- Irreplaceable data lives in a bind mount, where it can be copied for backup.

This repository is private, so the NAS needs either credentials to fetch the code or a prebuilt image from a registry it can access.

## Security

Notes are personal. The app requires a login, and nothing is readable without it. Notes, secrets and database files never enter this repository.

## Open questions

- Which rendering approach, frontend, backend and database?
- How does the single user log in, and how long does a session last?
- How does the code reach the NAS?
- Where do backups go, and how often?
