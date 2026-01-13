import { spawn } from 'child_process';
import { promises as fs } from 'fs';
import path from 'path';

export interface AudioInfo {
  duration: number; // in seconds
  format: string;
  size: number; // in bytes
}

export async function getAudioInfo(filePath: string): Promise<AudioInfo> {
  return new Promise((resolve, reject) => {
    const ffprobe = spawn('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration,format_name,size',
      '-of', 'json',
      filePath
    ]);

    let output = '';
    let errorOutput = '';

    ffprobe.stdout.on('data', (data) => {
      output += data.toString();
    });

    ffprobe.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    ffprobe.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`ffprobe failed: ${errorOutput}`));
        return;
      }

      try {
        const parsed = JSON.parse(output);
        resolve({
          duration: parseFloat(parsed.format.duration),
          format: parsed.format.format_name,
          size: parseInt(parsed.format.size)
        });
      } catch (error) {
        reject(new Error(`Failed to parse ffprobe output: ${error}`));
      }
    });
  });
}

export async function convertToMp3(
  inputPath: string,
  outputPath: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  const audioInfo = await getAudioInfo(inputPath);
  const duration = audioInfo.duration;

  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', [
      '-i', inputPath,
      '-vn', // no video
      '-ar', '16000', // 16kHz sample rate (optimal for Whisper)
      '-ac', '1', // mono
      '-b:a', '64k', // 64 kbps bitrate
      '-y', // overwrite output file
      outputPath
    ]);

    let errorOutput = '';

    ffmpeg.stderr.on('data', (data) => {
      const text = data.toString();
      errorOutput += text;

      // Parse progress from ffmpeg output
      if (onProgress) {
        const timeMatch = text.match(/time=(\d{2}):(\d{2}):(\d{2}.\d{2})/);
        if (timeMatch) {
          const hours = parseInt(timeMatch[1]);
          const minutes = parseInt(timeMatch[2]);
          const seconds = parseFloat(timeMatch[3]);
          const currentTime = hours * 3600 + minutes * 60 + seconds;
          const percent = Math.min(100, (currentTime / duration) * 100);
          onProgress(percent);
        }
      }
    });

    ffmpeg.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`ffmpeg conversion failed: ${errorOutput}`));
        return;
      }
      resolve();
    });
  });
}

export async function splitAudioIntoChunks(
  inputPath: string,
  outputDir: string,
  chunkDurationSeconds: number = 600 // 10 minutes default
): Promise<string[]> {
  const audioInfo = await getAudioInfo(inputPath);
  const totalDuration = audioInfo.duration;
  const numChunks = Math.ceil(totalDuration / chunkDurationSeconds);

  const chunkFiles: string[] = [];
  const baseName = path.basename(inputPath, path.extname(inputPath));

  for (let i = 0; i < numChunks; i++) {
    const startTime = i * chunkDurationSeconds;
    const chunkFile = path.join(outputDir, `${baseName}_chunk_${i.toString().padStart(3, '0')}.mp3`);
    chunkFiles.push(chunkFile);

    await new Promise<void>((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', [
        '-i', inputPath,
        '-ss', startTime.toString(),
        '-t', chunkDurationSeconds.toString(),
        '-vn',
        '-ar', '16000',
        '-ac', '1',
        '-b:a', '64k',
        '-y',
        chunkFile
      ]);

      let errorOutput = '';

      ffmpeg.stderr.on('data', (data) => {
        errorOutput += data.toString();
      });

      ffmpeg.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(`Failed to create chunk ${i}: ${errorOutput}`));
          return;
        }
        resolve();
      });
    });
  }

  return chunkFiles;
}

export async function cleanupFiles(files: string[]): Promise<void> {
  for (const file of files) {
    try {
      await fs.unlink(file);
    } catch (error) {
      // Ignore errors during cleanup
      console.error(`Warning: Could not delete ${file}`);
    }
  }
}
