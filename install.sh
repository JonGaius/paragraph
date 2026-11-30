#!/bin/sh
# Installs the "paragraph" command, so that you can write:
#   paragraph shop.parag          (compile and run)
#   paragraph                     (the shell)
#
#   ./install.sh                  install (a link to bin/paragraph.js)
#   ./install.sh --uninstall      remove it
#   PARAGRAPH_BIN=~/bin ./install.sh   choose the folder of the command
set -e

DIR=$(cd "$(dirname "$0")" && pwd)
TARGET="$DIR/bin/paragraph.js"

# where to put the command: PARAGRAPH_BIN, or /usr/local/bin if we can write there, or ~/.local/bin
if [ -n "$PARAGRAPH_BIN" ]; then
  BIN="$PARAGRAPH_BIN"
elif [ -w /usr/local/bin ]; then
  BIN=/usr/local/bin
else
  BIN="$HOME/.local/bin"
fi

if [ "$1" = "--uninstall" ]; then
  if [ -L "$BIN/paragraph" ]; then
    rm "$BIN/paragraph"
    echo "Removed $BIN/paragraph."
  else
    echo "No paragraph command in $BIN."
  fi
  exit 0
fi

# Node 22 or more
if ! command -v node >/dev/null 2>&1; then
  echo "Paragraph needs Node.js 22 or more: https://nodejs.org" >&2
  exit 1
fi
MAJOR=$(node -p 'process.versions.node.split(".")[0]')
if [ "$MAJOR" -lt 22 ]; then
  echo "Paragraph needs Node.js 22 or more (found $(node -v))." >&2
  exit 1
fi

# clang (or cc on Linux) turns the assembly into a program
if ! command -v clang >/dev/null 2>&1; then
  echo "Warning: clang was not found. On a Mac: xcode-select --install ; on Linux: install clang." >&2
fi

mkdir -p "$BIN"
chmod +x "$TARGET"
ln -sf "$TARGET" "$BIN/paragraph"
echo "Installed: $BIN/paragraph -> $TARGET"

case ":$PATH:" in
  *":$BIN:"*)
    echo "Try it: paragraph $DIR/examples/greetings.parag"
    ;;
  *)
    echo "Add this folder to your PATH (in ~/.zshrc or ~/.bashrc), then open a new terminal:"
    echo "  export PATH=\"$BIN:\$PATH\""
    ;;
esac
