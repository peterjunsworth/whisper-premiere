#!/usr/bin/env node

import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import chalk from 'chalk';
import ora from 'ora';
import {
  getAudioInfo,
  convertToMp3,
  splitAudioIntoChunks,
  cleanupFiles
} from './audio.js';
import {
  transcribeChunks,
  checkWhisperAvailable,
  type WhisperModel
} from './whisper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface CliOptions {
  inputPath: string;
  model: WhisperModel;
  chunkDuration: number;
  keepTemp: boolean;
  outputPath?: string;
  includeTimestamps: boolean;
}

async function parseArgs(): Promise<CliOptions> {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(chalk.bold('\nWhisper Transcription Tool\n'));
    console.log('Usage: node dist/index.js <audio-file> [options]\n');
    console.log('Options:');
    console.log('  --model <model>          Whisper model to use (default: base)');
    console.log('                           Options: tiny, base, small, medium, large-v3');
    console.log('  --chunk-duration <sec>   Duration of each chunk in seconds (default: 600)');
    console.log('  --no-timestamps          Disable timestamps in output (default: enabled)');
    console.log('  --keep-temp              Keep temporary chunk files');
    console.log('  --output <path>          Custom output path for transcript');
    console.log('  --help, -h               Show this help message\n');
    console.log('Example:');
    console.log('  node dist/index.js ./podcast.wav --model small --chunk-duration 900\n');
    process.exit(0);
  }

  const inputPath = args[0];
  let model: WhisperModel = 'base';
  let chunkDuration = 600;
  let keepTemp = false;
  let outputPath: string | undefined;
  let includeTimestamps = true;

  for (let i = 1; i < args.length; i++) {
    switch (args[i]) {
      case '--model':
        model = args[++i] as WhisperModel;
        break;
      case '--chunk-duration':
        chunkDuration = parseInt(args[++i]);
        break;
      case '--no-timestamps':
        includeTimestamps = false;
        break;
      case '--keep-temp':
        keepTemp = true;
        break;
      case '--output':
        outputPath = args[++i];
        break;
    }
  }

  return { inputPath, model, chunkDuration, keepTemp, outputPath, includeTimestamps };
}

async function validateFile(filePath: string): Promise<void> {
  try {
    const stats = await fs.stat(filePath);
    if (!stats.isFile()) {
      throw new Error('Path is not a file');
    }
  } catch (error) {
    throw new Error(`Cannot access file: ${error}`);
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hours > 0) {
    return `${hours}h ${minutes}m ${secs}s`;
  } else if (minutes > 0) {
    return `${minutes}m ${secs}s`;
  } else {
    return `${secs}s`;
  }
}

async function main() {
  console.log(chalk.bold.cyan('\n🎙️  Whisper Transcription Tool\n'));

  try {
    const options = await parseArgs();

    // Validate input file
    const spinner = ora('Validating input file...').start();
    await validateFile(options.inputPath);
    const absolutePath = path.resolve(options.inputPath);
    spinner.succeed(chalk.green('Input file validated'));

    // Check if whisper is available
    spinner.start('Checking for whisper.cpp installation...');
    const whisperAvailable = await checkWhisperAvailable();
    if (!whisperAvailable) {
      spinner.fail(chalk.red('whisper.cpp not found'));
      console.log(chalk.yellow('\nPlease build whisper.cpp first (NO password needed):'));
      console.log(chalk.white('  cd ~/whisper.cpp'));
      console.log(chalk.white('  cmake -B build'));
      console.log(chalk.white('  cmake --build build --config Release'));
      console.log(chalk.white('\nThe binary will be at: ~/whisper.cpp/build/bin/whisper-cli'));
      console.log(chalk.gray('\nYou already downloaded the model, so you\'re almost done!'));
      process.exit(1);
    }
    spinner.succeed(chalk.green('whisper.cpp found'));

    // Get audio info
    spinner.start('Analyzing audio file...');
    const audioInfo = await getAudioInfo(absolutePath);
    spinner.succeed(chalk.green('Audio file analyzed'));

    console.log(chalk.gray(`  Duration: ${formatDuration(audioInfo.duration)}`));
    console.log(chalk.gray(`  Size: ${formatBytes(audioInfo.size)}`));
    console.log(chalk.gray(`  Format: ${audioInfo.format}`));
    console.log(chalk.gray(`  Model: ${options.model}`));
    console.log(chalk.gray(`  Chunk duration: ${formatDuration(options.chunkDuration)}`));
    console.log(chalk.gray(`  Timestamps: ${options.includeTimestamps ? 'enabled (SRT format)' : 'disabled'}\n`));

    // Create temp directory
    const tempDir = path.join(path.dirname(absolutePath), '.whisper-temp');
    await fs.mkdir(tempDir, { recursive: true });

    let processedAudioPath = absolutePath;
    const tempFiles: string[] = [];

    // Convert to MP3 if needed
    if (!absolutePath.toLowerCase().endsWith('.mp3')) {
      const mp3Path = path.join(tempDir, 'converted.mp3');
      tempFiles.push(mp3Path);

      spinner.start('Converting audio to MP3...');
      await convertToMp3(absolutePath, mp3Path, (percent) => {
        spinner.text = `Converting audio to MP3... ${percent.toFixed(1)}%`;
      });
      spinner.succeed(chalk.green('Audio converted to MP3'));

      processedAudioPath = mp3Path;
    }

    // Split into chunks
    spinner.start('Splitting audio into chunks...');
    const chunks = await splitAudioIntoChunks(
      processedAudioPath,
      tempDir,
      options.chunkDuration
    );
    tempFiles.push(...chunks);
    spinner.succeed(chalk.green(`Audio split into ${chunks.length} chunks`));

    // Transcribe chunks
    console.log(chalk.bold('\n📝 Transcribing...\n'));

    const result = await transcribeChunks(
      chunks,
      {
        model: options.model,
        includeTimestamps: options.includeTimestamps
      },
      (current, total) => {
        console.log(chalk.cyan(`  Processing chunk ${current}/${total}...`));
      }
    );

    if (!result.success) {
      console.log(chalk.red(`\n❌ Transcription failed: ${result.error}\n`));
      process.exit(1);
    }

    if (result.error) {
      console.log(chalk.yellow(`\n⚠️  Warnings:\n${result.error}\n`));
    }

    // Write output
    const fileExtension = options.includeTimestamps ? 'srt' : 'txt';
    const outputPath = options.outputPath || path.join(
      path.dirname(absolutePath),
      path.basename(absolutePath, path.extname(absolutePath)) + `-transcript.${fileExtension}`
    );

    await fs.writeFile(outputPath, result.text, 'utf-8');
    console.log(chalk.bold.green(`\n✅ Transcription complete!\n`));
    console.log(chalk.gray(`Output saved to: ${outputPath}`));

    // Cleanup
    if (!options.keepTemp) {
      spinner.start('Cleaning up temporary files...');
      await cleanupFiles(tempFiles);
      try {
        await fs.rmdir(tempDir);
      } catch {
        // Directory might not be empty or already deleted
      }
      spinner.succeed(chalk.green('Temporary files cleaned up'));
    } else {
      console.log(chalk.gray(`\nTemporary files kept in: ${tempDir}`));
    }

    console.log(chalk.bold.cyan('\n🎉 Done!\n'));
  } catch (error) {
    console.log(chalk.red(`\n❌ Error: ${error}\n`));
    process.exit(1);
  }
}

main();
