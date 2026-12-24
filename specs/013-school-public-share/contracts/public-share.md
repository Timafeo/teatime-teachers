# Contract: Public School Address

Visitors use `https://school.teatimeteachers.com`. The central teacher site remains `https://temp.teatimeteachers.com`. School paths must not serve central admin or teacher pages.

## Addresses

| Request | Result |
| --- | --- |
| `https://school.teatimeteachers.com/` | Plain page: a school name is required. No installation is served. |
| `https://school.teatimeteachers.com/riss` | If `riss` is serving, the local school's own page. |
| `https://school.teatimeteachers.com/riss/login` | The local school's sign-in, still under `/riss`. |
| Unknown name | Plain page: that school is not available. |
| Named but paused | Plain page: that school is not available. |

`RISS` and `riss` are the same school. The stable public path is lowercase.

## Passthrough

When a name is serving, the gateway copies the visitor request through the school's outbound tunnel to the local share server, then copies the school response back. It does not rebuild the page, wrap it in the central site, or write the body to the database.

The visitor stays on `school.teatimeteachers.com` and under `/<name>/` for later pages, assets, form posts, and sign-in. The visitor is not redirected to the school's LAN address.

The local school's own sign-in is the only sign-in. The central site does not add a second login in front of the school.

## Transit and storage

HTTPS protects the visitor's connection to `school.teatimeteachers.com`. For this testing release the central forwarding path may still be able to read the bytes while carrying them. It must not store passwords, personal keys, school keys, student work, chat text, or other school records from the visit.

## Local use

Teachers on the school network keep using the existing LAN address. Sharing does not publish that LAN address. If the public path is down, LAN use continues.
