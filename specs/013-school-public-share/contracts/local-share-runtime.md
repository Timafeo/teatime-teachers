# Contract: Local Share Runtime

These behaviours ship inside the auto-updated school image. They must not require a Compose or updater change on the remote school machine.

## Two local web listeners

| Listener | Who uses it | Prefix |
| --- | --- | --- |
| Port 3000 | LAN teachers, published as today | None |
| Share listener, not published on the LAN | Tunnel client only | `/<public-name>` |

LAN health checks stay on `http://127.0.0.1:3000/api/health`.

## Learning the public name

Each successful heartbeat returns the currently assigned public name, or an empty name. The reporter stores that value on the secrets volume. When a name appears or changes, the share listener starts or restarts with that prefix. When the name is cleared, the share listener stops.

## Prefix

The share listener serves the same school app under `/<public-name>`. Links, static files, sign-in, and later pages stay under that prefix. Manual `fetch`, form posts, and location changes use the same prefix.

## Tunnel client

When the installation has a credential, the tunnel client connects outbound to the central site and forwards accepted visits to the share listener. It reconnects after failure. It does not open a public inbound port.

## Unchanged local rules

- `DEPLOYMENT_MODE=local`
- Billing off
- No Stripe secret
- LAN bind unchanged
- School data and secrets volumes unchanged
- Personal keys stay in the browser
- School keys stay on egress
