import 'dotenv/config';
import { generateProjectAudio } from '../lib/tts.mjs';

function parseArgs(argv) {
  const args = argv.slice(2);
  let projectName = '';
  let provider = undefined;
  let voice = '';
  let speed = undefined;
  let pitchHz = undefined;

  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === '--provider' && args[i + 1]) {
      provider = args[++i];
    } else if (token === '--voice' && args[i + 1]) {
      voice = args[++i];
    } else if (token === '--speed' && args[i + 1]) {
      speed = Number(args[++i]);
    } else if (token === '--pitch' && args[i + 1]) {
      pitchHz = Number(args[++i]);
    } else if (!token.startsWith('-') && !projectName) {
      projectName = token;
    }
  }

  return { projectName, provider, voice, speed, pitchHz };
}

async function main() {
  const { projectName, provider, voice, speed, pitchHz } = parseArgs(process.argv);
  if (!projectName) {
    console.error('Usage: npm run audio -- <project_name> [--provider auto|google|edge] [--voice <voice>] [--speed 1.1] [--pitch 0]');
    process.exit(1);
  }

  const manifest = await generateProjectAudio(projectName, {
    provider,
    voice: voice || undefined,
    speed,
    pitchHz,
    onProgress: (msg) => console.log(`[audio] ${msg}`),
  });

  console.log(`\nAudio + karaoke captions ready for "${projectName}":`);
  for (const s of manifest.scenes) {
    console.log(`  Scene ${s.scene_number}: ${s.duration.toFixed(2)}s (${s.startTime.toFixed(2)}s -> ${s.endTime.toFixed(2)}s)`);
  }
  console.log(`  Total Duration: ${manifest.totalDuration.toFixed(2)}s`);
}

main().catch((err) => {
  console.error('Audio generation failed:', err.message);
  process.exit(1);
});
