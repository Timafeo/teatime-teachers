# Data Model: Public School Passthrough

## Local installation

Existing record of one school copy that enrolls and reports to the central site.

| Field | Meaning |
| --- | --- |
| Identity | Persistent installation id |
| Label | Enrollment label, currently the local `APP_ORIGIN` |
| Credential hash | Proves heartbeats and the tunnel belong to this installation |
| Public name | Optional unique share name, stored lowercase |
| Created / revoked | Existing lifetime fields |

Validation:

- Public name, when present, matches `^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$`.
- Input is trimmed and lowercased before that check. `RISS` becomes `riss`.
- A public name may be assigned only when the latest report is recent and application health is `healthy`.
- Two installations cannot hold the same public name.
- Withdrawing a name sets it back to empty. Renaming replaces it if the new name is unused and valid.

## Latest status report

Existing latest heartbeat for one installation. Sharing reuses:

| Field | Sharing use |
| --- | --- |
| Received at | Recent if within the existing 5 minute missed-report window |
| Application health | Must be `healthy` to assign a name and to serve the public path |

No school records, passwords, or keys are added to this report.

## Tunnel session

Live outbound connection from one installation to the central share gateway. Not stored as school content.

| Field | Meaning |
| --- | --- |
| Installation identity | Which school copy is connected |
| Connected at | When the current tunnel came up |
| Last activity | Last forwarded request or keepalive |

Rules:

- The tunnel authenticates with the same installation identity and credential as heartbeats.
- A second connection from the same installation replaces the first.
- If the process or network drops, the session is gone until the school reconnects.
- Tunnel state is operational only. Request and response bodies are not written to the database.

## Public serving state

Derived, not a separate stored school record.

| State | Meaning |
| --- | --- |
| Unnamed | No public name. The public hostname does not serve this installation. |
| Named, serving | Name assigned, recent healthy report, tunnel connected. |
| Named, paused | Name assigned, but contact is stale, the app is not healthy, or the tunnel is down. |
| Unknown name | Visitor asked for a name that is not assigned. |

State changes:

- Unnamed → Named, serving: administrator assigns a valid name while the installation is healthy and recently in contact. Serving also needs the tunnel.
- Named, serving → Named, paused: missed-report window passes, health is not healthy, or the tunnel drops.
- Named, paused → Named, serving: the same name remains, and health, recent contact, and the tunnel are all back.
- Named → Unnamed: administrator withdraws the name.
- Named `riss` → Named `other`: administrator replaces the name. The old path stops. The new path follows the same serving rules.

## Shared visit

One visitor using `https://school.teatimeteachers.com/<name>/...`.

- The school installation holds sign-in and school data.
- The central site may carry the bytes for this testing release.
- The central site must not store the visit body, password, keys, or school records.
- Local LAN visits continue to use the existing local address and are not shared visits.

## Relationships

- One local installation has at most one public name.
- One local installation has at most one latest status report.
- One local installation has at most one live tunnel session.
- Public serving requires the installation, its latest report, and a live tunnel.
