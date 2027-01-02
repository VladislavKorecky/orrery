# Architecture

## Stack

- **Language:** TypeScript throughout.
- **Interface:** Svelte.
- **Sky:** WebGL 2, without a graphics library (see [Sky](sky.md#performance)).
- **Server:** a small Node server that also serves the built interface.
- **Database:** SQLite, a single file in the data folder.

Everything runs in one container.

## Shape

- An installable web app that runs in phone and desktop browsers.
- A server that stores the rocks, so that every device shows the same sky. The app loads them again whenever it comes back into view.
- One user.

The app is installed from the browser: "Add to Home Screen" on the phone, "Install" on a computer. Browsers check the page for a new version every time it is opened. An installed app may stay open for weeks, so every build has a version, which the page carries and the server names with every answer. When the app comes back into view and nothing is going on or unsaved, it loads a newer one by itself.

Offline use is not required, since back-dating covers evenings without a connection. Unsaved rocks are still kept on the device until the server confirms them: a list in the browser's storage, in which each rock has its ID, so that several can wait and two open windows do not disturb each other.

## Data

The stored truth is the list of rocks and their properties, as listed in [Product](product.md#the-rock). The sky is a view computed from it, which keeps the layout replaceable without migrating data.

- Each rock also has a permanent ID, created on the device when it is added, and a version that changes with every edit. Two add requests are the same when they carry the same ID.
- A shape is stored as its cleaned-up outline, a vector path, not as an image. It stays sharp at any zoom. The line as it was originally drawn is stored beside it, so that the clean-up can be improved later.
- Generated shapes are stored in the same form as drawn ones, so they do not change when the generator does.
- The slot is stored with the rock, because it cannot be derived from the date. The server allocates it atomically.
- The date is a calendar date. The device works it out from its own clock and the 04:00 boundary, because the server's time zone may differ.
- Dates and slots are both unique, and repeating the same add request has no further effect. A different add for a taken date, or an edit based on an outdated version, is reported as a conflict and never overwrites silently.
- Undoing a new rock frees its date and slot, but the server remembers its ID as undone, so a delayed retry of the original add cannot bring it back. Undo is refused if another rock has been added in the meantime, so slots never have holes, or if it is based on an outdated version of the rock.
- The device works out the 04:00 at which undo ends and sends it with the add request. The server stores it and refuses a later undo.

The database is `orrery.db` in the folder given by `DATA_FOLDER`, which is `data/` in the repository unless set. Migrations run when the server starts.

| Request | Effect |
|---|---|
| `GET /api/rocks` | All rocks in the order they were added |
| `POST /api/rocks` | Adds a rock; repeating it returns the rock as it is now |
| `PUT /api/rocks/:id` | Replaces the content of a rock at the given version |
| `DELETE /api/rocks/:id?version=` | Undoes the newest rock |
| `POST /api/session` | Logs in with the password |
| `DELETE /api/session` | Logs out |

Everything but logging in and `GET /api/health` needs a session. A conflict is answered with status 409, its reason and, if there is one, the stored rock that is in the way.

The rocks cannot be recreated if lost. Automatic backup and a tested restore follow after the first release; until then the data folder on the NAS is the only copy.

## Hosting

The server runs on a home NAS whose Docker interface only accepts a pasted Compose file:

- There is no shell, no build context and no way to upload additional files.
- Images must be available for `linux/amd64`.
- Setup and migrations run at container start and must be safe to repeat.
- Secrets are filled in when the Compose file is pasted. The committed copy contains only empty placeholders.
- TLS is terminated by an existing reverse proxy in front of the container.
- Irreplaceable data lives in a bind mount. Backups are consistent snapshots or exports, never copies of live database files, and restoring must work without a shell.

This repository is meant to be public, so the NAS needs no credentials. GitHub Actions builds the image and publishes it to GitHub's container registry, and the Compose file refers to it.

The app is reachable from the internet over HTTPS. Deploying and updating it is described in [Operations](operations.md).

## Security

Notes are personal. The app requires a login, and no rock or note is readable without it. The login is a single password of at least eight characters, given to the server as `PASSWORD` and set as a secret in the Compose file. A session lasts one year and renews with every visit. Changing the password ends all sessions.

After ten failed attempts in a row, one more is possible every minute, and a right password has to wait as well. The limit is shared by all devices, because the addresses seen behind a proxy cannot be trusted. Someone guessing can therefore delay a new login, but not devices that are already logged in.

The session is a cookie that scripts and other websites cannot use. The reverse proxy has to send `X-Forwarded-Proto`, so that the cookie is limited to HTTPS. The page may only load its own files.

Unsaved work kept on a device is shown only after login, and logging out warns before discarding it. Notes, secrets and database files never enter this repository.

## Open questions

- Where do backups go, and how often?
