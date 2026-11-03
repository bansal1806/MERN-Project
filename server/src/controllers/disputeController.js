import { z } from 'zod';
import { DISPUTE_REASONS } from '../models/index.js';
import { ok } from '../utils/respond.js';
import { idParam, money, objectId } from '../utils/validators.js';
import { addResponse, getDisputeFor, raiseDispute } from '../services/dispute.js';

const raiseSchema = z.object({
  bookingId: objectId,
  reason: z.enum(DISPUTE_REASONS),
  claimAmount: money.default(0),
  evidence: z.array(z.url()).max(10).default([]),
  message: z.string().trim().max(1000).optional(),
});

const responseSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  files: z.array(z.url()).max(10).default([]),
});

export async function raise(req, res) {
  const data = raiseSchema.parse(req.body);
  ok(res, await raiseDispute(req.user, data), { status: 201 });
}

export async function getOne(req, res) {
  const { dispute } = await getDisputeFor(req.user, idParam(req));
  ok(res, dispute);
}

export async function respond(req, res) {
  const data = responseSchema.parse(req.body);
  ok(res, await addResponse(req.user, idParam(req), data));
}
