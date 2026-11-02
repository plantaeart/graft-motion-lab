# Motion Lab as a chat app (Agent-For-Everyone UI on top of this repo's skills and recipes).
#   docker build -t motion-lab .
#   docker run --user "$(id -u):$(id -g)" -p 127.0.0.1:3000:3000 -v "$PWD:/repo" -v motion-lab-data:/data motion-lab
# The repo is mounted, so renders land in ./out on the host; --user keeps them owned by you.
# Python deps live in /venv, not ./.venv.
# shortcut: AFE_IMAGE defaults to a locally built image (`just docker-build` in agent-for-everyone); switch to the published tag once it exists.
ARG AFE_IMAGE=afe:dev
FROM ${AFE_IMAGE} AS afe

FROM python:3.14-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends \
	ffmpeg libcairo2-dev libpango1.0-dev pkg-config build-essential git ca-certificates fonts-dejavu \
	&& rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv
COPY --from=afe /afe /afe
ENV PATH=/afe/bin:$PATH UV_PROJECT_ENVIRONMENT=/venv UV_LINK_MODE=copy
WORKDIR /repo
COPY pyproject.toml uv.lock .python-version ./
# /data is world-writable so a fresh named volume works with --user.
RUN uv sync --frozen && mkdir -p /data && chmod 1777 /data
VOLUME /data
EXPOSE 3000
CMD ["afe", "--repo", "/repo", "--host", "0.0.0.0"]
