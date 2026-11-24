import { ok } from '../utils/respond.js';
import { addResponse, getDisputeFor, raiseDispute } from '../services/dispute.js';

export async function raise(req, res) {
  ok(res, await raiseDispute(req.user, req.body), { status: 201 });
}

export async function getOne(req, res) {
  const { dispute } = await getDisputeFor(req.user, req.params.id);
  ok(res, dispute);
}

export async function respond(req, res) {
  ok(res, await addResponse(req.user, req.params.id, req.body));
}
