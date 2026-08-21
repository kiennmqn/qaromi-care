module.exports = {

  apps: [

    // ======================================================
    // QAROMI BACKEND
    // ======================================================

    {
      name: 'qaromi-api',

      cwd:
        '/volume1/web/dvgt_qaromi2/backend',

      script: 'npm',

      args: 'run dev',

      interpreter: 'none',

      instances: 1,

      exec_mode: 'fork',

      autorestart: true,

      watch: false,

      restart_delay: 2000,

      max_memory_restart: '512M',

      env: {
        NODE_ENV: 'development'
      }
    },


    // ======================================================
    // QAROMI FRONTEND
    // ======================================================

    {
      name: 'qaromi-web',

      cwd:
        '/volume1/web/dvgt_qaromi2/frontend',

      script: 'npm',

      args: 'run dev',

      interpreter: 'none',

      instances: 1,

      exec_mode: 'fork',

      autorestart: true,

      watch: false,

      restart_delay: 2000,

      max_memory_restart: '512M',

      env: {
        NODE_ENV: 'development'
      }
    }

  ]

};