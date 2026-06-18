import { serve } from "bun";
import tutorIndex from "./apps/tutor/index.html";
import participantIndex from "./apps/participant/index.html";
import verifyIndex from "./apps/verify/index.html";

const parsed = Number.parseInt(process.env.PORT ?? "", 10);
const port = Number.isFinite(parsed) && parsed > 0 ? parsed : 3000;

/** Compose nginx (see `bun run docker:up`). Override with DEV_API_PROXY_ORIGIN if needed. */
const apiProxyOrigin = (process.env.DEV_API_PROXY_ORIGIN ?? "http://localhost:7123").replace(
  /\/+$/,
  "",
);

function redirect(location: string, status = 302): Response {
  return new Response(null, {
    status,
    headers: { Location: location },
  });
}

async function proxyApiRequest(req: Request): Promise<Response> {
  const incoming = new URL(req.url);
  const target = new URL(`${incoming.pathname}${incoming.search}`, apiProxyOrigin);
  const headers = new Headers(req.headers);
  headers.set("Host", target.host);

  const init: RequestInit = {
    method: req.method,
    headers,
    redirect: "manual",
  };
  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = req.body;
  }

  return fetch(target, init);
}

const server = serve({
  port,
  routes: {
    "/": redirect("/tutor/", 302),
    "/tutor": redirect("/tutor/", 307),
    "/tutor/": tutorIndex,
    "/tutor/*": tutorIndex,
    "/enroll": redirect("/enroll/", 307),
    "/enroll/": participantIndex,
    "/enroll/*": participantIndex,
    "/verify": redirect("/verify/", 307),
    "/verify/": verifyIndex,
    "/verify/*": verifyIndex,
  },

  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/api" || path.startsWith("/api/")) {
      return proxyApiRequest(req);
    }
    return new Response("Not Found", { status: 404 });
  },

  development: process.env.NODE_ENV !== "production" && {
    // Forwards browser console.* to the Bun terminal (avoid NODE_ENV=production for dev).
    hmr: true,
    console: true,
  },
});

console.log(`🚀 Server running at ${server.url}`);
if (process.env.NODE_ENV !== "production") {
  console.log(`   API proxy → ${apiProxyOrigin}/api/* (run \`bun run docker:up\` first)`);
}
