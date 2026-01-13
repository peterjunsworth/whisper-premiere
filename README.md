# Whisper Transcription Tool

A Node.js CLI tool to transcribe large local audio files using the local Whisper model. Handles files of any size by automatically splitting them into chunks, processing each chunk, and merging the results.

## Features

- **Large file support**: Automatically splits audio files into manageable chunks
- **Audio preprocessing**: Converts WAV to MP3 to reduce file size before processing
- **Local processing**: Uses whisper.cpp for local transcription (no API calls)
- **Progress tracking**: Real-time progress indicators for each processing stage
- **Flexible configuration**: Choose model size, chunk duration, and output location
- **Automatic cleanup**: Removes temporary files after processing

## Prerequisites

### 1. Install Node.js
Ensure you have Node.js 18+ installed:
```bash
node --version
```

### 2. Install ffmpeg
ffmpeg is required for audio processing:

**macOS (Homebrew):**
```bash
brew install ffmpeg
```

**Linux (Ubuntu/Debian):**
```bash
sudo apt update
sudo apt install ffmpeg
```

**Verify installation:**
```bash
ffmpeg -version
```

### 3. Install whisper.cpp

Clone and build whisper.cpp:
```bash
# Clone the repository
git clone https://github.com/ggerganov/whisper.cpp.git
cd whisper.cpp

# Build the project
make

# Install the binary (macOS/Linux)
sudo cp whisper /usr/local/bin/

# Or add to PATH manually
export PATH=$PATH:$(pwd)
```

### 4. Download Whisper Models

Download the models you want to use:
```bash
cd whisper.cpp

# Download base model (recommended for balance of speed and accuracy)
./models/download-ggml-model.sh base

# Or download other models:
./models/download-ggml-model.sh tiny    # Fastest, least accurate
./models/download-ggml-model.sh small   # Good balance
./models/download-ggml-model.sh medium  # Better accuracy
./models/download-ggml-model.sh large-v3 # Best accuracy, slowest
```

Models will be saved to `~/.whisper-models/` by default.

## Installation

1. Clone or download this project
2. Install dependencies:
```bash
npm install
```

3. Build the TypeScript code:
```bash
npm run build
```

## Usage

### Basic Usage

Transcribe an audio file:
```bash
node dist/index.js /path/to/audio.wav
```

This will create a transcript file at `/path/to/audio-transcript.txt`

### Advanced Usage

**Specify a different model:**
```bash
node dist/index.js /path/to/audio.wav --model small
```

**Change chunk duration (in seconds):**
```bash
node dist/index.js /path/to/audio.wav --chunk-duration 900
```
Default is 600 seconds (10 minutes). Larger chunks take longer but may be more accurate.

**Custom output location:**
```bash
node dist/index.js /path/to/audio.wav --output /path/to/transcript.txt
```

**Keep temporary chunk files:**
```bash
node dist/index.js /path/to/audio.wav --keep-temp
```

**Combine options:**
```bash
node dist/index.js ~/Documents/podcast.wav \
  --model medium \
  --chunk-duration 600 \
  --output ~/Documents/podcast-transcript.txt
```

### Help

Display help information:
```bash
node dist/index.js --help
```

## Model Selection Guide

Choose a model based on your needs:

| Model | Size | Speed | Accuracy | Best For |
|-------|------|-------|----------|----------|
| `tiny` | 75 MB | Very fast | Low | Quick drafts, testing |
| `base` | 142 MB | Fast | Good | **Default, balanced** |
| `small` | 466 MB | Moderate | Better | Most use cases |
| `medium` | 1.5 GB | Slow | High | Professional transcripts |
| `large-v3` | 3 GB | Very slow | Highest | Maximum accuracy needed |

## How It Works

1. **Validation**: Checks that the input file exists and is accessible
2. **Analysis**: Uses ffprobe to get audio duration, format, and size
3. **Conversion**: Converts WAV to MP3 (16kHz, mono, 64kbps) to reduce file size
4. **Chunking**: Splits audio into chunks (default 10 minutes each)
5. **Transcription**: Processes each chunk with Whisper
6. **Merging**: Combines all transcripts in order
7. **Cleanup**: Removes temporary files (unless --keep-temp is used)

## Troubleshooting

### "whisper.cpp not found"
Make sure whisper is in your PATH:
```bash
which whisper
```

If not found, add it to PATH or copy to `/usr/local/bin/`

### "Model 'base' not found"
Download the model:
```bash
cd whisper.cpp
./models/download-ggml-model.sh base
```

### "Cannot create a string longer than..."
This error is avoided by the chunking approach. If you still see it, reduce chunk duration:
```bash
node dist/index.js audio.wav --chunk-duration 300
```

### "ffmpeg: command not found"
Install ffmpeg using the instructions in the Prerequisites section.

### Large files taking too long
- Use a smaller model (`tiny` or `base`)
- Increase chunk duration to reduce overhead
- Check CPU usage - Whisper is CPU-intensive

## Performance Tips

1. **Model size**: Start with `base` model, upgrade to `small` or `medium` if needed
2. **Chunk duration**: 10-15 minutes is optimal. Longer chunks = fewer transcription calls but higher memory usage
3. **Audio format**: The tool automatically converts to optimal format (16kHz mono MP3)
4. **Hardware**: Whisper is CPU-bound. More cores = faster processing

## Example Workflow

For a 500MB WAV podcast file:

```bash
# 1. Build the project (first time only)
npm run build

# 2. Transcribe with default settings
node dist/index.js ~/Documents/podcast.wav

# Expected output:
# 🎙️  Whisper Transcription Tool
# ✓ Input file validated
# ✓ whisper.cpp found
# ✓ Audio file analyzed
#   Duration: 2h 15m 30s
#   Size: 500.00 MB
#   Format: wav
#   Model: base
#   Chunk duration: 10m 0s
# ✓ Audio converted to MP3
# ✓ Audio split into 14 chunks
# 📝 Transcribing...
#   Processing chunk 1/14...
#   Processing chunk 2/14...
#   ...
# ✅ Transcription complete!
# Output saved to: ~/Documents/podcast-transcript.txt
# ✓ Temporary files cleaned up
# 🎉 Done!
```

## File Structure

```
whisper/
├── src/
│   ├── index.ts      # Main CLI entry point
│   ├── audio.ts      # Audio processing utilities
│   └── whisper.ts    # Whisper transcription functions
├── dist/             # Compiled JavaScript (generated)
├── package.json      # Dependencies
├── tsconfig.json     # TypeScript configuration
└── README.md         # This file
```

## Error Handling

The tool handles common errors gracefully:
- Missing input files
- Unsupported audio formats
- ffmpeg conversion failures
- Whisper transcription errors
- Disk space issues
- Permission errors

All errors are displayed with helpful messages and suggestions.

## Development

To modify the code:

1. Edit files in `src/`
2. Rebuild: `npm run build`
3. Test: `node dist/index.js test-file.wav`

## License

MIT

## Contributing

Issues and pull requests welcome at your repository URL.

## Credits

- [whisper.cpp](https://github.com/ggerganov/whisper.cpp) - C/C++ port of OpenAI's Whisper
- [OpenAI Whisper](https://github.com/openai/whisper) - Original Whisper model
