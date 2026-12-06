import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

const MAX_BODY_BYTES = 1_000_000;

export function createHttpServer(handle: (request: Request) => Promise<Response>) {
  return createServer(async (req, res) => {
    try {
      const response = await handle(await toRequest(req));
      await writeResponse(res, response);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const status = message === "body too large" ? 413 : 500;
      const body = status === 413 ? "Request body is too large." : "The server could not finish that request.";
      res.statusCode = status;
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ errors: { form: body } }));
    }
  });
}

async function toRequest(req: IncomingMessage): Promise<Request> {
  const host = req.headers.host ?? "localhost";
  const url = new URL(req.url ?? "/", `http://${host}`);
  const headers = new Headers();
  if (req.headers.cookie) headers.set("cookie", req.headers.cookie);
  if (req.headers.origin) headers.set("origin", oneHeader(req.headers.origin));
  const type = req.headers["content-type"];
  if (type) headers.set("content-type", oneHeader(type));
  const method = req.method ?? "GET";
  const hasBody = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  return new Request(url, {
    method,
    headers,
    body: hasBody ? await readBody(req) : undefined,
  });
}

function oneHeader(value: string | string[]): string {
  return Array.isArray(value) ? value[0] ?? "" : value;
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new Error("body too large");
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function writeResponse(res: ServerResponse, response: Response): Promise<void> {
  const cookies = response.headers.getSetCookie();
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    if (key === "set-cookie") return;
    res.setHeader(key, value);
  });
  if (cookies.length > 0) res.setHeader("set-cookie", cookies);
  const body = Buffer.from(await response.arrayBuffer());
  res.end(body);
}
