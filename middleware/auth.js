'use strict';

function checkLogin(req, res, next) {
  if (req.session && req.session.user) return next();
  const target = req.originalUrl && req.originalUrl.startsWith('/') ? req.originalUrl : '/';
  return res.redirect('/auth/masuk?next=' + encodeURIComponent(target));
}

module.exports = { checkLogin };
