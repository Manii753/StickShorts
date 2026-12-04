/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['fluent-ffmpeg', 'ffmpeg-static', '@ffprobe-installer/ffprobe', 'sharp', '@google-cloud/text-to-speech', 'msedge-tts'],
};

export default nextConfig;
