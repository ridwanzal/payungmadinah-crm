'use strict';

const express = require('express');
const authController = require('../controllers/auth.controller');
const sso = require('../controllers/sso.controller');
const authHandler = require('../controllers/auth.handler.controller');

const router = express.Router();

router.get('/masuk', authController.masuk);
router.post('/masuk', authHandler.masuk); // cadangan: akun PMC read-only
router.post('/keluar', authController.keluar);
router.get('/sso', sso.mulai);
router.get('/callback', sso.balik);

module.exports = router;
