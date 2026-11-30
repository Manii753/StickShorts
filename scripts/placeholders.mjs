import 'dotenv/config';
import { generatePlaceholderImages } from '../lib/placeholders.mjs';

async function main() {
  const args = process.argv.slice(2);
  const projectName = args.find((a) => !a.startsWith('-'));
  const overwrite = args.includes('--overwrite');

  if (!projectName) {
    console.error('Usage: npm run placeholders -- <project_name> [--overwrite]');
    process.exit(1);
  }

  const files = await generatePlaceholderImages(projectName, { overwrite });
  if (files.length === 0) {
    console.log(`All scene images already exist for "${projectName}". Pass --overwrite to replace them.`);
  } else {
    console.log(`Generated ${files.length} stick-figure placeholder PNGs for "${projectName}": ${files.join(', ')}`);
  }
}

main().catch((err) => {
  console.error('Placeholder generation failed:', err.message);
  process.exit(1);
});
