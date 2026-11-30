/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['fluent-ffmpeg', 'sharp', '@google-cloud/text-to-speech', 'msedge-tts'],
};

export default nextConfig;
