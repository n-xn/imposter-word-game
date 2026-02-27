import path from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import fastifySocketIo from "fastify-socket.io";
import { registerSocketHandlers } from "./socketHandlers.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const IS_PROD = process.env.NODE_ENV === "production";

async function main() {
  const fastify = Fastify({ logger: true });

  await fastify.register(cors, {
    origin: process.env.CORS_ORIGIN || true,
    credentials: true,
  });

  await fastify.register(fastifySocketIo, {
    cors: {
      origin: process.env.CORS_ORIGIN || "*",
      credentials: true,
    },
  });

  if (IS_PROD) {
    const clientDist = path.join(__dirname, "../../client/dist");
    await fastify.register(fastifyStatic, { root: clientDist });
    fastify.setNotFoundHandler((_req, reply) => {
      reply.sendFile("index.html");
    });
  }

  fastify.get("/health", async () => ({ ok: true }));

  await fastify.ready();
  registerSocketHandlers(fastify);

  await fastify.listen({ port: PORT, host: HOST });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
