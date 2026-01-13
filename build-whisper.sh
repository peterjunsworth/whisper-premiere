#!/bin/bash

# Whisper.cpp Build Script
# Builds whisper.cpp without requiring sudo/password

set -e  # Exit on error

echo "🔧 Building whisper.cpp..."
echo ""

# Check if whisper.cpp directory exists
if [ ! -d ~/whisper.cpp ]; then
  echo "❌ Error: ~/whisper.cpp directory not found"
  echo ""
  echo "Please clone whisper.cpp first:"
  echo "  cd ~"
  echo "  git clone https://github.com/ggerganov/whisper.cpp.git"
  exit 1
fi

# Navigate to whisper.cpp directory
cd ~/whisper.cpp

# Check for CMake
if ! command -v cmake &> /dev/null; then
  echo "❌ Error: cmake not found"
  echo ""
  echo "Please install CMake first:"
  echo "  brew install cmake"
  exit 1
fi

echo "✓ Found whisper.cpp directory"
echo "✓ CMake is installed"
echo ""

# Configure build
echo "📦 Configuring build..."
cmake -B build

echo ""
echo "🔨 Building whisper.cpp (this may take a few minutes)..."
cmake --build build --config Release

echo ""
echo "✅ Build complete!"
echo ""
echo "Binary location: ~/whisper.cpp/build/bin/whisper-cli"
echo ""

# Check if model exists
if [ -f ~/whisper.cpp/models/ggml-base.bin ]; then
  echo "✓ Base model found"
else
  echo "⚠️  Base model not found. Download it with:"
  echo "  cd ~/whisper.cpp"
  echo "  ./models/download-ggml-model.sh base"
fi

echo ""
echo "🎉 You're ready to transcribe!"
echo ""
echo "Usage:"
echo "  cd ~/Documents/whisper"
echo "  node dist/index.js /path/to/audio.wav"
echo ""
