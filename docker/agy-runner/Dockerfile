FROM debian:bookworm-slim

# The package index is slow on some networks; apt's default HTTP timeout gives up early.
RUN printf 'Acquire::http::Timeout "300";\nAcquire::Retries "5";\n' > /etc/apt/apt.conf.d/99timeout \
    && apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
        bash \
        ca-certificates \
        curl \
        git \
        jq \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

RUN useradd --create-home --uid 1000 --shell /bin/bash runner

COPY --chown=runner:runner scripts/verify.sh /home/runner/verify.sh
RUN chmod 755 /home/runner/verify.sh

USER runner
ENV HOME=/home/runner

RUN bash -o pipefail -c 'curl -fsSL https://antigravity.google/cli/install.sh | bash'

ENV PATH="/home/runner/.local/bin:${PATH}"
ENV TERM="xterm-256color"

RUN set -eu; \
    command -v agy >/dev/null; \
    raw="$(agy --version)"; \
    printf '%s\n' "$raw"; \
    ver="$(printf '%s\n' "$raw" | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -n 1)"; \
    if [ -z "${ver}" ]; then \
      echo "agy --version did not report a semantic version" >&2; \
      exit 1; \
    fi; \
    if ! dpkg --compare-versions "${ver}" ge "1.5.20"; then \
      echo "agy ${ver} is below the required 1.5.20" >&2; \
      exit 1; \
    fi

WORKDIR /workspaces
