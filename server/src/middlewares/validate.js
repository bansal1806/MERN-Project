export function validate({ body, query, params } = {}) {
  const middleware = (req, res, next) => {
    if (params) req.params = params.parse(req.params);
    if (query) req.query = query.parse(req.query);
    if (body) req.body = body.parse(req.body ?? {});
    next();
  };
  middleware.schemas = { body, query, params };
  return middleware;
}
