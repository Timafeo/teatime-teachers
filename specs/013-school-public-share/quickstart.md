# Quickstart: Public School Passthrough

Prove that a healthy checked-in school copy can be named, opened from outside the school at `https://school.teatimeteachers.com/riss`, paused when health or contact fails, and restored on the same address. Contracts are in [contracts/](./contracts/). Records are in [data-model.md](./data-model.md).

This feature is not done until the cycle below has been demonstrated in a browser.

## Before

1. The central site is `https://temp.teatimeteachers.com`, with a Teatime administrator who can open `/admin/installations`.
2. The school copy is enrolled and recently reporting as healthy.
3. DNS for `school.teatimeteachers.com` points at the same VPS as the central site. Caddy cannot obtain a certificate for that hostname until this DNS record exists.
4. After deploy, Caddy can obtain a certificate for `school.teatimeteachers.com`.
5. The school machine has taken the new app image. No one needs to change school Compose files.
6. A browser outside the school network is available. A LAN browser is also available.

## Name a healthy school

1. Sign in as Teatime administrator and open `/admin/installations`.
2. Confirm the school installation is recently in contact and healthy.
3. Assign the public name `RISS`.
4. Confirm the page shows `https://school.teatimeteachers.com/riss`.
5. Try to assign a name to an installation that is not healthy, and confirm it is refused.
6. Sign out, then sign in as a teacher, and confirm the sharing controls are hidden.

## Open the shared school

1. From outside the school network, open `https://school.teatimeteachers.com/riss`.
2. Confirm the browser stays on that hostname and under `/riss`.
3. Open sign-in, sign in with an account that exists on the local school copy, and complete one ordinary signed-in action.
4. Confirm the local school recorded that use.
5. Confirm the central site did not keep the password or school records from the visit.
6. On the LAN, open the existing local address and confirm sign-in still works.
7. Open `https://school.teatimeteachers.com/` and an unknown name, and confirm neither serves a school.
8. Open `https://temp.teatimeteachers.com` and confirm the central site still works.

## Pause and restore

1. Stop the school application, or interrupt its reports, and wait up to 5 minutes.
2. Open `https://school.teatimeteachers.com/riss` and confirm the visitor is told the school is not available.
3. On `/admin/installations`, confirm the name is still assigned and the address is not serving.
4. Restore the school application and wait until it is healthy and recently in contact, with the tunnel connected.
5. Open the same `/riss` address and confirm the school serves again without assigning the name a second time.

## Withdraw

1. Withdraw the public name.
2. Confirm `/riss` no longer serves the school.
3. Confirm LAN sign-in and school data are unchanged.
