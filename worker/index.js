// the public side of bloodcloak.tijn.dev: passes each request to the server, which runs in one container
import { DurableObject } from "cloudflare:workers";

const PORT = 4664;
// how long the container stays up after the last request. it is billed while it does
const IDLE_MS = 10 * 60 * 1000;
const START_TIMEOUT_MS = 60_000;
const POLL_MS = 200;

const CONFIG = {
  BLOODCLOAK_CONFIG: "FROM_ENV",
  ADDR: `0.0.0.0:${PORT}`,
  RESTREAM: "true",
  PROXY_IMAGES: "true",
  PROXY_STREAMS: "true",
  // only this worker can reach the container, so its X-Forwarded headers are right
  TRUSTED_PROXY_CHECK: "false",
};

export class Server extends DurableObject {
  ready = false;
  starting;

  constructor(ctx, env) {
    super(ctx, env);

    // a timeout does not survive a restart of the object, for example after a deploy
    if (ctx.container.running) {
      ctx.blockConcurrencyWhile(() => ctx.container.setInactivityTimeout(IDLE_MS));
    }
  }

  async fetch(request) {
    if (!this.ready || !this.ctx.container.running) {
      // all requests that arrive during a start wait for the same start
      this.starting ??= this.start().finally(() => {
        this.starting = undefined;
      });

      try {
        await this.starting;
      } catch (error) {
        console.error(error);
        return new Response("bloodcloak is starting, try again in a moment", {
          status: 503,
          headers: { "retry-after": "5" },
        });
      }
    }

    const url = new URL(request.url);
    const headers = new Headers(request.headers);
    headers.set("x-forwarded-proto", url.protocol.slice(0, -1));
    headers.set("x-forwarded-host", url.host);
    url.protocol = "http:";

    // redirects are for the browser
    return this.ctx.container.getTcpPort(PORT).fetch(new Request(url, new Request(request, { headers, redirect: "manual" })));
  }

  async start() {
    const { container } = this.ctx;
    const image = container.images.server;
    this.ready = false;

    // a deploy does not stop a running container, so stop one that has the image before this one
    if (container.running) {
      const running = (await container.inspect())?.image;

      // it is empty during a start
      if (running && running !== image) await container.destroy();
    }

    if (!container.running) {
      container.start({ image, instance: "basic", enableInternet: true, env: CONFIG });
    }

    await container.setInactivityTimeout(IDLE_MS);

    const port = container.getTcpPort(PORT);
    const deadline = Date.now() + START_TIMEOUT_MS;

    while (container.running && Date.now() < deadline) {
      try {
        const response = await port.fetch("http://server/robots.txt", { signal: AbortSignal.timeout(1000) });
        await response.body?.cancel();

        if (response.ok) {
          this.ready = true;
          return;
        }
      } catch {
        // the server does not listen yet
      }

      await scheduler.wait(POLL_MS);
    }

    throw new Error("the container did not start");
  }
}

export default {
  fetch(request, env) {
    return env.SERVER.getByName("server").fetch(request);
  },
};
