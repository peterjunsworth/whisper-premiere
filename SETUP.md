# Quick Setup Guide (No Password Required)

Follow these steps to set up the transcription tool **without needing sudo/password**:

## 1. Install Prerequisites

### Install ffmpeg (required)
**macOS:**
```bash
brew install ffmpeg
```

Verify:
```bash
ffmpeg -version
```

## 2. Clone whisper.cpp to your home directory

```bash
cd ~
git clone https://github.com/ggerganov/whisper.cpp.git
cd whisper.cpp
make
```

## 3. Download Whisper Model

```bash
# Still in ~/whisper.cpp directory
./models/download-ggml-model.sh base
```

This downloads the model to `~/whisper.cpp/models/ggml-base.bin`

## 4. Set Up This Project

```bash
cd ~/Documents/whisper
npm install
npm run build
```

## 5. Run Your First Transcription

```bash
node dist/index.js /path/to/your/audio.wav
```

**That's it!** No password required. The tool will automatically find:
- Whisper binary at `~/whisper.cpp/whisper`
- Models at `~/whisper.cpp/models/`

## Alternative: Add to PATH (Optional)

If you want to use `whisper` command from anywhere:

```bash
echo 'export PATH="$PATH:$HOME/whisper.cpp"' >> ~/.zshrc
source ~/.zshrc
```

Then verify:
```bash
which whisper
# Should show: /Users/yourusername/whisper.cpp/whisper
```

## Troubleshooting

### "whisper.cpp not found"
Make sure you cloned it to your home directory:
```bash
ls -la ~/whisper.cpp/whisper
```

If the file exists, the tool will find it automatically.

### "Model 'base' not found"
Download the model:
```bash
cd ~/whisper.cpp
./models/download-ggml-model.sh base
```

### Want a different model?
```bash
cd ~/whisper.cpp
./models/download-ggml-model.sh small   # Better accuracy
./models/download-ggml-model.sh medium  # Even better
./models/download-ggml-model.sh large-v3 # Best quality
```

Then use it:
```bash
node dist/index.js audio.wav --model small
```

## File Locations Summary

```
~/whisper.cpp/                    # Whisper installation
  ├── whisper                     # Binary (automatically found)
  └── models/
      ├── ggml-base.bin          # Base model
      ├── ggml-small.bin         # Small model (if downloaded)
      └── ...

~/Documents/whisper/               # This project
  ├── src/                         # TypeScript source
  ├── dist/                        # Compiled JavaScript
  └── node_modules/                # Dependencies
```

All local to your home directory - no system-wide installation needed!
