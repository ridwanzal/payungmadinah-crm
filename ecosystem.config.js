'use strict';

// PM2 untuk CRM Payung Madinah. Satu proses fork (cron berjalan di dalam proses —
// jangan cluster, nanti pengingat terkirim dobel). Port beda dari PMC (3900/3901).
module.exports = {
  apps: [
    {
      name: 'crm-pm',
      script: './bin/crm-pm',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      env: { NODE_ENV: 'production', PORT: 3910 },
    },
    {
      name: 'crm-pm-dev',
      script: './bin/crm-pm',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      env: { NODE_ENV: 'development', APP_ENV: 'development', PORT: process.env.PM2_APP_PORT || 3911 },
    },
  ],
};
