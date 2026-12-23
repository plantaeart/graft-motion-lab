# Motion Lab as a chat app (Agent-For-Everyone UI on top of this repo's skills and recipes).
#   docker build -t motion-lab .
#   docker run --user "$(id -u):$(id -g)" -p 127.0.0.1:3000:3000 -v "$PWD:/repo" -v motion-lab-data:/data motion-lab
# Work made in a chat stays in that chat's folder in /data until it is moved to a folder of yours (mount it too); --user keeps files owned by you.
# shortcut: AFE_IMAGE defaults to a locally built image (`just docker-build` in agent-for-everyone); switch to the published tag once it exists.
ARG AFE_IMAGE=afe:dev
FROM ${AFE_IMAGE} AS afe

FROM oven/bun:1-debian
RUN apt-get update && apt-get install -y --no-install-recommends \
	ffmpeg chromium fonts-inter fonts-dejavu git ca-certificates nodejs npm \
	&& rm -rf /var/lib/apt/lists/*
COPY --from=afe /afe /afe
ENV PATH=/afe/bin:$PATH MOTIONLAB_CHROMIUM=/usr/bin/chromium MOTIONLAB_NO_SANDBOX=1
WORKDIR /repo
COPY package.json bun.lock ./
# /data is world-writable so a fresh named volume works with --user.
RUN bun install --frozen-lockfile && mkdir -p /data && chmod 1777 /data
VOLUME /data
EXPOSE 3000
CMD ["afe", "--repo", "/repo", "--host", "0.0.0.0"]
