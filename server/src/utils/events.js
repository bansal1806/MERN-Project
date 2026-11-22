import { EventEmitter } from 'node:events';

export const domainEvents = new EventEmitter();
domainEvents.setMaxListeners(50);

export function publish(doc, event, payload) {
  const session = doc?.$session?.();
  if (session?.inTransaction()) {
    session.pendingEvents = session.pendingEvents ?? [];
    session.pendingEvents.push([event, payload]);
    return;
  }
  domainEvents.emit(event, payload);
}
