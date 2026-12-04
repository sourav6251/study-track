import tailwindcss from '@tailwindcss/vite'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: ['@nuxtjs/supabase'],
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  devServer: {
    port: 2000,
    // host: '0.0.0.0',
  },
  app: {
    // server: {
    //   port: 2000,
    //   // host: '0.0.0.0',
    // },
    head: {
      htmlAttrs: {
        lang: 'en',
      },
      title: 'Study & Book Tracker',
      meta: [
        {
          name: 'viewport',
          content: 'width=device-width, initial-scale=1, viewport-fit=cover',
        },
        {
          name: 'description',
          content: 'Multi-user book reading, subject management, and study session tracker.',
        },
      ],
    },
  },
  supabase: {
    types: '~/types/database.types.ts',
    redirectOptions: {
      login: '/login',
      callback: '/confirm',
      exclude: ['/login', '/confirm'],
    },
  },
})
