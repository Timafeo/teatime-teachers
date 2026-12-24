# Research: Public School Passthrough

## What the current system actually does

- **Decision**: Treat the live school copy as a LAN-only installation that already enrolls and reports health to `https://temp.teatimeteachers.com`. Public sharing must attach to that existing check-in. It must not open the school's LAN address to the internet.
- **Rationale**: The school installation currently publishes the app on the LAN bind and `127.0.0.1` only. The reporter inside the auto-updated app image enrolls, stores its credential on the secrets volume, and heartbeats every 60 seconds. `/admin/installations` already shows recent contact and application health. The school machine is remote, and the updater replaces only the `teatime` image. Compose files, the updater image, and host setup on that machine cannot be changed from here. The public VPS still updates by `git pull` and Compose rebuild, and Caddy currently serves only `temp.teatimeteachers.com`.
- **Alternatives considered**: Asking someone at the school to change Compose or open a firewall port. That is rejected because the machine is unattended and remote. Publishing the LAN port was rejected by the spec.

## School traffic must leave the school by an outbound tunnel

- **Decision**: Put a tunnel client in the auto-updated school image, beside the reporter. After the installation has a credential, the client opens an outbound authenticated connection to the public site and keeps it open. The public site never connects into the school network. Visitor requests travel back down that same connection to the local app.
- **Rationale**: The spec requires raw passthrough to the local deployment, and it forbids making the private local address reachable from the internet. A school machine behind ordinary outbound internet can still dial out. Putting the client in the app image is the only school-side change the current updater can deliver.
- **Alternatives considered**: A new Compose tunnel service, `frp`, or a host reverse tunnel. Those need school-machine setup changes the updater will not apply. Cloud-to-LAN inbound access was rejected. Fetching school HTML on the central site and re-rendering it was rejected because the spec forbids a rebuilt display.

## Path sharing needs a prefix-aware school app, not HTML rewriting on the cloud

- **Decision**: Keep `school.teatimeteachers.com/<name>` as the public address. The cloud gateway forwards the full path, including `/riss`, through the tunnel. The school image builds a second standalone web copy whose `basePath` is a unique placeholder. When a public name is assigned, the school starts that copy with the placeholder replaced by `/riss`, including client bundles, manifests, and RSC length prefixes. The LAN copy stays on port 3000 with no prefix, so local teachers keep the current address.
- **Rationale**: Next.js bakes `basePath` into the build. Teacher pages, `Link`, and static files all use root paths such as `/login` and `/_next/...`. If the cloud stripped `/riss` and forwarded `/login`, the browser would then ask `school.teatimeteachers.com/login`, which is not the shared school. Rewriting HTML and JavaScript on the central site would be the re-interpretation the spec forbids, and it would still miss client navigations. A second in-image server keeps LAN use unchanged and lets the public name be chosen after install.
- **Alternatives considered**: One Next process with a fixed `basePath`. That would move the LAN address under `/riss`. Subdomains such as `riss.school.teatimeteachers.com` would avoid the prefix problem, but this testing release must keep the path form. Cookie routing after the first `/riss` visit was rejected because later pages would leave the school name. Adding `next-runtime-basepath` is an acceptable implementation fallback if a first-party placeholder rewrite cannot keep RSC payloads valid.

## Manual browser paths must honour the same prefix

- **Decision**: Add one path helper used by `fetch`, form `action`s, and `window.location` changes. On the LAN copy the helper adds nothing. On the share copy it adds `/riss`. Next `Link` and redirects already follow `basePath`.
- **Rationale**: The current app calls `fetch("/api/auth/login")` and `window.location.assign("/dashboard")`. Next `basePath` does not rewrite those strings. Without the helper, sign-in on the shared address would leave the school prefix.
- **Alternatives considered**: Asking the cloud gateway to accept unprefixed `/api` and `/dashboard` for a school. That breaks as soon as two schools share the hostname, and it would mix school traffic with central-site paths.

## The public hostname is terminated by the existing Caddy, then a share gateway

- **Decision**: Point `school.teatimeteachers.com` at the existing VPS. Extend `deploy/Caddyfile` so that hostname reverse-proxies to a share gateway inside the central app container. The gateway looks up the first path segment, checks that the installation is named, recently in contact, healthy, and tunnel-connected, then copies the request and response bytes through the tunnel. It does not store bodies, passwords, keys, or school records. Unknown names, a missing name, and unhealthy schools get a plain unavailable page. The central teacher site stays on `temp.teatimeteachers.com`.
- **Rationale**: Caddy already owns 80 and 443 and can obtain a certificate for the new hostname. Health and name live in the existing Postgres database inside the central container. A gateway in that container can read those records without publishing Postgres. Byte copying is raw passthrough for this testing release. The spec allows the central forwarding path to read traffic in transit, and it forbids storing school contents.
- **Alternatives considered**: Letting Caddy proxy straight to a fixed tunnel port. Caddy cannot apply the health gate or name lookup by itself. Serving school pages from the Next app on `temp.teatimeteachers.com` was rejected because that would mix the central site with school visits and would re-display school pages.

## Naming, health, and serving state live on the existing installation record

- **Decision**: Add a nullable unique `public_name` to `local_installations`. Assignment is allowed only when the latest report is recent and `appHealth` is `healthy`. Serving is allowed only while that remains true and the tunnel is connected. The name stays assigned if health later fails; public serving pauses and resumes on the same name. Heartbeat responses change from an empty success to a small JSON body that tells the school its current public name, or that none is assigned.
- **Rationale**: The administrator already manages installations on `/admin/installations`. Reusing recent-contact and health rules keeps one meaning of "healthy". Returning the name on heartbeat lets the remote school learn a newly assigned name without a Compose change. The current heartbeat route returns 204 with no body, so the reporter must accept the new JSON success.
- **Alternatives considered**: A separate share table. That is unnecessary for one name per installation. Pushing the name only at enroll time was rejected because naming happens later. Leaving heartbeat as 204 would force a second poll route; one response is enough.

## Session cookies stay host-only on the school hostname

- **Decision**: Keep the local `APP_ORIGIN` as the LAN `http://` address. Session cookies remain `Secure` only when `APP_ORIGIN` is HTTPS, so LAN sign-in keeps working. On `school.teatimeteachers.com` the browser still stores the school session cookie for that host. Cookie `Path` on the share copy follows the public prefix. This testing hostname shares a parent site with Teatime Teachers; isolation waits for the later separate site.
- **Rationale**: If `APP_ORIGIN` were switched to the public HTTPS address, LAN HTTP sign-in would start requiring Secure cookies and fail. The spec accepts the parent-site cookie limit for this test.
- **Alternatives considered**: Setting `APP_ORIGIN` to the public share URL. That would break current LAN use. Sharing the central site cookie on `temp.teatimeteachers.com/riss` was rejected because the spec names `school.teatimeteachers.com`.

## Schema number

- **Decision**: Add `packages/db/sql/0020_public_school_share.sql` and the matching Drizzle field.
- **Rationale**: The entrypoint applies every `packages/db/sql/*.sql` file once, in filename order. `0019_local_installations.sql` is the current last installations migration.
- **Alternatives considered**: Editing `0019`. That file is already applied on the live databases.
