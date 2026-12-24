# Contract: School Outbound Tunnel

The school image opens the tunnel. The central share gateway accepts it. The school LAN address is not published.

## Connect

The school connects outbound to the central site, using the installation identity and credential already stored after enroll.

The central site accepts the connection only when:

- the deployment is central
- the installation identity exists and is not revoked
- the credential matches

A bad credential is refused. A new accepted connection from the same installation replaces the previous one.

## Carry

After connect, the gateway may send one visitor request down the tunnel. The school returns the local share-server response on the same tunnel. Bodies are forwarded, not stored.

If no share server is running because no public name is assigned, the school refuses forwarded visits. The gateway then shows the school as not available.

## Keepalive and drop

The school reconnects on its own after a drop. The gateway treats a missing tunnel as paused public serving, even if the last heartbeat was healthy.

## What the tunnel must not carry into storage

The gateway and tunnel logs may record installation identity, connect, disconnect, and HTTP status. They must not record passwords, keys, cookies, or request bodies.
