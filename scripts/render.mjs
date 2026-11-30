import 'dotenv/config';
import { renderProjectVideo } from '../lib/renderer.mjs';

function parseArgs(argv) {
  const args = argv.slice(2);
  let projectName = '';
  let burnCaptions = true;
  let sfxVolume = 0.22;

  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === '--no-captions') {
      burnCaptions = false;
    } else if (token === '--sfx-volume' && args[i + 1]) {
      sfxVolume = Number(args[++i]);
    } else if (!token.startsWith('-') && !projectName) {
      projectName = token;
    }
  }

  return { projectName, burnCaptions, sfxVolume };
}

async function main() {
  const { projectName, burnCaptions, sfxVolume } = parseArgs(process.argv);
  if (!projectName) {
    console.error('Usage: npm run render -- <project_name> [--no-captions] [--sfx-volume 0.22]');
    process.exit(1);
  }

  const result = await renderProjectVideo(projectName, {
    burnCaptions,
    sfxVolume,
    onProgress: (msg) => console.log(`[render] ${msg}`),
  });

  console.log(`\nDone! Ready-to-upload Short: ${result.outputPath}`);
}

main().catch((err) => {
  console.error('Render failed:', err.message);
  process.exit(1);
});
