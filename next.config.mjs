/** @type {import('next').NextConfig} */
const nextConfig = {
  // Trigger routes talk to Supabase and Finnhub at request time; never cache them.
  experimental: {},
};

export default nextConfig;
