# Local school installation

This machine runs the same Teatime Teachers application as the public site, in local mode.

## Start

1. Install and start Docker Desktop.
2. Run:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-local.ps1
```

The script finds this machine’s LAN address, writes `deploy/local.env`, starts the app, updater, and Docker proxy, and prints the teacher URL.

Save keys at `http://localhost:3000`. Chrome will not lock a key on the LAN HTTP address. Teachers on other computers can still open the LAN URL after a key is saved on this machine.

If the repository is not already on the machine, the same script can download it first.

## What stays automatic

- The LAN address is discovered on each setup run.
- `deploy/local.env` is created or updated. Do not commit it.
- The app binds to the discovered LAN address, not `0.0.0.0`.
- If no published image is available yet, Compose builds the app from this copy.
- After a reboot, the containers start again if Docker starts on boot.

Registration on the public site is only needed later for remote status. Updates do not wait for it.

## Privileges

- The teacher-facing app cannot control Docker.
- The updater can pull images and recreate the app container through the Docker proxy.
- The proxy mounts the Docker socket. The app and updater do not.

## Updates

The updater reads the latest `main` commit from the public Git repository, pulls or builds that version, recreates only the app container, and rolls back if the new app fails its health check. It does not rewrite `deploy/local.env` and does not delete school volumes.

If the public site or the internet is unavailable, teachers can still use the LAN app.
