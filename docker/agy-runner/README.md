# docker/agy-runner

Isolated Linux Docker runner for the official `agy` CLI (>= 1.5.20).
Boundary: image, auth mount, and process isolation for `agy`. No Control Plane logic and no ICM layout.

Run these commands from this directory:

```bash
docker compose build
docker compose run --rm -it agy-runner agy
docker compose run --rm agy-runner /home/runner/verify.sh
```

The second command is the one-time interactive Google OAuth login. The token is stored in the gitignored `../../.gemini-auth` mount. The third command prints `agy --version` and the raw `agy usage --json` output.
