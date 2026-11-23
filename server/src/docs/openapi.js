import { z } from 'zod';

const TAGS = [
  ['/api/v1/auth', 'Auth'],
  ['/api/v1/users', 'Users'],
  ['/api/v1/vendors', 'Vendors'],
  ['/api/v1/vendor/', 'Vendor dashboard'],
  ['/api/v1/admin', 'Admin'],
  ['/api/v1/payments', 'Payments'],
  ['/api/v1/uploads', 'Uploads'],
  ['/api/v1/categories', 'Catalogue'],
  ['/api/v1/listings', 'Catalogue'],
  ['/api/v1/cart', 'Cart and bookings'],
  ['/api/v1/bookings', 'Cart and bookings'],
  ['/api/v1/disputes', 'Disputes'],
  ['/api/v1/requirements', 'Requirements and quotes'],
  ['/api/v1/quotes', 'Requirements and quotes'],
  ['/api/v1/reviews', 'Reviews'],
  ['/api/v1/organisations', 'Organisations'],
  ['/api/v1/notifications', 'Notifications and chat'],
  ['/api/v1/threads', 'Notifications and chat'],
  ['/api/v1/geocode', 'Maps'],
];

function mountPath(layer) {
  if (!layer.regexp || layer.regexp.fast_slash) return '';
  const src = layer.regexp.source;
  const match = src.match(/^\^\\\/(.*?)\\\/\?\(\?=\\\/\|\$\)/);
  if (!match) return null;
  return `/${match[1].replace(/\\\//g, '/')}`;
}

function collect(stack, prefix, inherited, out) {
  for (const layer of stack) {
    if (layer.route) {
      const handlers = layer.route.stack.map((l) => l.handle);
      const all = [...inherited, ...handlers];
      for (const method of Object.keys(layer.route.methods)) {
        const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
        for (const p of paths)
          out.push({ method, path: `${prefix}${p}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1'), handlers: all });
      }
    } else if (layer.handle?.stack) {
      const mount = mountPath(layer);
      if (mount === null) continue;
      collect(layer.handle.stack, `${prefix}${mount}`, [...inherited], out);
    } else if (
      layer.handle &&
      (layer.handle.requiresAuth || layer.handle.roles || layer.handle.requiresApprovedVendor)
    ) {
      inherited.push(layer.handle);
    }
  }
}

function toJsonSchema(schema) {
  try {
    return z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
  } catch {
    return { type: 'object' };
  }
}

function queryParams(schema) {
  const json = toJsonSchema(schema);
  return Object.entries(json.properties ?? {}).map(([name, prop]) => ({
    name,
    in: 'query',
    required: (json.required ?? []).includes(name) && prop.default === undefined,
    schema: prop,
  }));
}

function tagFor(path) {
  return TAGS.find(([prefix]) => path.startsWith(prefix))?.[1] ?? 'Other';
}

export function buildOpenApi(app) {
  const routes = [];
  collect(app._router.stack, '', [], routes);

  const paths = {};
  for (const { method, path, handlers } of routes) {
    if (!path.startsWith('/api/v1') && path !== '/health') continue;
    const openPath = path.replace(/:(\w+)/g, '{$1}');
    const schemas = Object.assign({}, ...handlers.map((h) => h.schemas ?? {}));
    const roles = handlers.flatMap((h) => h.roles ?? []);
    const needsAuth = handlers.some((h) => h.requiresAuth);
    const multipart = handlers.some((h) => h.multipart);

    const parameters = [...(path.match(/:(\w+)/g) ?? [])].map((p) => ({
      name: p.slice(1),
      in: 'path',
      required: true,
      schema: { type: 'string' },
    }));
    if (schemas.query) parameters.push(...queryParams(schemas.query));
    if (multipart) {
      parameters.push({
        name: 'purpose',
        in: 'query',
        schema: { type: 'string', enum: ['listing', 'handover', 'dispute', 'avatar', 'kyc'] },
      });
    }

    const operation = {
      tags: [tagFor(path)],
      summary: `${method.toUpperCase()} ${path}`,
      description: [
        needsAuth ? 'Requires login (accessToken cookie).' : 'Public.',
        roles.length ? `Roles: ${roles.join(', ')}.` : '',
        handlers.some((h) => h.requiresApprovedVendor) ? 'Vendor account must be approved.' : '',
      ]
        .filter(Boolean)
        .join(' '),
      parameters,
      responses: {
        200: { description: 'Success: { success: true, data }' },
        400: { description: 'Validation error' },
        ...(needsAuth ? { 401: { description: 'Not logged in' }, 403: { description: 'Wrong role' } } : {}),
      },
    };
    if (needsAuth) operation.security = [{ cookieAuth: [] }];
    if (schemas.body) {
      operation.requestBody = {
        required: true,
        content: { 'application/json': { schema: toJsonSchema(schemas.body) } },
      };
    }
    if (multipart) {
      operation.requestBody = {
        required: true,
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } },
            },
          },
        },
      };
    }
    if (path === '/api/v1/payments/webhook') {
      operation.description = 'Called by Razorpay. Needs a valid X-Razorpay-Signature header over the raw body.';
    }
    paths[openPath] = { ...(paths[openPath] ?? {}), [method]: operation };
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Utsav Rent API',
      version: '1.0.0',
      description:
        'Festive decor rentals and event services marketplace (CS1237 project). Money is in paise. ' +
        'Log in with POST /api/v1/auth/login; the browser keeps the httpOnly cookies. Real-time events arrive over Socket.IO.',
    },
    servers: [{ url: '/' }],
    components: {
      securitySchemes: { cookieAuth: { type: 'apiKey', in: 'cookie', name: 'accessToken' } },
    },
    paths,
  };
}
