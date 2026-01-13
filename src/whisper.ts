import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';

export type WhisperModel = 'tiny' | 'tiny.en' | 'base' | 'base.en' | 'small' | 'small.en' | 'medium' | 'medium.en' | 'large-v1' | 'large-v2' | 'large-v3';

export interface TranscriptionOptions {
  model?: WhisperModel;
  language?: string;
  threads?: number;
  includeTimestamps?: boolean;
}

export interface TranscriptionResult {
  text: string;
  success: boolean;
  error?: string;
}

/**
 * Transcribe an audio file using whisper.cpp CLI
 * Assumes whisper.cpp is installed and the 'whisper' command is available
 */
export async function transcribeWithWhisper(
  audioPath: string,
  options: TranscriptionOptions = {}
): Promise<TranscriptionResult> {
  const {
    model = 'base',
    language = 'en',
    threads = 4,
    includeTimestamps = true
  } = options;

  // Find whisper binary
  const whisperBinary = await findWhisperBinary();
  if (!whisperBinary) {
    return {
      text: '',
      success: false,
      error: 'Whisper binary not found. Please install whisper.cpp'
    };
  }

  // Determine model path - check multiple common locations
  const homeDir = process.env.HOME || process.env.USERPROFILE || '';
  const possibleModelPaths = [
    // User's home directory (default for download script)
    path.join(homeDir, 'whisper.cpp', 'models', `ggml-${model}.bin`),
    path.join(homeDir, '.whisper-models', `ggml-${model}.bin`),
    // System-wide installation
    `/usr/local/share/whisper/models/ggml-${model}.bin`,
    // Current project directory
    path.join(process.cwd(), 'models', `ggml-${model}.bin`),
    path.join(process.cwd(), '..', 'whisper.cpp', 'models', `ggml-${model}.bin`)
  ];

  let modelPath = '';
  for (const p of possibleModelPaths) {
    try {
      await fs.access(p);
      modelPath = p;
      break;
    } catch {
      continue;
    }
  }

  if (!modelPath) {
    return {
      text: '',
      success: false,
      error: `Model '${model}' not found. Checked paths: ${possibleModelPaths.join(', ')}`
    };
  }

  const outputDir = path.dirname(audioPath);
  const baseName = path.basename(audioPath, path.extname(audioPath));

  // Use different output formats based on timestamp preference
  const outputFormat = includeTimestamps ? 'srt' : 'txt';
  const outputFile = path.join(outputDir, `${baseName}.${outputFormat}`);

  return new Promise((resolve) => {
    const args = [
      '-m', modelPath,
      '-f', audioPath,
      '-t', threads.toString(),
      '-l', language
    ];

    // Add output format flag
    if (includeTimestamps) {
      args.push('-osrt'); // SRT format includes timestamps
    } else {
      args.push('-otxt'); // Plain text without timestamps
    }

    args.push('-of', path.join(outputDir, baseName)); // output file prefix

    const whisper = spawn(whisperBinary, args);

    let errorOutput = '';
    let stdOutput = '';

    whisper.stdout.on('data', (data) => {
      stdOutput += data.toString();
    });

    whisper.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    whisper.on('close', async (code) => {
      if (code !== 0) {
        resolve({
          text: '',
          success: false,
          error: `Whisper transcription failed with code ${code}: ${errorOutput}`
        });
        return;
      }

      try {
        // Read the generated transcript file
        const transcript = await fs.readFile(outputFile, 'utf-8');

        // Clean up the output file
        try {
          await fs.unlink(outputFile);
        } catch {
          // Ignore cleanup errors
        }

        resolve({
          text: transcript.trim(),
          success: true
        });
      } catch (error) {
        resolve({
          text: '',
          success: false,
          error: `Failed to read transcript file: ${error}`
        });
      }
    });

    whisper.on('error', (error) => {
      resolve({
        text: '',
        success: false,
        error: `Failed to spawn whisper process: ${error.message}`
      });
    });
  });
}

/**
 * Transcribe multiple audio chunks and merge results
 */
export async function transcribeChunks(
  chunkPaths: string[],
  options: TranscriptionOptions = {},
  onProgress?: (current: number, total: number) => void
): Promise<TranscriptionResult> {
  const transcripts: string[] = [];
  const errors: string[] = [];

  for (let i = 0; i < chunkPaths.length; i++) {
    if (onProgress) {
      onProgress(i + 1, chunkPaths.length);
    }

    const result = await transcribeWithWhisper(chunkPaths[i], options);

    if (result.success) {
      transcripts.push(result.text);
    } else {
      errors.push(`Chunk ${i + 1}: ${result.error}`);
    }
  }

  if (errors.length > 0 && transcripts.length === 0) {
    return {
      text: '',
      success: false,
      error: `All chunks failed:\n${errors.join('\n')}`
    };
  }

  return {
    text: transcripts.join('\n\n'),
    success: true,
    error: errors.length > 0 ? `Some chunks had errors:\n${errors.join('\n')}` : undefined
  };
}

/**
 * Find whisper binary in common locations
 */
export async function findWhisperBinary(): Promise<string | null> {
  const homeDir = process.env.HOME || process.env.USERPROFILE || '';
  const possiblePaths = [
    // New CMake build location (whisper.cpp v1.5+)
    path.join(homeDir, 'whisper.cpp', 'build', 'bin', 'whisper-cli'),
    path.join(process.cwd(), '..', 'whisper.cpp', 'build', 'bin', 'whisper-cli'),
    './whisper.cpp/build/bin/whisper-cli',
    // Old Makefile build locations
    path.join(homeDir, 'whisper.cpp', 'main'),
    path.join(homeDir, 'whisper.cpp', 'whisper'),
    path.join(process.cwd(), '..', 'whisper.cpp', 'main'),
    // System-wide installations
    'whisper-cli', // In PATH
    'whisper', // In PATH (old name)
    '/usr/local/bin/whisper-cli',
    '/usr/local/bin/whisper'
  ];

  for (const whisperPath of possiblePaths) {
    try {
      // Try to find the binary
      await new Promise<void>((resolve, reject) => {
        const test = spawn(whisperPath, ['--help']);
        test.on('error', reject);
        test.on('close', (code) => {
          if (code === 0 || code === 1) resolve(); // --help returns 1 but binary exists
          else reject();
        });
      });
      return whisperPath;
    } catch {
      continue;
    }
  }

  return null;
}

/**
 * Check if whisper CLI is available
 */
export async function checkWhisperAvailable(): Promise<boolean> {
  const binary = await findWhisperBinary();
  return binary !== null;
}
