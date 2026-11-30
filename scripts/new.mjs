import 'dotenv/config';
import fs from 'node:fs/promises';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { slugifyProjectName, writeScript, getProjectPaths, fileExists } from '../lib/projects.mjs';
import { buildProjectScript } from '../lib/script-generator.mjs';

function parseArgs(argv) {
  const args = argv.slice(2);
  const opts = {
    topic: '',
    name: '',
    scriptText: '',
    scriptFile: '',
    scenes: 7,
    interactive: false,
  };

  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === '--name' && args[i + 1]) {
      opts.name = args[++i];
    } else if (token === '--script' && args[i + 1]) {
      opts.scriptText = args[++i];
    } else if (token === '--file' && args[i + 1]) {
      opts.scriptFile = args[++i];
    } else if (token === '--scenes' && args[i + 1]) {
      opts.scenes = Number(args[++i]) || 7;
    } else if (token === '--interactive' || token === '-i') {
      opts.interactive = true;
    } else {
      positional.push(token);
    }
  }

  if (!opts.topic && positional.length > 0) {
    opts.topic = positional.join(' ').trim();
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv);

  if (opts.scriptFile) {
    opts.scriptText = await fs.readFile(opts.scriptFile, 'utf8');
  }

  if (!opts.topic || opts.interactive) {
    const rl = readline.createInterface({ input, output });
    try {
      if (!opts.topic) {
        opts.topic = (await rl.question('Video topic / title: ')).trim();
      }
      if (!opts.name) {
        const defaultSlug = slugifyProjectName(opts.topic);
        const answer = (await rl.question(`Project folder name [${defaultSlug}]: `)).trim();
        opts.name = answer || defaultSlug;
      }
      const scenesAnswer = (await rl.question(`Number of scenes (7 or 8) [${opts.scenes}]: `)).trim();
      if (scenesAnswer) {
        opts.scenes = Math.min(8, Math.max(7, Number(scenesAnswer) || 7));
      }
      if (!opts.scriptText) {
        console.log('Paste full narration script (or press Enter to auto-generate a 50s story template):');
        const pasted = await rl.question('> ');
        opts.scriptText = pasted.trim();
      }
    } finally {
      rl.close();
    }
  }

  if (!opts.topic) {
    console.error('Usage: npm run new -- "Your Topic" [--name folder_name] [--scenes 7] [--script "..."] [--file script.txt]');
    process.exit(1);
  }

  const projectName = opts.name ? slugifyProjectName(opts.name) : slugifyProjectName(opts.topic);
  const paths = getProjectPaths(projectName);

  if (await fileExists(paths.scriptJson)) {
    console.log(`Updating existing project: ${projectName}`);
  }

  const scriptData = await buildProjectScript({
    topic: opts.topic,
    scriptText: opts.scriptText,
    sceneCount: opts.scenes,
  });

  await writeScript(projectName, scriptData);

  console.log(`\nCreated StickShorts project: projects/${projectName}/`);
  console.log(`  - ${paths.scriptJson} (${scriptData.scenes.length} scenes)`);
  console.log(`  - ${paths.promptsTxt}`);
  console.log(`  - ${paths.imagesDir} (drop scene_1.png .. scene_${scriptData.scenes.length}.png here)`);
  console.log(`  - ${paths.outputDir}`);
  console.log(`\nNext steps:`);
  console.log(`  1. Generate voiceover & captions:  npm run audio -- ${projectName}`);
  console.log(`  2. Drop images (or test placeholders): npm run placeholders -- ${projectName}`);
  console.log(`  3. Render final 9:16 MP4:         npm run render -- ${projectName}`);
}

main().catch((err) => {
  console.error('Error creating project:', err.message);
  process.exit(1);
});
