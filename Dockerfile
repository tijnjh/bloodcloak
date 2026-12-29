FROM debian:trixie-slim AS build

# blood compiles through clang. build.sh needs curl, git and python3
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates clang curl git lld python3

ARG BLOOD_VERSION=0.0.25
ARG BLOOD_SHA256=0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84

RUN curl -fsSL -o /tmp/blood.tar.gz "https://github.com/anomalyco/blood/releases/download/v$BLOOD_VERSION/blood-$BLOOD_VERSION-linux-x86_64.tar.gz" \
  && echo "$BLOOD_SHA256  /tmp/blood.tar.gz" | sha256sum --check - \
  && mkdir -p /root/.blood/bin \
  && tar -xzf /tmp/blood.tar.gz -C /root/.blood/bin \
  && rm /tmp/blood.tar.gz

WORKDIR /app
COPY . .

# the origin of a clone can contain a token, so the public address is fixed here
ARG REPO=https://github.com/tijnjh/bloodcloak
RUN REPO="$REPO" ./build.sh

FROM debian:trixie-slim

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/bloodcloak /usr/local/bin/bloodcloak

WORKDIR /srv
USER nobody
EXPOSE 4664
CMD ["bloodcloak"]
