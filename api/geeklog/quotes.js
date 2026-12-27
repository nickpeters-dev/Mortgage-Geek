// /api/geeklog/quotes: saved quotes and quote templates for the Geek Log
// Quotes tab. One function with a kind router, because the Hobby plan caps a
// deployment at 12 Serverless Functions and this is the twelfth.
//
//   GET  ?type=quotes | templates | all (default all)
//        -> { quotes: [...newest first], templates: [...newest first] }
//        The nightly export token may read this (GET only).
//   POST { kind: "quote.create", quote }            -> assigns Q-0001.. and stores
//        { kind: "quote.delete", number }
//        { kind: "template.create", template }
//        { kind: "template.update", id, template }
//        { kind: "template.rename", id, name }
//        { kind: "template.delete", id }
//
// Redis (own namespaces; agent, lead and SOI keys are never touched):
//   quotes:seq               INCR counter behind the quote number
//   quotes:records           hash  number -> quote JSON
//   quote-templates:records  hash  id -> template JSON
//
// A saved quote is a fixed record: there is no update kind. Customer name and
// street address are never accepted (see _quoteSchema.js), and nothing here
// logs a request body.

import crypto from "node:crypto";
import { authorize, redis, jsonResponse, parseStored } from "./_redis.js";
import { validate, QUOTE_SCHEMA, TEMPLATE_SCHEMA, S, quoteNumber, QUOTE_NUMBER_RE, TEMPLATE_ID_RE } from "./_quoteSchema.js";

const SEQ_KEY = "quotes:seq";
const QUOTES_KEY = "quotes:records";
const TEMPLATES_KEY = "quote-templates:records";

const newestFirst = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);
const values = (h) => Object.values(h || {}).map(parseStored).filter((v) => v && typeof v === "object");

export default async function handler(req, res) {
  const auth = authorize(req, res, { exportRead: true });
  if (!auth.ok) return jsonResponse(res, auth.status, { error: auth.status === 403 ? "Forbidden" : "Unauthorized" });

  try {
    if (req.method === "GET") {
      const type = (req.query && req.query.type) || "all";
      if (!["quotes", "templates", "all"].includes(type)) return jsonResponse(res, 400, { error: "Invalid type" });
      const [q, t] = await Promise.all([
        type === "templates" ? null : redis.hgetall(QUOTES_KEY),
        type === "quotes" ? null : redis.hgetall(TEMPLATES_KEY),
      ]);
      const out = {};
      if (type !== "templates") out.quotes = values(q).sort(newestFirst);
      if (type !== "quotes") out.templates = values(t).sort(newestFirst);
      return jsonResponse(res, 200, out);
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return jsonResponse(res, 405, { error: "Method Not Allowed" });
    }

    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) return jsonResponse(res, 400, { error: "Body must be an object" });
    const only = (keys) => {
      for (const k of Object.keys(body)) if (!keys.includes(k)) return `body.${k} is not an allowed field`;
      return null;
    };
    const fail = (msg) => jsonResponse(res, 400, { error: msg });

    switch (body.kind) {
      case "quote.create": {
        const e = only(["kind", "quote"]) || validate(body.quote, QUOTE_SCHEMA, "quote");
        if (e) return fail(e);
        const n = await redis.incr(SEQ_KEY);
        const record = { ...body.quote, number: quoteNumber(n), createdAt: Date.now() };
        await redis.hset(QUOTES_KEY, { [record.number]: JSON.stringify(record) });
        return jsonResponse(res, 200, record);
      }
      case "quote.delete": {
        const e = only(["kind", "number"]);
        if (e) return fail(e);
        if (typeof body.number !== "string" || !QUOTE_NUMBER_RE.test(body.number)) return fail("Invalid quote number");
        const removed = await redis.hdel(QUOTES_KEY, body.number);
        return removed ? jsonResponse(res, 200, { ok: true }) : jsonResponse(res, 404, { error: "Not found" });
      }
      case "template.create": {
        const e = only(["kind", "template"]) || validate(body.template, TEMPLATE_SCHEMA, "template");
        if (e) return fail(e);
        if (!body.template.name.trim()) return fail("name is required");
        const now = Date.now();
        const record = { ...body.template, id: `T-${crypto.randomBytes(8).toString("hex")}`, createdAt: now, updatedAt: now };
        await redis.hset(TEMPLATES_KEY, { [record.id]: JSON.stringify(record) });
        return jsonResponse(res, 200, record);
      }
      case "template.update":
      case "template.rename": {
        const isRename = body.kind === "template.rename";
        const e = only(isRename ? ["kind", "id", "name"] : ["kind", "id", "template"])
          || (isRename ? validate(body.name, S.str(60), "name") : validate(body.template, TEMPLATE_SCHEMA, "template"));
        if (e) return fail(e);
        if (typeof body.id !== "string" || !TEMPLATE_ID_RE.test(body.id)) return fail("Invalid template id");
        if (!(isRename ? body.name : body.template.name).trim()) return fail("name is required");
        const existing = parseStored(await redis.hget(TEMPLATES_KEY, body.id));
        if (!existing) return jsonResponse(res, 404, { error: "Not found" });
        const record = isRename
          ? { ...existing, name: body.name.trim(), updatedAt: Date.now() }
          : { ...body.template, id: existing.id, createdAt: existing.createdAt, updatedAt: Date.now() };
        await redis.hset(TEMPLATES_KEY, { [record.id]: JSON.stringify(record) });
        return jsonResponse(res, 200, record);
      }
      case "template.delete": {
        const e = only(["kind", "id"]);
        if (e) return fail(e);
        if (typeof body.id !== "string" || !TEMPLATE_ID_RE.test(body.id)) return fail("Invalid template id");
        const removed = await redis.hdel(TEMPLATES_KEY, body.id);
        return removed ? jsonResponse(res, 200, { ok: true }) : jsonResponse(res, 404, { error: "Not found" });
      }
      default:
        return fail("Unknown kind");
    }
  } catch (err) {
    // Message only: never the request body.
    console.error("[geeklog/quotes] error:", err && err.message);
    return jsonResponse(res, 500, { error: "Internal Server Error" });
  }
}
