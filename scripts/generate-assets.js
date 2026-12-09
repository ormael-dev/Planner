import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const assetsDir = path.join(rootDir, 'assets');

if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

async function generate() {
  console.log('Generating image assets using sharp...');

  const iconFgSvg = path.join(assetsDir, 'icon-foreground.svg');
  const iconBgSvg = path.join(assetsDir, 'icon-background.svg');
  const iconFgWhiteSvg = path.join(assetsDir, 'icon-foreground-white.svg');

  // 1. icon-foreground.png (1024x1024)
  await sharp(iconFgSvg)
    .resize(1024, 1024)
    .png()
    .toFile(path.join(assetsDir, 'icon-foreground.png'));
  console.log('Generated icon-foreground.png');

  // 2. icon-background.png (1024x1024)
  await sharp(iconBgSvg)
    .resize(1024, 1024)
    .png()
    .toFile(path.join(assetsDir, 'icon-background.png'));
  console.log('Generated icon-background.png');

  // 3. icon-only.png (1024x1024) - composite fg over bg
  await sharp(path.join(assetsDir, 'icon-background.png'))
    .composite([{ input: path.join(assetsDir, 'icon-foreground.png') }])
    .png()
    .toFile(path.join(assetsDir, 'icon-only.png'));
  console.log('Generated icon-only.png');

  // 4. splash.png (2732x2732, white background with icon centered)
  const splashIconSize = 700;
  const splashFgResized = await sharp(iconFgSvg)
    .resize(splashIconSize, splashIconSize)
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: 2732,
      height: 2732,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 }
    }
  })
    .composite([
      {
        input: splashFgResized,
        top: Math.round((2732 - splashIconSize) / 2),
        left: Math.round((2732 - splashIconSize) / 2)
      }
    ])
    .png()
    .toFile(path.join(assetsDir, 'splash.png'));
  console.log('Generated splash.png');

  // 5. splash-dark.png (2732x2732, black background with white icon centered)
  const splashDarkFgResized = await sharp(iconFgWhiteSvg)
    .resize(splashIconSize, splashIconSize)
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: 2732,
      height: 2732,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 1 }
    }
  })
    .composite([
      {
        input: splashDarkFgResized,
        top: Math.round((2732 - splashIconSize) / 2),
        left: Math.round((2732 - splashIconSize) / 2)
      }
    ])
    .png()
    .toFile(path.join(assetsDir, 'splash-dark.png'));
  console.log('Generated splash-dark.png');

  // 6. Monochrome notification icon ic_stat_planner (96x96, white on transparent)
  await sharp(iconFgWhiteSvg)
    .resize(96, 96)
    .png()
    .toFile(path.join(assetsDir, 'ic_stat_planner.png'));
  console.log('Generated ic_stat_planner.png');

  // 7. If Android res directory exists, populate mipmaps
  const resDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
  if (fs.existsSync(resDir)) {
    const densities = [
      { name: 'mipmap-mdpi', size: 48, adaptive: 108 },
      { name: 'mipmap-hdpi', size: 72, adaptive: 162 },
      { name: 'mipmap-xhdpi', size: 96, adaptive: 216 },
      { name: 'mipmap-xxhdpi', size: 144, adaptive: 324 },
      { name: 'mipmap-xxxhdpi', size: 192, adaptive: 432 }
    ];

    for (const d of densities) {
      const folder = path.join(resDir, d.name);
      if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });

      // ic_launcher.png
      await sharp(path.join(assetsDir, 'icon-only.png'))
        .resize(d.size, d.size)
        .png()
        .toFile(path.join(folder, 'ic_launcher.png'));

      // ic_launcher_round.png (with circle mask)
      const circleSvg = Buffer.from(
        `<svg width="${d.size}" height="${d.size}"><circle cx="${d.size / 2}" cy="${d.size / 2}" r="${d.size / 2}" fill="#ffffff"/></svg>`
      );
      const iconResized = await sharp(path.join(assetsDir, 'icon-only.png'))
        .resize(d.size, d.size)
        .png()
        .toBuffer();

      await sharp(iconResized)
        .composite([{ input: circleSvg, blend: 'dest-in' }])
        .png()
        .toFile(path.join(folder, 'ic_launcher_round.png'));

      // ic_launcher_foreground.png
      await sharp(path.join(assetsDir, 'icon-foreground.png'))
        .resize(d.adaptive, d.adaptive)
        .png()
        .toFile(path.join(folder, 'ic_launcher_foreground.png'));

      // ic_stat_planner.png in drawable folders
      const notifSize = Math.round(d.size * 0.5);
      const drawableFolder = path.join(resDir, d.name.replace('mipmap', 'drawable'));
      if (!fs.existsSync(drawableFolder)) fs.mkdirSync(drawableFolder, { recursive: true });
      await sharp(iconFgWhiteSvg)
        .resize(notifSize, notifSize)
        .png()
        .toFile(path.join(drawableFolder, 'ic_stat_planner.png'));
    }
    console.log('Populated Android res mipmaps and drawables');
  }

  console.log('All assets generated successfully!');
}

generate().catch(err => {
  console.error('Error generating assets:', err);
  process.exit(1);
});
